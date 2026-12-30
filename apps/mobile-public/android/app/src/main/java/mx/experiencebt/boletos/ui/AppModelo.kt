package mx.experiencebt.boletos.ui

import mx.experiencebt.boletos.data.VigiaVenta
import mx.experiencebt.boletos.data.RelojServidor
import android.os.SystemClock
import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.mobile.EquipoAcceso
import mx.experiencebt.mobile.EquipoSesion
import mx.experiencebt.boletos.avisos.Atajos
import mx.experiencebt.boletos.avisos.AvisosApertura
import mx.experiencebt.boletos.avisos.AvisosPush
import mx.experiencebt.boletos.data.BuzonTransferencias
import mx.experiencebt.boletos.data.Transferencia
import mx.experiencebt.boletos.data.Transferencias
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.data.LectorButacas
import mx.experiencebt.boletos.data.Butaca
import mx.experiencebt.boletos.data.BoletoLugar
import mx.experiencebt.boletos.data.Api
import mx.experiencebt.boletos.data.ApiError
import mx.experiencebt.boletos.data.Apartado
import mx.experiencebt.boletos.data.Codigo
import mx.experiencebt.boletos.data.RelojApartado
import mx.experiencebt.boletos.data.Asistente
import mx.experiencebt.boletos.data.AsistenteIa
import mx.experiencebt.boletos.data.CamposCompra
import mx.experiencebt.boletos.data.BovedaSesion
import mx.experiencebt.boletos.data.Cartera
import mx.experiencebt.boletos.data.AccesoExterno
import mx.experiencebt.boletos.data.ComprasCuenta
import mx.experiencebt.boletos.data.Sesion
import mx.experiencebt.boletos.data.Trabajo
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.data.ConfigPago
import mx.experiencebt.boletos.data.Desglose
import mx.experiencebt.boletos.data.DetalleOrden
import mx.experiencebt.boletos.data.EstadoFila
import mx.experiencebt.boletos.data.EstadoPago
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.ConfigCliente
import mx.experiencebt.boletos.data.cliente.EventoCatalogo
import mx.experiencebt.boletos.data.cliente.EventoResumen
import mx.experiencebt.boletos.data.cliente.Facetas
import mx.experiencebt.boletos.data.cliente.RepositorioCliente
import mx.experiencebt.boletos.data.LineaOrden
import mx.experiencebt.boletos.data.LugarFila
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.Origen
import mx.experiencebt.boletos.data.Pase
import mx.experiencebt.boletos.data.PasesOrden
import mx.experiencebt.boletos.ui.theme.AcentoApp
import mx.experiencebt.boletos.ui.theme.acentoDe
import mx.experiencebt.boletos.ui.wallet.ClienteApp
import mx.experiencebt.boletos.data.cliente.Encuadre
import mx.experiencebt.boletos.ui.theme.Apariencia
import mx.experiencebt.boletos.ui.theme.TemaCliente
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import mx.experiencebt.boletos.widget.WidgetBoleto
import kotlin.random.Random

sealed interface Carga {
    data object Cargando : Carga
    data class Listo(val evento: Evento, val pago: ConfigPago?) : Carga {
        /** Se puede pagar en la app: venta abierta, o preventa con código (el código es el primer paso, §2.4). */
        val ventaAbierta: Boolean get() = (pago?.ventaEnLinea == true) && (evento.venta.puedeComprar || evento.pideCodigo)
    }
    data class Error(val mensaje: String, val sinRed: Boolean, val noEncontrado: Boolean = false) : Carga
}

sealed interface Compra {
    data object Quieta : Compra
    data object Apartando : Compra
    /** Página de cobro abierta en la pestaña del sistema; al volver se consulta el estado. */
    data class EnPago(val publicId: String, val token: String, val url: String) : Compra
    /**
     * La orden se creó con un total distinto al que se enseñó (ronda 8 §4.1): antes de abrir el cobro se pregunta
     * «El total cambió a $X». Si nunca se enseñó un total ([habiaTotal] falso) se pide confirmar el total. Cancelar
     * libera los apartados y quita la orden del teléfono.
     */
    data class TotalCambio(
        val publicId: String,
        val token: String,
        val url: String?,
        val total: Double,
        val apartados: List<String>,
        val sesion: String,
        val habiaTotal: Boolean = true,
        /** Ya había una compra sin pagar con estos boletos: lo que dijo la API, para terminarla en vez de hacer otra. */
        val pendiente: String? = null,
    ) : Compra
    data class Revisando(val publicId: String) : Compra
    data class Pendiente(val publicId: String) : Compra
    data class Lista(val publicId: String) : Compra
    data class Fallo(val mensaje: String) : Compra
}

/**
 * Apartado de la compra en curso (ronda 9 §2.3): se pide al abrir la hoja de datos, vive con su reloj mientras se
 * llenan los datos y se suelta (`DELETE /inventory/holds/:id?sessionId=`) al salir de la compra.
 */
sealed interface EstadoApartado {
    data object Ninguno : EstadoApartado
    data object Pidiendo : EstadoApartado
    data class Listo(val a: Apartado) : EstadoApartado
    /** Venció antes de pagar: hoja «Se liberaron tus boletos» con «Volver a intentarlo». */
    data class Vencido(val carrito: Map<String, Int>) : EstadoApartado
}

/** Código de promoción de la compra (ronda 9 §2.4): [aplicado] va en el total y en la orden. */
data class EstadoPromo(
    val aplicado: String? = null,
    val validando: Boolean = false,
    val mensaje: String? = null,
    val error: Boolean = false,
)

/** Lista de espera de un evento agotado (ronda 9 §2.5). */
sealed interface EstadoEspera {
    data object Quieta : EstadoEspera
    data object Enviando : EstadoEspera
    data object Lista : EstadoEspera
    data class Error(val mensaje: String) : EstadoEspera
}

/** Total que se enseña en Comprar para el carrito actual (ronda 8 §4.1, varias ofertas en ronda 9 §1.6). */
data class Cotizacion(
    val cantidad: Int = 1,
    /** Desglose de la API para [carrito]; null mientras carga o si no se pudo calcular. */
    val desglose: Desglose? = null,
    val cargando: Boolean = false,
    /** Oferta → cantidad. */
    val carrito: Map<String, Int> = emptyMap(),
)

/** Cartelera del cliente (ronda 9 §1.3). */
data class EstadoCartelera(
    val eventos: List<EventoResumen> = emptyList(),
    val facetas: Facetas? = null,
    val semana: List<EventoResumen> = emptyList(),
    /** Categoría del chip activo (null = «Todo»). */
    val categoria: String? = null,
    val cargando: Boolean = false,
    val cargandoMas: Boolean = false,
    /** `id` del último evento si puede haber otra página. */
    val cursor: String? = null,
    /** Sin conexión con copia: se pinta la copia con la franja «Sin conexión · Actualizado hace…». */
    val sinRed: Boolean = false,
    val actualizadaEn: Long = 0L,
)

/** Pantalla completa de la fila virtual (ronda 8 §4.2). */
sealed interface PasoFila {
    /** Sin pantalla de fila. */
    data object Fuera : PasoFila
    data object Entrando : PasoFila
    data class Esperando(val e: EstadoFila.Esperando) : PasoFila
    data class Turno(val a: EstadoFila.Admitida) : PasoFila
    data object Vencida : PasoFila
    data class Error(val mensaje: String) : PasoFila
}

/** «Recuperar mis boletos» por correo (`POST /orders/recover`). */
/** Pantalla de cuenta (ola 3 §3.1): qué está pasando con el último envío. */
sealed interface EstadoCuenta {
    data object Quieta : EstadoCuenta
    data object Enviando : EstadoCuenta
    /** Se mandó el correo para elegir contraseña. */
    data object CorreoEnviado : EstadoCuenta
    data class Error(val mensaje: String) : EstadoCuenta
    /** La cuenta tiene verificación en dos pasos: falta su código, o el que se escribió no sirvió. */
    data class PideCodigo(val error: String?) : EstadoCuenta
}

sealed interface Recuperacion {
    data object Quieta : Recuperacion
    data object Enviando : Recuperacion
    data object Enviada : Recuperacion
    /** 429: ya se pidieron hace poco. */
    data object Limite : Recuperacion
    /** 404: el servidor aún no tiene la función; se ofrece pegar el enlace. */
    data object NoDisponible : Recuperacion
    data class Error(val mensaje: String) : Recuperacion
}

class AppModelo(app: Application) : AndroidViewModel(app) {
    private val repo = RepositorioCliente(app)

    /** Host del cliente de esta build (ronda 9 §4.1). */
    val hostCliente: String = if (BuildConfig.DEMO) Demo.hostCliente() ?: Catalogo.hostFijo else Catalogo.hostFijo

    /** App ExperienceBT con los eventos de todos los clientes; falso en la app de un cliente y en sus capturas. */
    val marketplace: Boolean = Catalogo.marketplace && !(BuildConfig.DEMO && Demo.cliente != null)

    private val _config = MutableStateFlow(if (marketplace) repo.plataforma(hostCliente) else repo.inicial(hostCliente))

    /** Marca, ficha IA y cartelera del cliente, con copia (stale-while-revalidate). */
    val config: StateFlow<ConfigCliente> = _config

    /** Fichas de los clientes ya abiertos en esta sesión (app ExperienceBT), por host. */
    private val clientes = androidx.compose.runtime.mutableStateMapOf<String, ConfigCliente>()
    private val bajando = mutableSetOf<String>()

    /** El cliente del evento abierto. En la app de un solo cliente es [config]. */
    private val _configEvento = MutableStateFlow(if (marketplace) clienteDe(Catalogo.HOST_FERIA) else _config.value)
    val configEvento: StateFlow<ConfigCliente> = _configEvento

    /**
     * Textos del evento abierto o, en la app de un cliente, de su evento principal (antes `Catalogo.feria`). Estado de Compose: las pantallas que lo leen se repintan
     * cuando llega la config nueva del cliente.
     */
    var catalogo: EventoCatalogo by mutableStateOf(_configEvento.value.vista)
        private set

    /** Acento de la app: la Feria fija su rosa; las demás builds toman la marca del cliente (o el neutro). */
    var acento: AcentoApp by mutableStateOf(acentoDe(_config.value))
        private set

    /** Color de las pantallas del evento abierto: el de su cliente. En la app de un cliente es el mismo [acento]. */
    var acentoEvento: AcentoApp by mutableStateOf(acentoDe(_configEvento.value))
        private set

    /** Ayuda, términos y privacidad: de ExperienceBT en su app; del cliente en la suya. */
    val catalogoApp: EventoCatalogo get() = if (marketplace) _config.value.vista else catalogo

    /** Evento que compra «Comprar» (el principal o el que se abrió desde la cartelera) y su host. */
    var eventoHost: String = _configEvento.value.host
        private set

    /** Vacío en la app ExperienceBT hasta que se abre un evento. */
    var eventoSlug: String = if (marketplace) "" else _config.value.eventoPrincipal ?: Catalogo.SLUG_FERIA
        private set

    /** El evento activo es el principal del cliente (el que usan Inicio, Comprar y los avisos de apertura). */
    val activoEsPrincipal: Boolean
        get() = _configEvento.value.let { c -> eventoHost == c.host && eventoSlug == (c.eventoPrincipal ?: eventoSlug) }

    private val apis = mutableMapOf<String, Api>()
    private fun apiDe(host: String): Api = synchronized(apis) { apis.getOrPut(host.lowercase()) { Api(host.lowercase()) } }
    private val api: Api get() = apiDe(eventoHost)

    val cartera = Cartera(app)
    private val prefs = app.getSharedPreferences("ajustes", 0)

    private val _cartelera = MutableStateFlow(EstadoCartelera(eventos = _config.value.eventos.orEmpty()))
    val cartelera: StateFlow<EstadoCartelera> = _cartelera
    private var trabajoCartelera: Job? = null

    /** `checkout-fields` del evento activo: datos por boleto y tope por compra (ronda 9 §1.6). */
    private val _campos = MutableStateFlow(CamposCompra())
    val campos: StateFlow<CamposCompra> = _campos

    /** Se refresca la config del cliente (jalar para actualizar o primer plano). */
    private val _refrescandoCliente = MutableStateFlow(false)
    val refrescandoCliente: StateFlow<Boolean> = _refrescandoCliente

    private val _carga = MutableStateFlow<Carga>(Carga.Cargando)
    val carga: StateFlow<Carga> = _carga

    private val _compra = MutableStateFlow<Compra>(Compra.Quieta)
    val compra: StateFlow<Compra> = _compra

    private val _apariencia = MutableStateFlow(
        runCatching { Apariencia.valueOf(prefs.getString("apariencia", null) ?: "Claro") }.getOrDefault(Apariencia.Claro),
    )
    val apariencia: StateFlow<Apariencia> = _apariencia

    private val _aviso = MutableStateFlow<String?>(null)
    val aviso: StateFlow<String?> = _aviso

    private var trabajo: Job? = null
    /** Espera la apertura (o el cierre) de la venta del evento abierto, y la de la cartelera. */
    private var vigia: Job? = null
    private var vigiaCartelera: Job? = null
    private var eventoVistoEn = 0L

    /** Órdenes cuyos pases se están descargando ahora (el botón «Reintentar» del boleto muestra que trabaja). */
    private val _descargando = MutableStateFlow<Set<String>>(emptySet())
    val descargando: StateFlow<Set<String>> = _descargando

    /** Órdenes cuya última descarga de pases falló, con el motivo (sin señal o error de la API). */
    private val _falloPases = MutableStateFlow<Map<String, ApiError>>(emptyMap())
    val falloPases: StateFlow<Map<String, ApiError>> = _falloPases

    /** Órdenes cuyo último intento de bajar el detalle falló (sin señal, 401, 404). */
    private val _falloDetalle = MutableStateFlow<Map<String, ApiError>>(emptyMap())
    val falloDetalle: StateFlow<Map<String, ApiError>> = _falloDetalle

    private val _cotizacion = MutableStateFlow(Cotizacion())
    val cotizacion: StateFlow<Cotizacion> = _cotizacion
    private val totales = mutableMapOf<Map<String, Int>, Desglose>()

    /** Lo que cuesta un boleto de cada oferta ya con cargos, según la cotización de la API. Sin dato: «más cargos». */
    private val _conCargos = MutableStateFlow<Map<String, Double>>(emptyMap())
    val conCargos: StateFlow<Map<String, Double>> = _conCargos
    private var trabajoPrecios: Job? = null

    /** Eventos ya vistos en esta sesión: se abren al instante y se ponen al día en segundo plano. */
    private class Detalle(val listo: Carga.Listo, val campos: CamposCompra, val mapa: JSONObject?)
    private val detalles = object : LinkedHashMap<String, Detalle>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Detalle>?) = size > 12
    }
    private val adelantos = mutableMapOf<String, Deferred<Detalle>>()
    private var trabajoTotal: Job? = null

    private val _fila = MutableStateFlow<PasoFila>(PasoFila.Fuera)
    val fila: StateFlow<PasoFila> = _fila
    private var sondeo: Job? = null

    /** Lugar en la fila guardado (ticket y, ya con turno, el pase): sobrevive a cerrar la app. */
    private val _lugar = MutableStateFlow<LugarFila?>(null)
    val lugar: StateFlow<LugarFila?> = _lugar

    /** Se enciende al llegar el turno (o si no hay fila): Comprar abre la hoja de datos y lo apaga. */
    private val _abrirHoja = MutableStateFlow(false)
    val abrirHoja: StateFlow<Boolean> = _abrirHoja

    private val _apartado = MutableStateFlow<EstadoApartado>(EstadoApartado.Ninguno)
    val apartado: StateFlow<EstadoApartado> = _apartado
    private var relojApartado: Job? = null

    /** Código de preventa que escribió el comprador (primer paso si `pideCodigo`); null si no hay. */
    var codigoVenta: String? by mutableStateOf(null)
        private set

    /** El último apartado se rechazó por el código de preventa: el paso del código lo dice. */
    var codigoRechazado: Boolean by mutableStateOf(false)
        private set

    private val _promo = MutableStateFlow(EstadoPromo())
    val promo: StateFlow<EstadoPromo> = _promo

    /** `snapshotData` del mapa del evento activo si vende por zonas (§2.1); null sin mapa o mientras carga. */
    private val _mapa = MutableStateFlow<JSONObject?>(null)
    val mapa: StateFlow<JSONObject?> = _mapa

    /** El evento vende por zonas y su mapa aún no llega. */
    private val _mapaPendiente = MutableStateFlow(false)
    val mapaPendiente: StateFlow<Boolean> = _mapaPendiente

    /** Lugares elegidos en el plano, por oferta. Solo cuentan si son tantos como sus boletos. */
    private val _butacas = MutableStateFlow<Map<String, List<Butaca>>>(emptyMap())
    val butacas: StateFlow<Map<String, List<Butaca>>> = _butacas

    fun elegirButacas(ofertaId: String, lugares: List<Butaca>) {
        _butacas.value = if (lugares.isEmpty()) _butacas.value - ofertaId else _butacas.value + (ofertaId to lugares)
    }

    /** Las butacas de una zona con su disponibilidad del momento. */
    suspend fun cargarButacas(ofertaId: String): Result<List<Butaca>> {
        val e = (_carga.value as? Carga.Listo)?.evento ?: return Result.failure(ApiError(0, "No pudimos cargar el evento."))
        if (BuildConfig.DEMO && Demo.pantalla != null) return Result.success(Demo.butacas(_mapa.value, e.ofertas, ofertaId))
        return try {
            Result.success(LectorButacas.leer(_mapa.value, e.ofertas, ofertaId, api.disponibilidad(e.id)))
        } catch (x: ApiError) {
            Result.failure(x)
        } catch (x: org.json.JSONException) {
            Result.failure(ApiError(200, "No pudimos leer los lugares. Inténtalo otra vez."))
        }
    }

    private val _espera = MutableStateFlow<EstadoEspera>(EstadoEspera.Quieta)
    val espera: StateFlow<EstadoEspera> = _espera
    private var llaveEspera: String? = null

    /** Favoritos locales por `host|slug` (ronda 9 §2.6). */
    private val _favoritos = MutableStateFlow(
        if (BuildConfig.DEMO && Demo.pantalla in setOf("inicio-comprador", "guardados")) DemoPlataforma.eventos().drop(2).map { llaveFavorito(it.host, it.slug) }.toSet()
        else prefs.getStringSet("favoritos", emptySet())?.toSet().orEmpty(),
    )
    val favoritos: StateFlow<Set<String>> = _favoritos

    private val _recuperacion = MutableStateFlow<Recuperacion>(Recuperacion.Quieta)
    val recuperacion: StateFlow<Recuperacion> = _recuperacion

    // --- Cuenta entre teléfonos (ola 3 §3.1) ---
    private val boveda = BovedaSesion(app)
    private val _cuenta = MutableStateFlow(if (BuildConfig.DEMO) Demo.sesion else boveda.leer())
    /** Sesión abierta (correo y nombre), o null. */
    val cuenta: StateFlow<Sesion?> = _cuenta
    private val _estadoCuenta = MutableStateFlow<EstadoCuenta>(EstadoCuenta.Quieta)
    val estadoCuenta: StateFlow<EstadoCuenta> = _estadoCuenta
    private val _sincronizando = MutableStateFlow(false)
    val sincronizando: StateFlow<Boolean> = _sincronizando
    private var acceso: Pair<String, Long>? = if (BuildConfig.DEMO) Demo.acceso else null
    private val candadoSesion = Mutex()
    private var ultimaSincronia = 0L

    private val _comoPublico = MutableStateFlow(BuildConfig.DEMO && Demo.comoPublico)
    /** Una cuenta del equipo mirando la cartelera y sus boletos. No se guarda: al abrir la app manda su trabajo. */
    val comoPublico: StateFlow<Boolean> = _comoPublico
    fun verComoPublico(si: Boolean) { _comoPublico.value = si }

    private val _asignado = MutableStateFlow(if (BuildConfig.DEMO) Demo.trabajo else boveda.trabajo?.let { runCatching { Trabajo.leer(it, hostCliente) }.getOrNull() })
    /** Cliente y eventos asignados de una cuenta de trabajo; null en la de un comprador. */
    val asignado: StateFlow<Trabajo?> = _asignado

    private val _avisoActivo = MutableStateFlow(!marketplace && AvisosApertura.activo(app))
    val avisoActivo: StateFlow<Boolean> = _avisoActivo

    init {
        if (BuildConfig.DEMO) Demo.preparar(this) else cargarLugar()
        // Los clientes de muestra traen su evento armado: no se pregunta a la red.
        if (!(BuildConfig.DEMO && Demo.armado)) recargar()
        // Avisos push: al abrir y cada vez que cambian las compras guardadas (después del init: `yield`).
        viewModelScope.launch {
            kotlinx.coroutines.yield()
            cartera.ordenes.map { lista -> lista.map { it.publicId } }.distinctUntilChanged().collect {
                registrarPush()
                ligarPendientes()
                // Mis boletos junta clientes: cada pase lleva la foto y el color del suyo.
                if (marketplace) cartera.ordenes.value.map { it.host }.distinct().forEach { bajarCliente(it) }
            }
        }
        // Avisos del evento: se rehacen si cambia qué compras hay, si ya se pagaron, cuándo empieza el evento o si se canceló.
        viewModelScope.launch {
            kotlinx.coroutines.yield()
            cartera.ordenes.map { lista -> lista.map { listOf(it.publicId, it.estado, it.eventoEstado, it.iniciaEn, it.qrListo) } }.distinctUntilChanged().collect {
                Atajos.poner(getApplication(), Atajos.de(cartera.ordenes.value, marketplace, System.currentTimeMillis()))
                AvisosApertura.programarEventos(getApplication(), cartera.ordenes.value)
            }
        }
        // El widget: el boleto que sigue y la foto de su evento.
        viewModelScope.launch {
            kotlinx.coroutines.yield()
            combine(cartera.ordenes, cartelera) { ordenes, c ->
                val o = Atajos.siguiente(ordenes, System.currentTimeMillis())
                val evento = o?.let { c.eventos.firstOrNull { e -> e.host == it.host && e.slug == it.eventoSlug } }
                o to (evento?.imagen ?: evento?.cartel ?: o?.let(::clienteApp)?.takeIf { it.portadaEsFoto }?.portada)
            }.distinctUntilChanged().collectLatest { (o, imagen) -> WidgetBoleto.actualizar(getApplication(), o, imagen) }
        }
        if (_cuenta.value != null) sincronizarCuenta()
        if (!(BuildConfig.DEMO && Demo.sinRed) && RepositorioCliente.vencida(_config.value, System.currentTimeMillis(), primerPlano = false)) {
            refrescarCliente()
        }
    }

    // --- Cliente (ronda 9 §4.1) -----------------------------------------------------------------

    private fun acentoDe(c: ConfigCliente): AcentoApp = when {
        // Las capturas de clientes de muestra pintan su marca aunque la build sea la de la Feria.
        BuildConfig.MARCA_FIJA && !(BuildConfig.DEMO && Demo.cliente != null) -> AcentoApp.Feria
        else -> c.marca?.let { TemaCliente.tokens(it) }?.let { AcentoApp.Cliente(it) } ?: if (marketplace) AcentoApp.Plataforma else AcentoApp.Neutro
    }

    private fun aplicarConfig(c: ConfigCliente) {
        val principalAntes = _config.value.eventoPrincipal
        _config.value = c
        acento = acentoDe(c)
        if (!marketplace) {
            _configEvento.value = c
            catalogo = c.vista
            acentoEvento = acento
        }
        if (c.eventos != null) {
            _cartelera.value = _cartelera.value.copy(
                eventos = if (_cartelera.value.categoria == null) c.eventos else _cartelera.value.eventos,
                cursor = if (_cartelera.value.categoria == null) Cartelera.cursorSiguiente(c.eventos, 40) else _cartelera.value.cursor,
                actualizadaEn = c.obtenidaEn,
                sinRed = false,
            )
        }
        // El evento principal cambió (o la copia no lo sabía): Comprar sigue al principal si no se eligió otro.
        if (marketplace) return
        val nuevo = c.eventoPrincipal
        if (BuildConfig.DEMO && Demo.cliente != null) return
        if (nuevo != null && eventoHost == hostCliente && eventoSlug == (principalAntes ?: eventoSlug) && nuevo != eventoSlug) {
            eventoSlug = nuevo
            recargar()
        }
    }

    // --- Cliente de cada evento (app ExperienceBT) ----------------------------------------------

    /** Lo mejor que se sabe del cliente de [host] sin red: su ficha guardada o lo que dice la cartelera. */
    fun clienteDe(host: String): ConfigCliente {
        val h = host.lowercase()
        if (!marketplace && h == hostCliente) return _config.value
        clientes[h]?.let { return it }
        if (repo.hayCopia(h)) return repo.inicial(h).also { clientes[h] = it }
        val suyos = _config.value.eventos.orEmpty().filter { it.host == h }
        return suyos.firstNotNullOfOrNull { it.cliente }?.let { ConfigCliente.deEvento(it).copy(eventos = suyos) } ?: repo.inicial(h)
    }

    /** Lo que pinta un pase sin red: foto y fechas del evento de la orden. Host vacío si no se sabe nada de él. */
    fun clienteApp(o: OrdenGuardada): ClienteApp {
        if (!marketplace) return catalogo.let { c -> if (o.host == hostCliente) ClienteApp(o.host, c.portada, c.fechas, c.portadaEsFoto) else ClienteApp() }
        val c = clienteDe(o.host)
        if (o.eventoSlug == null || o.eventoSlug == c.eventoPrincipal) return c.vista.let { ClienteApp(o.host, it.portada, it.fechas, it.portadaEsFoto) }
        val e = (_config.value.eventos.orEmpty() + c.eventos.orEmpty()).firstOrNull { it.host == o.host && it.slug == o.eventoSlug } ?: return ClienteApp()
        val foto = e.imagen?.let { Encuadre.leer(it) }
        return ClienteApp(o.host, e.imagen, e.reloj.rango(e.inicia, e.termina), foto != null && foto.conocido && !foto.cartel)
    }

    /** Color de un boleto abierto: el de su cliente en la app ExperienceBT; el de la app en las demás. */
    fun acentoDeOrden(o: OrdenGuardada): AcentoApp =
        if (!marketplace) AcentoApp.Feria else acentoDe(o.marca ?: clienteDe(o.host).marca, AcentoApp.Plataforma)

    /** Qué buscar en el mapa para llegar al evento de una orden; null si no se sabe dónde es. */
    fun comoLlegar(o: OrdenGuardada): String? {
        val recibo = o.detalle?.let { d -> listOfNotNull(d.sede, d.direccion, d.ciudad).filter { it.isNotBlank() }.joinToString(", ") }?.takeIf { it.isNotBlank() }
        val c = if (marketplace) clienteDe(o.host) else _config.value
        val suyo = o.host == c.host && (!marketplace || o.eventoSlug == null || o.eventoSlug == c.eventoPrincipal)
        return c.vista.mapsQuery.takeIf { suyo && it.isNotBlank() } ?: recibo
    }

    /** Baja la ficha del cliente si no se tiene o ya es vieja. */
    private fun bajarCliente(host: String) {
        val h = host.lowercase()
        if (BuildConfig.DEMO || !Catalogo.permitido(h) || h in bajando) return
        if (repo.hayCopia(h) && !RepositorioCliente.vencida(clienteDe(h), System.currentTimeMillis(), primerPlano = true)) return
        bajando += h
        viewModelScope.launch {
            try {
                val nueva = repo.refrescar(h) ?: return@launch
                clientes[h] = nueva
                if (eventoHost == h) aplicarEvento(nueva)
            } finally {
                bajando -= h
            }
        }
    }

    /** Textos y color del evento abierto. Uno que no es el de la ficha de su cliente se arma con sus propios datos. */
    private fun aplicarEvento(c: ConfigCliente) {
        _configEvento.value = c
        acentoEvento = acentoDe(c)
        val e = (_carga.value as? Carga.Listo)?.evento
        val r = cartelera.value.eventos.firstOrNull { it.host == eventoHost && it.slug == eventoSlug }
        catalogo = when {
            activoEsPrincipal -> c.vista
            e != null -> EventoCatalogo.deOtro(
                c, eventoSlug, e.titulo, e.inicia, e.termina, e.extra.sede?.nombre, e.extra.sede?.ciudad, e.extra.sede?.direccion,
                e.extra.sede?.consultaMapa, e.extra.banner ?: e.extra.imagen, e.zona,
            )
            r != null -> EventoCatalogo.deOtro(c, eventoSlug, r.titulo, r.inicia, r.termina, r.sede, r.ciudad, null, null, r.imagen, r.zona)
            else -> EventoCatalogo.deOtro(c, eventoSlug, c.nombre, null, null, null, null, null, null, null)
        }
    }

    /** La pantalla del evento sobrevivió a que Android cerrara la app: se vuelve a cargar el que estaba abierto. */
    fun retomarEvento(): Boolean {
        if (eventoSlug.isNotEmpty()) return true
        val (host, slug) = prefs.getString("evento", null)?.split('|', limit = 2)?.takeIf { it.size == 2 } ?: return false
        abrirEvento(host, slug)
        return true
    }

    /** Pide la cartelera: la de todos los clientes en la app ExperienceBT, la del host en las demás. */
    private suspend fun pedirCartelera(
        limite: Int, categoria: String? = null, cuando: String? = null, cursor: String? = null, q: String? = null,
    ): JSONArray = apiDe(hostCliente).cartelera(limite, cursor, categoria, cuando, q, general = marketplace)

    /** Baja marca, ficha y cartelera del cliente en segundo plano; sin red se queda la copia. */
    fun refrescarCliente() {
        if (marketplace) {
            cargarCartelera(null)
            return
        }
        if (_refrescandoCliente.value) return
        _refrescandoCliente.value = true
        viewModelScope.launch {
            try {
                val nueva = repo.refrescar(hostCliente)
                if (nueva != null) aplicarConfig(nueva) else _cartelera.value = _cartelera.value.copy(sinRed = true)
            } finally {
                _refrescandoCliente.value = false
            }
        }
    }

    /** Al volver a primer plano: refresca la config si tiene más de 30 min (ronda 9 §4.1). */
    fun primerPlano() {
        if (BuildConfig.DEMO && Demo.sinRed) return
        if (_cuenta.value != null && System.currentTimeMillis() - ultimaSincronia > 10 * 60_000L) sincronizarCuenta()
        if (RepositorioCliente.vencida(_config.value, System.currentTimeMillis(), primerPlano = true)) refrescarCliente()
        // En segundo plano la espera se detiene: se retoma, y si la copia ya tiene un minuto se pregunta de una vez.
        vigilarVenta(ya = SystemClock.elapsedRealtime() - eventoVistoEn > 60_000L)
        vigilarCartelera()
    }

    /**
     * Al llegar la hora de la venta vuelve a pedir el evento, sin que nadie recargue: «La venta abre el…» pasa a poder
     * comprar, y si la fila esta encendida «Pagar» forma. La hora es la del servidor. [ya] pregunta sin esperar.
     */
    private fun vigilarVenta(ya: Boolean = false) {
        if (BuildConfig.DEMO && Demo.armado) return
        vigia?.cancel()
        val inicial = (_carga.value as? Carga.Listo)?.evento ?: return
        val host = eventoHost
        vigia = viewModelScope.launch {
            var cambio = VigiaVenta.proximo(inicial, RelojServidor.ahora())
            var dioLaHora = VigiaVenta.atrasada(inicial, RelojServidor.ahora())
            var espera = if (ya && !inicial.venta.puedeComprar || dioLaHora) 0L else falta(cambio) ?: return@launch
            var intento = 0
            while (true) {
                // Cada telefono pregunta en un momento distinto: a la hora de abrir hay miles esperando.
                delay(espera + Random.nextLong(200, 2_000))
                if (cambio?.isAfter(RelojServidor.ahora()) == false) dioLaHora = true
                val nuevo = runCatching { apiDe(host).evento(inicial.slug) }.getOrNull()
                val antes = _carga.value as? Carga.Listo ?: return@launch
                if (antes.evento.id != inicial.id || eventoHost != host) return@launch
                if (nuevo != null) {
                    val listo = Carga.Listo(nuevo, antes.pago ?: runCatching { apiDe(host).configPago() }.getOrNull())
                    eventoVistoEn = SystemClock.elapsedRealtime()
                    _carga.value = listo
                    val llave = llaveFavorito(host, nuevo.slug)
                    detalles[llave]?.let { detalles[llave] = Detalle(listo, it.campos, it.mapa) }
                    if (nuevo.venta.puedeComprar && !antes.evento.venta.puedeComprar) {
                        cotizarOfertas(nuevo)
                        if (activoEsPrincipal && !marketplace) sincronizarAviso(listo)
                    }
                    cambio = VigiaVenta.proximo(nuevo, RelojServidor.ahora())
                    // Ya abrió, o el promotor movió la apertura: no hay por qué insistir.
                    if (listo.ventaAbierta || (cambio != null && !nuevo.venta.puedeComprar)) dioLaHora = false
                }
                espera = when {
                    // Dio la hora y sigue cerrada, o no hubo respuesta: se insiste un rato.
                    dioLaHora || nuevo == null -> VigiaVenta.reintento(intento++) ?: return@launch
                    else -> { intento = 0; falta(cambio) ?: return@launch }
                }
            }
        }
    }

    private fun falta(cambio: Instant?): Long? = cambio?.let { (it.toEpochMilli() - RelojServidor.ahora().toEpochMilli()).coerceAtLeast(0) }

    /** Las tarjetas de la cartelera dicen «Abre el…»: al pasar la hora de cualquiera, se vuelve a pedir la lista. */
    private fun vigilarCartelera() {
        if (BuildConfig.DEMO && Demo.armado) return
        vigiaCartelera?.cancel()
        val lista = _cartelera.value.eventos
        if (lista.size < 2 && !marketplace) return
        val cambio = lista.mapNotNull { e -> e.venta.siguienteCambio?.takeIf { !e.venta.puedeComprar } }.minOrNull() ?: return
        vigiaCartelera = viewModelScope.launch {
            delay((falta(cambio) ?: 0) + Random.nextLong(500, 5_000))
            cargarCartelera()
        }
    }

    /**
     * Abre un evento del cliente (tarjeta de la cartelera, enlace `/events/{slug}`): pasa a ser el que compra
     * «Comprar» y su host manda en pago, apartados, orden y fila (ronda 9 §1.6).
     */
    fun abrirEvento(host: String, slug: String) {
        if (BuildConfig.DEMO && marketplace) return demoEventoPlataforma(host, slug)
        if (host.equals(eventoHost, ignoreCase = true) && slug == eventoSlug && _carga.value is Carga.Listo) return
        eventoHost = host.lowercase()
        eventoSlug = slug
        val visto = detalles[llaveFavorito(eventoHost, slug)]
        _carga.value = visto?.listo ?: Carga.Cargando
        _charla.value = emptyList()
        if (marketplace) {
            prefs.edit().putString("evento", llaveFavorito(eventoHost, slug)).apply()
            aplicarEvento(clienteDe(eventoHost))
            bajarCliente(eventoHost)
        }
        _campos.value = visto?.campos ?: CamposCompra()
        _cotizacion.value = Cotizacion()
        totales.clear()
        _conCargos.value = emptyMap()
        sondeo?.cancel()
        _fila.value = PasoFila.Fuera
        soltarApartado()
        codigoVenta = null
        codigoRechazado = false
        _promo.value = EstadoPromo()
        _mapa.value = visto?.mapa
        _mapaPendiente.value = false
        _butacas.value = emptyMap()
        _espera.value = EstadoEspera.Quieta
        llaveEspera = null
        if (!(BuildConfig.DEMO && Demo.pantalla != null)) cargarLugar()
        recargar()
    }

    /** Al cerrar el detalle en modo evento único, Comprar vuelve al evento principal. */
    fun volverAPrincipal() {
        if (marketplace) return
        val principal = _config.value.eventoPrincipal ?: return
        abrirEvento(hostCliente, principal)
    }

    // --- Cartelera (ronda 9 §1.3) ---------------------------------------------------------------

    /** Chip de categoría (null = «Todo») o jalar para actualizar. */
    fun cargarCartelera(categoria: String? = _cartelera.value.categoria) {
        if (BuildConfig.DEMO && (Demo.cartelera || marketplace)) return
        trabajoCartelera?.cancel()
        _cartelera.value = _cartelera.value.copy(categoria = categoria, cargando = true)
        trabajoCartelera = viewModelScope.launch {
            val a = apiDe(hostCliente)
            val lista = try {
                pedirCartelera(LIMITE_CARTELERA, categoria = categoria)
            } catch (e: ApiError) {
                _cartelera.value = _cartelera.value.copy(cargando = false, sinRed = true)
                return@launch
            } catch (e: org.json.JSONException) {
                _cartelera.value = _cartelera.value.copy(cargando = false, sinRed = true)
                return@launch
            }
            val eventos = Cartelera.leerEventos(lista, hostCliente)
            if (categoria == null) {
                if (marketplace) aplicarConfig(repo.guardarPlataforma(hostCliente, lista)) else repo.guardarCartelera(hostCliente, lista)
            }
            val facetas = if (marketplace) {
                if (categoria == null) Cartelera.facetasDe(eventos) else _cartelera.value.facetas
            } else _cartelera.value.facetas ?: runCatching { Cartelera.leerFacetas(a.facetas()) }.getOrNull()
            val semana = if (categoria == null) {
                runCatching { Cartelera.leerEventos(pedirCartelera(12, cuando = "WEEK"), hostCliente) }.getOrDefault(emptyList())
            } else {
                _cartelera.value.semana
            }
            _cartelera.value = _cartelera.value.copy(
                eventos = eventos, facetas = facetas, semana = semana, cargando = false, sinRed = false,
                cursor = Cartelera.cursorSiguiente(eventos, LIMITE_CARTELERA), actualizadaEn = System.currentTimeMillis(),
            )
            vigilarCartelera()
        }
    }

    /** Busca por título, lugar, ciudad o género en toda la cartelera del cliente, no solo en lo ya cargado. */
    suspend fun buscarEventos(texto: String): List<EventoResumen> {
        if (BuildConfig.DEMO && (Demo.cartelera || marketplace)) {
            return _cartelera.value.eventos.filter { (it.titulo + " " + it.renglon).contains(texto, ignoreCase = true) }
        }
        return Cartelera.leerEventos(pedirCartelera(40, q = texto), hostCliente)
    }

    /** Siguiente página de «Próximos» (`cursor` = `id` del último). */
    fun masCartelera() {
        val actual = _cartelera.value
        val cursor = actual.cursor ?: return
        if (actual.cargandoMas || actual.cargando) return
        _cartelera.value = actual.copy(cargandoMas = true)
        viewModelScope.launch {
            val mas = runCatching {
                Cartelera.leerEventos(pedirCartelera(LIMITE_CARTELERA, cursor = cursor, categoria = actual.categoria), hostCliente)
            }.getOrNull()
            val ahora = _cartelera.value
            _cartelera.value = if (mas == null) {
                ahora.copy(cargandoMas = false)
            } else {
                ahora.copy(
                    eventos = (ahora.eventos + mas).distinctBy { it.id }, cargandoMas = false,
                    cursor = Cartelera.cursorSiguiente(mas, LIMITE_CARTELERA),
                )
            }
        }
    }

    fun recargar() {
        trabajo?.cancel()
        vigia?.cancel()
        val host = eventoHost
        val slug = eventoSlug
        if (slug.isEmpty()) {
            // Aún no se abre ningún evento: solo se ponen al día los boletos guardados.
            trabajo = viewModelScope.launch { refrescarBoletos() }
            return
        }
        trabajo = viewModelScope.launch {
            if (_carga.value !is Carga.Listo) _carga.value = Carga.Cargando
            val llave = llaveFavorito(host, slug)
            _carga.value = try {
                val d = (adelantos.remove(llave) ?: pedirDetalle(host, slug)).await()
                _campos.value = d.campos
                // Los precios pudieron cambiar: el total se vuelve a pedir.
                totales.clear()
                if (d.mapa != null) _mapa.value = d.mapa
                _mapaPendiente.value = d.listo.evento.extra.modoMapa && _mapa.value == null
                detalles[llave] = d
                d.listo.also { if (activoEsPrincipal && !marketplace) sincronizarAviso(it) }
            } catch (e: ApiError) {
                if (_carga.value is Carga.Listo) return@launch
                Carga.Error(e.message ?: "No pudimos cargar el evento.", e.sinRed, noEncontrado = e.status == 404)
            } catch (e: org.json.JSONException) {
                if (_carga.value is Carga.Listo) return@launch
                Carga.Error("La respuesta del servidor no se pudo leer.", false)
            }
            if (marketplace) {
                aplicarEvento(_configEvento.value)
                revisarAvisoEvento()
            }
            val listo = _carga.value as? Carga.Listo
            if (listo != null) {
                eventoVistoEn = SystemClock.elapsedRealtime()
                vigilarVenta()
                cotizarOfertas(listo.evento)
                // Mapa de zonas (§2.1): sin mapa (404) o sin red, la compra cae a la lista de ofertas.
                if (listo.evento.extra.modoMapa) {
                    runCatching { apiDe(host).mapa(listo.evento.id) }.getOrNull()?.let { m ->
                        _mapa.value = m
                        detalles[llave] = Detalle(listo, _campos.value, m)
                    }
                    _mapaPendiente.value = false
                }
            }
            refrescarBoletos()
        }
    }

    /** Evento, cobro y campos a la vez: antes iban en fila y cada uno sumaba su espera. */
    private fun pedirDetalle(host: String, slug: String): Deferred<Detalle> = viewModelScope.async(SupervisorJob()) {
        val a = apiDe(host)
        val pago = async { runCatching { a.configPago() }.getOrNull() }
        val campos = async { runCatching { a.camposCompra(slug) }.getOrNull() }
        val evento = a.evento(slug)
        Detalle(Carga.Listo(evento, pago.await()), campos.await() ?: CamposCompra(maxPorOrden = evento.extra.maxPorOrden), null)
    }

    /** Lo que la cartelera ya sabe del evento abierto, para enseñarlo mientras llega su detalle. */
    fun resumenAbierto(): EventoResumen? =
        (_cartelera.value.eventos + _cartelera.value.semana).firstOrNull { it.host == eventoHost && it.slug == eventoSlug }

    /** El dedo ya está sobre la tarjeta: se adelanta el detalle para que la pantalla abra con él. */
    fun adelantar(host: String, slug: String) {
        val llave = llaveFavorito(host, slug)
        if (BuildConfig.DEMO && Demo.sinRed || llave in detalles || llave in adelantos || !Catalogo.permitido(host)) return
        adelantos[llave] = pedirDetalle(host.lowercase(), slug).also { d -> d.invokeOnCompletion { if (it != null) viewModelScope.launch { adelantos.remove(llave) } } }
        // Si no lo abre enseguida, ese adelanto ya no vale: un evento cambia de precio y de cupo.
        viewModelScope.launch {
            delay(30_000)
            adelantos.remove(llave)
        }
    }

    /** Cotiza un boleto de cada oferta (`POST /pricing/calculate-cart`) para enseñar su precio con cargos. */
    private fun cotizarOfertas(evento: Evento) {
        trabajoPrecios?.cancel()
        val libres = evento.ofertas.filter { it.disponible && it.precio > 0 }.take(MAX_COTIZADAS)
        if (libres.isEmpty()) return
        val a = api
        trabajoPrecios = viewModelScope.launch {
            _conCargos.value = libres.map { o -> async { o.id to runCatching { a.cotizar(evento.id, mapOf(o.id to 1)).total }.getOrNull() } }
                .awaitAll().mapNotNull { (id, t) -> t?.takeIf { it > 0 }?.let { id to it } }.toMap()
        }
    }

    /** Nombre y correo de quien compra: los de su cuenta o los de su última compra en este teléfono. */
    val datosComprador: Pair<String, String>
        get() = _cuenta.value?.let { it.nombre to it.correo }
            ?: cartera.ordenes.value.sortedByDescending { it.guardadaEn }.firstNotNullOfOrNull { o -> o.detalle?.takeIf { !it.correo.isNullOrBlank() } }
                ?.let { it.nombre.orEmpty() to it.correo.orEmpty() }
            ?: ("" to "")

    /** Tope de boletos por compra del evento activo (ronda 9 §1.6): `checkout-fields` > evento > 10. */
    fun topePorCompra(): Int {
        val e = (_carga.value as? Carga.Listo)?.evento
        return (_campos.value.maxPorOrden ?: e?.extra?.maxPorOrden ?: 10).coerceIn(1, 40)
    }

    fun cambiarApariencia(a: Apariencia) {
        prefs.edit().putString("apariencia", a.name).apply()
        _apariencia.value = a
    }

    fun avisar(texto: String?) { _aviso.value = texto }

    /** Al abrir «Mis boletos» se apaga el punto de boleto nuevo de la barra. */
    fun marcarVistas() = cartera.marcarVistas()

    // --- Total real (ronda 8 §4.1) ----------------------------------------------------------------

    /**
     * Pide el total de la API para el [carrito] con 300 ms de espera (cancela el anterior). Sin red se queda sin total y
     * la pantalla dice «más cargos».
     */
    fun cotizarCarrito(carrito: Map<String, Int>) {
        val listo = _carga.value as? Carga.Listo ?: return
        val limpio = carrito.filterValues { it > 0 }
        val cantidad = limpio.values.sum()
        if (cantidad == 0) {
            trabajoTotal?.cancel()
            _cotizacion.value = Cotizacion(0, null, cargando = false, carrito = limpio)
            return
        }
        totales[limpio]?.let {
            trabajoTotal?.cancel()
            _cotizacion.value = Cotizacion(cantidad, it, cargando = false, carrito = limpio)
            return
        }
        if (BuildConfig.DEMO && Demo.armado) {
            _cotizacion.value = Cotizacion(cantidad, Demo.cobro(listo.evento.ofertas, limpio), carrito = limpio)
            return
        }
        _cotizacion.value = Cotizacion(cantidad, null, cargando = true, carrito = limpio)
        trabajoTotal?.cancel()
        trabajoTotal = viewModelScope.launch {
            delay(300)
            val d = try {
                api.cotizar(listo.evento.id, limpio, _promo.value.aplicado)
            } catch (e: ApiError) {
                null
            } catch (e: org.json.JSONException) {
                null
            }
            if (d != null) totales[limpio] = d
            _cotizacion.value = Cotizacion(cantidad, d, cargando = false, carrito = limpio)
        }
    }

    // --- Compra ----------------------------------------------------------------------------------

    /**
     * «Pagar» en Comprar: con la fila encendida (y sin pase vigente) primero se forma; si no, abre la hoja de datos.
     */
    fun pedirPagar() {
        val listo = _carga.value as? Carga.Listo ?: return
        if (listo.evento.filaVirtual && paseVigente() == null) entrarFila() else _abrirHoja.value = true
    }

    fun hojaAbierta() { _abrirHoja.value = false }

    // --- Apartado con reloj (ronda 9 §2.3) y códigos (§2.4) -------------------------------------

    /**
     * Aparta el [carrito] al abrir la hoja de datos: una `sessionId` UUID por compra, el pase de la fila si lo hay y
     * el código de preventa como `saleCode`. Si ya hay un apartado vivo del mismo carrito se reusa (girar la pantalla
     * o reabrir la hoja no aparta dos veces); si es de otro carrito, se suelta primero.
     */
    fun apartar(carrito: Map<String, Int>) {
        val listo = _carga.value as? Carga.Listo ?: return
        val limpio = carrito.filterValues { it > 0 }
        if (limpio.isEmpty()) return
        val propias = _butacas.value.filter { (id, l) -> l.isNotEmpty() && limpio[id] == l.size }
        val idsPropios = propias.values.flatten().map { it.id }.toSet()
        // Capturas: apartado de muestra con su reloj, sin ir a la red.
        if (BuildConfig.DEMO && (Demo.cliente != null || Demo.pantalla != null)) {
            val ids = limpio.mapValues { (k, n) -> List(n) { "demo-$k-$it" } }
            // «comprar-pagar» enseña también fila y lugares, como lo devuelve una zona numerada.
            val lugaresDemo = if (Demo.pantalla == "comprar-pagar") {
                listOf(mx.experiencebt.boletos.data.Lugar("VIP", "C", "7"), mx.experiencebt.boletos.data.Lugar("VIP", "C", "8"))
            } else {
                emptyList()
            }
            _apartado.value = EstadoApartado.Listo(Apartado(ids, "demo", Instant.now().plusSeconds(14 * 60 + 32), lugares = lugaresDemo))
            return
        }
        when (val actual = _apartado.value) {
            EstadoApartado.Pidiendo -> return
            is EstadoApartado.Listo -> {
                val vivo = RelojApartado.restantes(actual.a.expira, Instant.now()) > MARGEN_APARTADO_S
                if (vivo && actual.a.carrito == limpio && actual.a.codigoVenta == codigoVenta &&
                    actual.a.elegidas == idsPropios
                ) return
                soltarApartado()
            }
            else -> Unit
        }
        _apartado.value = EstadoApartado.Pidiendo
        val a = api
        val codigo = codigoVenta?.takeIf { listo.evento.pideCodigo || listo.evento.extra.requiereCodigo }
        // Zonas numeradas del mapa (§2.2): la API elige los mejores lugares juntos.
        val numeradas = mx.experiencebt.boletos.data.LectorMapa.leer(_mapa.value, listo.evento.ofertas)?.zonas
            ?.filter { it.tipo != mx.experiencebt.boletos.data.TipoZona.DE_PIE }?.map { it.ofertaId }?.toSet().orEmpty()
        viewModelScope.launch {
            val sesion = Api.nuevaLlave()
            val pase = paseVigente()
            val lineas = linkedMapOf<String, List<String>>()
            val vencen = mutableListOf<Instant?>()
            val lugares = mutableListOf<mx.experiencebt.boletos.data.Lugar>()
            try {
                for ((ofertaId, n) in limpio) {
                    val suyas = propias[ofertaId]
                    val r = if (suyas != null) {
                        val seccion = listo.evento.ofertas.firstOrNull { it.id == ofertaId }?.nombre
                        a.apartarLugares(listo.evento.id, suyas, seccion, sesion, pase, codigo)
                    } else if (ofertaId in numeradas) {
                        a.apartarMejores(listo.evento.id, ofertaId, n, sesion, pase, codigo)
                    } else {
                        a.apartar(listo.evento.id, ofertaId, n, sesion, pase, codigo)
                    }
                    lineas[ofertaId] = r.ids
                    vencen += r.expira
                    lugares += r.lugares
                }
                val ap = Apartado(lineas, sesion, RelojApartado.vencimiento(vencen, Instant.now()), codigo, lugares, idsPropios)
                codigoRechazado = false
                _apartado.value = EstadoApartado.Listo(ap)
                vigilar(ap)
            } catch (e: ApiError) {
                val ids = lineas.values.flatten()
                if (ids.isNotEmpty()) a.liberar(ids, sesion)
                _apartado.value = EstadoApartado.Ninguno
                when {
                    // La fila se encendió después de cargar el evento: se forma sin enseñar error.
                    e.codigo == EstadoFila.REQUERIDA -> entrarFila()
                    e.codigo in EstadoFila.PASE_GASTADO -> {
                        guardarLugar(null)
                        _fila.value = PasoFila.Vencida
                    }
                    // Otra persona se quedó con uno de los lugares elegidos: se vuelve a elegir.
                    e.status == 409 && propias.isNotEmpty() -> {
                        _butacas.value = emptyMap()
                        _compra.value = Compra.Fallo("Uno de tus lugares se acaba de ocupar. Elige otros o deja que te demos los mejores.")
                    }
                    // Preventa: el código no abre ninguna fase (403 «Código de preventa inválido o expirado»).
                    codigo != null && e.status == 403 -> {
                        codigoRechazado = true
                        _compra.value = Compra.Fallo(Codigo.PREVENTA_INVALIDO)
                    }
                    else -> {
                        _compra.value = Compra.Fallo(e.message ?: "No pudimos apartar tus accesos.")
                        // Se acabaron mientras elegía: la lista enseña lo que de verdad queda.
                        if (e.status == 400 || e.status == 409) refrescarDisponibilidad()
                    }
                }
            } catch (e: org.json.JSONException) {
                val ids = lineas.values.flatten()
                if (ids.isNotEmpty()) a.liberar(ids, sesion)
                _apartado.value = EstadoApartado.Ninguno
                _compra.value = Compra.Fallo("La respuesta del servidor no se pudo leer.")
            }
        }
    }

    /** Al vencer el apartado sin pagar: se libera (por si la API aún no lo expira) y se pregunta si reintentar. */
    private fun vigilar(ap: Apartado) {
        relojApartado?.cancel()
        val host = eventoHost
        relojApartado = viewModelScope.launch {
            val ms = java.time.Duration.between(Instant.now(), ap.expira).toMillis()
            if (ms > 0) delay(ms)
            val actual = _apartado.value as? EstadoApartado.Listo ?: return@launch
            if (actual.a != ap || _compra.value is Compra.Apartando) return@launch
            _apartado.value = EstadoApartado.Vencido(ap.carrito)
            apiDe(host).liberar(ap.ids, ap.sesion)
        }
    }

    /**
     * Salir de la compra (cerrar la hoja, cambiar de pestaña, volver): suelta el apartado con
     * `DELETE /inventory/holds/:id?sessionId=`. Un apartado que ya respalda una orden no se toca.
     */
    fun soltarApartado() {
        relojApartado?.cancel()
        val actual = _apartado.value
        _apartado.value = EstadoApartado.Ninguno
        if (actual is EstadoApartado.Listo && _compra.value !is Compra.Apartando) {
            val host = eventoHost
            // Fuera del alcance del modelo: si la pantalla se cierra junto con él, el DELETE igual sale.
            kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.IO).launch {
                apiDe(host).liberar(actual.a.ids, actual.a.sesion)
            }
        }
    }

    override fun onCleared() {
        soltarApartado()
        super.onCleared()
    }

    /** «Volver a intentarlo» en «Se liberaron tus boletos»: reabre la hoja, que aparta de nuevo. */
    fun reintentarApartado() {
        _apartado.value = EstadoApartado.Ninguno
        pedirPagar()
    }

    /** Cerrar «Se liberaron tus boletos» sin reintentar. */
    fun cerrarVencido() {
        if (_apartado.value is EstadoApartado.Vencido) _apartado.value = EstadoApartado.Ninguno
    }

    /** Paso «Esta preventa necesita un código»: guarda el código limpio (aún no aparta). */
    fun usarCodigoVenta(texto: String?) {
        codigoVenta = texto?.let { Codigo.limpio(it) }?.takeIf { it.isNotEmpty() }
        codigoRechazado = false
    }

    /** «¿Tienes un código?» de promoción: lo valida con la API y, si vale, el total se vuelve a pedir con él. */
    fun aplicarPromo(texto: String) {
        val listo = _carga.value as? Carga.Listo ?: return
        val codigo = Codigo.limpio(texto)
        if (!Codigo.valido(codigo)) {
            _promo.value = EstadoPromo(mensaje = Codigo.PROMO_INVALIDO, error = true)
            return
        }
        if (_promo.value.validando) return
        _promo.value = _promo.value.copy(validando = true, mensaje = null, error = false)
        val a = api
        viewModelScope.launch {
            val v = try {
                a.validarCodigo(listo.evento.id, codigo)
            } catch (e: ApiError) {
                _promo.value = EstadoPromo(mensaje = if (e.sinRed) Codigo.PROMO_SIN_RED else Codigo.PROMO_INVALIDO, error = true)
                return@launch
            } catch (e: org.json.JSONException) {
                _promo.value = EstadoPromo(mensaje = Codigo.PROMO_INVALIDO, error = true)
                return@launch
            }
            _promo.value = if (v.valido) EstadoPromo(aplicado = codigo, mensaje = v.mensaje) else EstadoPromo(mensaje = v.mensaje, error = true)
            recotizar()
        }
    }

    fun quitarPromo() {
        _promo.value = EstadoPromo()
        recotizar()
    }

    /** El código cambió: los totales guardados ya no valen y se pide de nuevo el del carrito actual. */
    private fun recotizar() {
        totales.clear()
        val c = _cotizacion.value
        if (c.carrito.isNotEmpty()) cotizarCarrito(c.carrito)
    }

    /**
     * «Pagar» en la hoja de datos: crea la orden con el apartado vivo (una línea por oferta), los datos de cada
     * boleto si el evento los pide ([asistentes], en el orden de los apartados) y el código de promoción aplicado.
     * Todo va al host del evento: pago, apartados, orden y fila.
     */
    fun pagar(nombre: String, correo: String, asistentes: List<Asistente>) {
        val listo = _carga.value as? Carga.Listo ?: return
        val ap = (_apartado.value as? EstadoApartado.Listo)?.a ?: return
        if (_compra.value is Compra.Apartando) return
        _compra.value = Compra.Apartando
        val cantidad = ap.cantidad
        val mostrado = _cotizacion.value.desglose?.takeIf {
            it.cantidad == cantidad && _cotizacion.value.carrito == ap.carrito
        }
        val campos = _campos.value
        val host = eventoHost
        val a = api
        val marca = _configEvento.value.takeIf { it.host == host }?.marca
        val promo = _promo.value.aplicado
        viewModelScope.launch {
            val pase = paseVigente()
            try {
                val datos = if (campos.pideAsistentes) JSONArray(asistentes.take(cantidad).map { it.aJson(campos) }) else null
                val orden = a.crearOrden(listo.evento.id, ap.lineas, nombre, correo, Api.nuevaLlave(), pase, datos, promo, Origen(getApplication()).de(host))
                // Los apartados ya respaldan la orden: el reloj se apaga y salir de la compra ya no los suelta.
                relojApartado?.cancel()
                _apartado.value = EstadoApartado.Ninguno
                val ahora = System.currentTimeMillis()
                cartera.guardar(
                    OrdenGuardada(
                        host, orden.publicId, orden.token, listo.evento.titulo, EstadoPago.PENDIENTE.api,
                        emptyList(), ahora, vista = false, urlPago = orden.urlPago, creadaEn = ahora,
                        eventoSlug = listo.evento.slug, inicia = listo.evento.inicia?.toEpochMilli(),
                        termina = listo.evento.termina?.toEpochMilli(), marca = marca, zona = listo.evento.zona,
                    ),
                )
                _compra.value = when {
                    // El total de la orden manda: si no es el que se enseñó (o nunca se enseñó uno), se
                    // pregunta antes de cobrar.
                    orden.total > 0 && (mostrado == null || mostrado.difiereDe(orden.total)) ->
                        Compra.TotalCambio(
                            orden.publicId, orden.token, orden.urlPago, orden.total, ap.ids, ap.sesion,
                            habiaTotal = mostrado != null,
                        )
                    orden.urlPago != null -> Compra.EnPago(orden.publicId, orden.token, orden.urlPago)
                    else -> Compra.Revisando(orden.publicId).also { revisar(orden.publicId) }
                }
            } catch (e: ApiError) {
                val otra = e.pendiente
                if (otra != null) {
                    // La señal se cortó al pagar y la orden sí se había creado: se termina esa, no se cobra dos veces.
                    val d = runCatching { a.detalle(otra.first, otra.second) }.getOrNull()
                    if (d?.urlPago != null) {
                        relojApartado?.cancel()
                        _apartado.value = EstadoApartado.Ninguno
                        val ahora = System.currentTimeMillis()
                        cartera.guardar(
                            OrdenGuardada(
                                host, otra.first, otra.second, listo.evento.titulo, EstadoPago.PENDIENTE.api, emptyList(), ahora,
                                vista = false, eventoSlug = listo.evento.slug, marca = marca,
                            ).conDetalle(d, ahora),
                        )
                        _compra.value = Compra.TotalCambio(otra.first, otra.second, d.urlPago, d.total, ap.ids, ap.sesion, pendiente = e.message)
                        return@launch
                    }
                }
                _compra.value = Compra.Quieta
                // 409/410: los apartados ya no valen (vencieron o se tomaron). Se sueltan y se vuelve a elegir.
                if (e.sinApartado) soltarApartado()
                when {
                    e.codigo == EstadoFila.REQUERIDA -> {
                        soltarApartado()
                        entrarFila()
                    }
                    e.codigo in EstadoFila.PASE_GASTADO -> {
                        soltarApartado()
                        guardarLugar(null)
                        _fila.value = PasoFila.Vencida
                    }
                    else -> _compra.value = Compra.Fallo(e.message ?: "No pudimos crear tu orden.")
                }
            } catch (e: org.json.JSONException) {
                _compra.value = Compra.Fallo("La respuesta del servidor no se pudo leer.")
            }
        }
    }

    /** «Pagar $X» en la hoja «El total cambió»: abre el cobro con el total nuevo. */
    fun aceptarTotal() {
        val c = _compra.value as? Compra.TotalCambio ?: return
        _compra.value = if (c.url != null) {
            Compra.EnPago(c.publicId, c.token, c.url)
        } else {
            Compra.Revisando(c.publicId).also { revisar(c.publicId) }
        }
    }

    /** «Cancelar» en la hoja «El total cambió»: libera los apartados y quita la orden sin pagar. */
    fun rechazarTotal() {
        val c = _compra.value as? Compra.TotalCambio ?: return
        _compra.value = Compra.Quieta
        val host = cartera.buscar(c.publicId)?.host ?: eventoHost
        cartera.quitar(c.publicId)
        viewModelScope.launch { apiDe(host).liberar(c.apartados, c.sesion) }
    }

    /** Al volver del cobro: consulta el estado unas veces antes de darlo por pendiente. */
    fun revisar(publicId: String) {
        _compra.value = Compra.Revisando(publicId)
        viewModelScope.launch {
            val a = apiDe(cartera.buscar(publicId)?.host ?: eventoHost)
            repeat(6) { intento ->
                val estado = runCatching { a.estadoOrden(publicId) }.getOrNull()
                if (estado?.pagada == true) {
                    descargarCodigos(publicId)
                    _compra.value = Compra.Lista(publicId)
                    return@launch
                }
                if (estado?.cancelada == true) {
                    val nuevo = estado.estado
                    cartera.actualizar(publicId) { it.copy(estado = nuevo.ifBlank { it.estado }, urlPago = null) }
                    // El recibo dice si el pago llegó sin lugar (`posOps.paidUnfulfilled`): esa orden no se quita.
                    refrescarDetalle(publicId, forzar = true)
                    _compra.value = if (cartera.buscar(publicId)?.pagoSinLugar == true) {
                        Compra.Fallo("Tu pago llegó cuando ya no había lugar. Te contactaremos para devolverlo; la compra queda en Mis boletos.")
                    } else {
                        cartera.quitar(publicId)
                        Compra.Fallo("El pago no se completó. No se hizo ningún cargo; puedes intentarlo de nuevo.")
                    }
                    return@launch
                }
                delay(1500L + intento * 1000L)
            }
            _compra.value = Compra.Pendiente(publicId)
        }
    }

    fun terminarCompra() { _compra.value = Compra.Quieta }

    /** Agrega un boleto desde el enlace del correo. */
    fun agregarDesdeEnlace(texto: String): Boolean {
        val (host, id, token) = Cartera.leerEnlace(texto) ?: return false
        if (cartera.buscar(id) == null) {
            // El título real llega con el detalle; mientras, el del evento principal si el enlace es de este cliente.
            val titulo = if (!marketplace && host == hostCliente) catalogo.titulo else "Tu compra"
            cartera.guardar(OrdenGuardada(host, id, token, titulo, EstadoPago.PENDIENTE.api, emptyList(), System.currentTimeMillis(), vista = false))
        } else {
            // Reabrir el enlace del correo reactiva un boleto con la llave vencida (la del correo dura hasta la feria).
            cartera.actualizar(id) { it.copy(token = token, enlaceVencido = false) }
        }
        viewModelScope.launch {
            refrescarDetalle(id, forzar = true)
            descargarCodigos(id, forzar = true)
        }
        return true
    }

    /**
     * Confirma el pago y baja las llaves del QR dinámico; el QR fijo viejo ya no entra en la puerta. Las órdenes ya
     * cerradas (fallidas, canceladas, reembolsadas) no se preguntan salvo que el comprador toque «Actualizar».
     */
    private suspend fun descargarCodigos(publicId: String, forzar: Boolean = false) {
        val guardada = cartera.buscar(publicId) ?: return
        if (guardada.token.isBlank()) return
        if (!guardada.pagada) {
            if (guardada.pago.final && !forzar) return
            // «Reintentar» en «Confirmando tu pago»: el spinner y el error salen de los mismos flujos que los pases.
            if (publicId in _descargando.value) return
            _descargando.value = _descargando.value + publicId
            val estado = try {
                apiDe(guardada.host).estadoOrden(publicId).also { _falloPases.value = _falloPases.value - publicId }
            } catch (e: ApiError) {
                _falloPases.value = _falloPases.value + (publicId to e)
                null
            } catch (e: org.json.JSONException) {
                _falloPases.value = _falloPases.value + (publicId to ApiError(-1, "La respuesta del servidor no se pudo leer."))
                null
            } finally {
                _descargando.value = _descargando.value - publicId
            } ?: return
            cartera.actualizar(publicId) {
                it.copy(estado = estado.estado.ifBlank { it.estado }, urlPago = if (estado.pagada || estado.cancelada) null else it.urlPago)
            }
            // Una orden fallida puede ser un pago que llegó sin lugar (`posOps.paidUnfulfilled`): solo lo dice el detalle.
            if (estado.cancelada) refrescarDetalle(publicId, forzar = true)
            if (!estado.pagada) return
            // Con el evento cancelado no hay pases que bajar.
            if (guardada.eventoCancelado) return
        }
        bajarPases(publicId)
    }

    /**
     * Refresca en segundo plano los pases de una orden pagada (al abrir el boleto y al volver a primer plano), y
     * con ellos la llave de la orden. Si no hay señal se queda la copia guardada; si nunca se bajaron, el boleto
     * pide conectarse una vez.
     */
    fun refrescarPases(publicId: String) {
        val o = cartera.buscar(publicId) ?: return
        if (o.recibida) {
            sincronizarCuenta()
            return
        }
        if (o.token.isBlank()) return
        viewModelScope.launch {
            refrescarDetalle(publicId, forzar = false, vigencia = UNA_HORA)
            if (o.pagada) bajarPases(publicId) else descargarCodigos(publicId)
        }
    }

    /** «Actualizar» en la pantalla de una orden sin QR: estado, detalle y llave, aunque la orden ya esté cerrada. */
    fun actualizarOrden(publicId: String) {
        viewModelScope.launch {
            refrescarDetalle(publicId, forzar = true)
            descargarCodigos(publicId, forzar = true)
        }
    }

    private suspend fun bajarPases(publicId: String) {
        val guardada = cartera.buscar(publicId) ?: return
        if (guardada.token.isBlank() || publicId in _descargando.value) return
        _descargando.value = _descargando.value + publicId
        try {
            val pases = apiDe(guardada.host).pases(publicId, guardada.token)
            // Reemplazar la copia entera concilia: un pase reembolsado o transferido ya no viene y deja de salir.
            cartera.actualizar(publicId) {
                it.copy(
                    estado = if (it.pago.conAccesos) it.estado else EstadoPago.PAGADA.api,
                    titulo = pases.eventTitle?.takeIf { t -> t.isNotBlank() } ?: it.titulo,
                    pases = pases,
                    enlaceVencido = false,
                    urlPago = null,
                )
            }
            _falloPases.value = _falloPases.value - publicId
        } catch (e: ApiError) {
            if (e.llaveVencida) cartera.actualizar(publicId) { it.copy(enlaceVencido = true) }
            _falloPases.value = _falloPases.value + (publicId to e)
        } catch (e: org.json.JSONException) {
            _falloPases.value = _falloPases.value + (publicId to ApiError(-1, "La respuesta del servidor no se pudo leer."))
        } finally {
            _descargando.value = _descargando.value - publicId
        }
    }

    /**
     * Detalle de la compra y renovación de la llave (ronda 8 §4.4–4.5): `GET /orders/:id?token=` devuelve una
     * `capabilityToken` nueva (pagada: hasta un día después del evento, entre 45 y 400 días; si no, 45 días); guardarla
     * evita que la llave de la compra caduque antes de la feria. Sin [forzar], solo si el último detalle tiene más de
     * [vigencia]. Con 401 conserva los pases y marca el enlace vencido.
     */
    private suspend fun refrescarDetalle(publicId: String, forzar: Boolean, vigencia: Long = UN_DIA) {
        val o = cartera.buscar(publicId) ?: return
        if (o.token.isBlank()) return
        if (!forzar && System.currentTimeMillis() - o.detalleEn < vigencia) return
        try {
            val d = apiDe(o.host).detalle(publicId, o.token)
            cartera.actualizar(publicId) { it.conDetalle(d, System.currentTimeMillis()) }
            _falloDetalle.value = _falloDetalle.value - publicId
        } catch (e: ApiError) {
            if (e.llaveVencida) cartera.actualizar(publicId) { it.copy(enlaceVencido = true) }
            _falloDetalle.value = _falloDetalle.value + (publicId to e)
        } catch (e: org.json.JSONException) {
            _falloDetalle.value = _falloDetalle.value + (publicId to ApiError(-1, "La respuesta del servidor no se pudo leer."))
        }
    }

    /** Al abrir «Detalles de la compra»: refresca en segundo plano si el recibo guardado tiene más de una hora. */
    fun verDetalle(publicId: String) {
        viewModelScope.launch { refrescarDetalle(publicId, forzar = false, vigencia = UNA_HORA) }
    }

    /**
     * Al abrir la app: renueva la llave de cada orden (una vez al día como mucho; así ninguna llega vencida a la
     * feria aunque la app se abra solo de vez en cuando), y refresca estado y pases.
     */
    private suspend fun refrescarBoletos() {
        cartera.ordenes.value.filter { it.token.isNotBlank() }.forEach {
            refrescarDetalle(it.publicId, forzar = false)
            descargarCodigos(it.publicId)
        }
    }

    // --- Fila virtual (ronda 8 §4.2) ------------------------------------------------------------

    /** El lugar en la fila es por evento (ronda 9: un evento por host y slug); el de la Feria conserva su llave. */
    private fun llaveFila(): String = if (activoEsPrincipal && eventoHost == Catalogo.HOST_FERIA) "fila" else "fila:$eventoHost:$eventoSlug"

    private fun cargarLugar() {
        val raw = prefs.getString(llaveFila(), null)
        _lugar.value = raw?.let { runCatching { LugarFila.deJson(JSONObject(it)) }.getOrNull() }
    }

    private fun guardarLugar(l: LugarFila?) {
        _lugar.value = l
        if (BuildConfig.DEMO && Demo.pantalla != null) return
        val llave = llaveFila()
        prefs.edit().apply { if (l == null) remove(llave) else putString(llave, l.aJson().toString()) }.apply()
    }

    /**
     * El pase de la fila si sigue vigente, con 5 s de margen: un pase que vence mientras viaja la petición
     * hace fallar el apartado en vez de pedir uno nuevo.
     */
    private fun paseVigente(): String? {
        val l = _lugar.value ?: return null
        val pase = l.pase ?: return null
        return if (l.expira == null || l.expira.isAfter(Instant.now().plusSeconds(MARGEN_PASE_S))) pase else null
    }

    /** Formarse (o retomar el lugar guardado) y esperar el turno. */
    fun entrarFila() {
        val listo = _carga.value as? Carga.Listo ?: return
        sondeo?.cancel()
        _fila.value = PasoFila.Entrando
        sondeo = viewModelScope.launch {
            val ticket = _lugar.value?.ticket
            val estado = try {
                if (ticket != null) {
                    runCatching { api.estadoFila(listo.evento.id, ticket) }.getOrElse { e ->
                        // Ticket que la API ya no reconoce: formarse de nuevo.
                        if (e is ApiError && e.status in 400..404) api.unirseFila(listo.evento.id) else throw e
                    }
                } else {
                    api.unirseFila(listo.evento.id)
                }
            } catch (e: ApiError) {
                _fila.value = PasoFila.Error(e.message ?: "No pudimos formarte en la fila.")
                return@launch
            } catch (e: org.json.JSONException) {
                _fila.value = PasoFila.Error("La respuesta del servidor no se pudo leer.")
                return@launch
            }
            aplicarFila(estado)
            if (_fila.value is PasoFila.Esperando) sondear(listo.evento.id)
        }
    }

    private fun aplicarFila(e: EstadoFila) {
        when (e) {
            EstadoFila.Abierta -> {
                guardarLugar(null)
                _fila.value = PasoFila.Fuera
                _abrirHoja.value = true
            }
            is EstadoFila.Esperando -> {
                guardarLugar(LugarFila(e.ticket, null, null))
                _fila.value = PasoFila.Esperando(e)
            }
            is EstadoFila.Admitida -> {
                guardarLugar(LugarFila(e.ticket, e.pase, e.expira))
                if (filaDetras) AvisosApertura.avisarTurno(getApplication(), llaveFavorito(eventoHost, eventoSlug), titulo = "Es tu turno", texto = "Abre la app para elegir tus boletos.")
                _fila.value = PasoFila.Turno(e)
            }
            is EstadoFila.Vencida -> {
                guardarLugar(null)
                _fila.value = PasoFila.Vencida
            }
        }
    }

    /** La app está en segundo plano mientras se espera el turno. */
    private var filaDetras = false

    /** Sondeo cada 5 s ± 1 s mientras se espera; con 429, 15 s. Sin señal sigue intentando en silencio. */
    private suspend fun sondear(eventId: String) {
        while (true) {
            val actual = _fila.value as? PasoFila.Esperando ?: return
            delay(5_000L + Random.nextLong(-1_000L, 1_001L))
            val e = try {
                api.estadoFila(eventId, actual.e.ticket)
            } catch (c: CancellationException) {
                throw c
            } catch (err: ApiError) {
                if (err.status == 429) delay(15_000L)
                if (err.status in 400..404) {
                    guardarLugar(null)
                    _fila.value = PasoFila.Vencida
                    return
                }
                continue
            } catch (err: org.json.JSONException) {
                continue
            }
            aplicarFila(e)
        }
    }

    /** La app se fue atrás con un lugar en la fila: queda un aviso para antes de que toque. */
    fun filaSegundoPlano() {
        val e = (_fila.value as? PasoFila.Esperando)?.e ?: return
        if (BuildConfig.DEMO && Demo.pantalla != null) return
        filaDetras = true
        AvisosApertura.programarTurno(getApplication(), llaveFavorito(eventoHost, eventoSlug), e.etaSegundos)
    }

    /** Al volver a primer plano: en segundo plano no hay sondeo garantizado, se pregunta de inmediato. */
    fun filaPrimerPlano() {
        filaDetras = false
        AvisosApertura.cancelarTurno(getApplication())
        val actual = _fila.value as? PasoFila.Esperando ?: return
        if (BuildConfig.DEMO && Demo.pantalla != null) return
        val eventId = (_carga.value as? Carga.Listo)?.evento?.id ?: return
        sondeo?.cancel()
        sondeo = viewModelScope.launch {
            runCatching { api.estadoFila(eventId, actual.e.ticket) }.getOrNull()?.let { aplicarFila(it) }
            if (_fila.value is PasoFila.Esperando) sondear(eventId)
        }
    }

    /** «Continuar» en «Es tu turno»: vuelve a Comprar con la hoja de datos abierta. */
    fun usarTurno() {
        _fila.value = PasoFila.Fuera
        _abrirHoja.value = true
    }

    /** La cuenta regresiva del turno llegó a cero. */
    fun turnoVencido() {
        guardarLugar(null)
        _fila.value = PasoFila.Vencida
    }

    /** «Volver a formarme» tras un turno vencido. */
    fun volverAFormarse() {
        guardarLugar(null)
        entrarFila()
    }

    /** Cerrar la pantalla de la fila: el lugar se guarda y «Pagar» lo retoma. */
    fun salirFila() {
        sondeo?.cancel()
        _fila.value = PasoFila.Fuera
    }

    // --- Disponibilidad del mapa (§2.1), lista de espera (§2.5) y favoritos (§2.6) ----------------

    /**
     * Respaldo de la disponibilidad en vivo mientras se ve el mapa (sondeo de 10 s): vuelve a pedir el detalle del
     * evento y actualiza cupos y agotados de las zonas sin tocar el resto de la pantalla. Sin red se queda como está.
     */
    suspend fun refrescarDisponibilidad() {
        val listo = _carga.value as? Carga.Listo ?: return
        if (BuildConfig.DEMO && Demo.armado) return
        val nuevo = runCatching { apiDe(eventoHost).evento(listo.evento.slug) }.getOrNull() ?: return
        val ahora = _carga.value as? Carga.Listo ?: return
        if (ahora.evento.id == nuevo.id) _carga.value = ahora.copy(evento = nuevo)
    }

    /** «Avisarme si se liberan» en un evento agotado: `POST /waitlist/join` con una llave por evento. */
    fun unirseEspera(correo: String, cantidad: Int = 1) {
        val listo = _carga.value as? Carga.Listo ?: return
        if (_espera.value is EstadoEspera.Enviando) return
        _espera.value = EstadoEspera.Enviando
        val llave = llaveEspera ?: Api.nuevaLlave().also { llaveEspera = it }
        val a = api
        viewModelScope.launch {
            _espera.value = try {
                a.listaEspera(listo.evento.id, correo, cantidad, llave)
                EstadoEspera.Lista
            } catch (e: ApiError) {
                when (e.status) {
                    // Ya estaba en la lista con ese correo: para el comprador es lo mismo.
                    409 -> EstadoEspera.Lista
                    else -> EstadoEspera.Error(if (e.sinRed) e.message ?: "Revisa tu señal." else "No pudimos anotarte. Inténtalo en un momento.")
                }
            }
        }
    }

    fun reiniciarEspera() { _espera.value = EstadoEspera.Quieta }

    fun esFavorito(host: String, slug: String): Boolean = llaveFavorito(host, slug) in _favoritos.value

    /**
     * Guarda o quita el evento de «Guardados» (solo en este teléfono). Si aún no vende ([apertura] = `salesStartAt` o
     * `nextChangeAt` de un evento ANNOUNCED o PRESALE), programa el aviso local «{evento} ya está a la venta».
     */
    fun alternarFavorito(host: String, slug: String, titulo: String? = null, apertura: Instant? = null) {
        val llave = llaveFavorito(host, slug)
        val quitar = llave in _favoritos.value
        val nuevos = if (quitar) _favoritos.value - llave else _favoritos.value + llave
        _favoritos.value = nuevos
        prefs.edit().putStringSet("favoritos", nuevos).apply()
        registrarPush()
        if (quitar) {
            AvisosApertura.cancelarGuardado(getApplication(), llave)
        } else if (titulo != null && apertura != null) {
            AvisosApertura.programarGuardado(getApplication(), llave, titulo, apertura, completo = marketplace)
        }
        revisarAvisoEvento()
    }

    /** En la app ExperienceBT el aviso de apertura es de cada evento: guardarlo es pedirlo. */
    private fun revisarAvisoEvento() {
        if (marketplace && !(BuildConfig.DEMO && Demo.pantalla == "aviso-activo")) _avisoActivo.value = esFavorito(eventoHost, eventoSlug)
    }

    /** Se puede avisar de la apertura del evento abierto: aún no vende y se sabe cuándo abre. */
    val puedeAvisar: Boolean
        get() = if (marketplace) aperturaConocida()?.isAfter(Instant.now()) == true else activoEsPrincipal

    // --- Avisos push (ola 3) -------------------------------------------------------------------

    private var trabajoPush: Job? = null

    /**
     * Registra el teléfono para «ya está a la venta» (guardados) y «Hoy es tu evento» (compras) del cliente de esta
     * build. Solo si la build trae Firebase; no se repite si la lista no cambió.
     */
    fun registrarPush() {
        if (BuildConfig.DEMO || !AvisosPush.configurado) return
        trabajoPush?.cancel()
        trabajoPush = viewModelScope.launch {
            delay(1_500)
            val ctx = getApplication<Application>()
            val host = hostCliente.lowercase()
            val slugs = _favoritos.value.mapNotNull { llave ->
                val (h, slug) = llave.split('|', limit = 2).takeIf { it.size == 2 } ?: return@mapNotNull null
                slug.takeIf { h.equals(host, true) }
            }.sorted()
            // La app ExperienceBT sigue eventos y compras de todos los clientes.
            val guardados = _favoritos.value.mapNotNull { l -> l.split('|', limit = 2).takeIf { it.size == 2 } }
                .map { (h, slug) -> h.removeSuffix(".experiencebt.com.mx") to slug }.sortedBy { it.toString() }
            val ordenes = cartera.ordenes.value.filter { (marketplace || it.host.equals(host, true)) && it.token.isNotBlank() }
                .sortedByDescending { it.guardadaEn }.map { it.publicId to it.token }
            val token = runCatching { AvisosPush.token(ctx) }.getOrNull() ?: return@launch
            val firma = (listOf(token) + slugs + (if (marketplace) guardados.map { it.toString() } else emptyList()) + ordenes.map { it.first }).joinToString(",").hashCode().toString()
            val ahora = System.currentTimeMillis()
            if (AvisosPush.yaRegistrado(ctx, firma, ahora)) return@launch
            try {
                if (marketplace) apiDe(host).registrarDispositivoApp(token, guardados, ordenes) else apiDe(host).registrarDispositivo(token, slugs, ordenes)
                AvisosPush.marcarRegistrado(ctx, firma, ahora)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // Sin red o API sin `/devices`: se intenta en la siguiente apertura.
            }
        }
    }

    // --- «Pregúntale a {evento}» (ola 3) -------------------------------------------------------

    private val _charla = MutableStateFlow<List<AsistenteIa.Turno>>(emptyList())
    val charla: StateFlow<List<AsistenteIa.Turno>> = _charla
    private val _pensando = MutableStateFlow(false)
    val pensando: StateFlow<Boolean> = _pensando

    /** Id de instalación para el tope diario por teléfono de la API; no identifica a la persona. */
    private val idInstalacion: String by lazy {
        prefs.getString("instalacion", null) ?: Api.nuevaLlave().also { prefs.edit().putString("instalacion", it).apply() }
    }

    /** FAQ de la ficha del cliente: la respuesta sin red ni IA. */
    val faqAsistente: List<Pair<String, String>> get() = _configEvento.value.takeIf { activoEsPrincipal }?.pagina?.info?.faq.orEmpty()

    fun preguntar(texto: String) {
        val pregunta = texto.trim().take(AsistenteIa.MAX_PREGUNTA)
        if (pregunta.length < 2 || _pensando.value) return
        val previos = _charla.value
        _charla.value = previos + AsistenteIa.Turno(true, pregunta)
        _pensando.value = true
        viewModelScope.launch {
            val host = eventoHost
            val ordenes = cartera.ordenes.value.filter { it.host.equals(host, true) && it.token.isNotBlank() }
                .sortedByDescending { it.guardadaEn }.map { it.publicId to it.token }
            val turno = try {
                if (BuildConfig.DEMO && Demo.sinRed) throw ApiError(0, "")
                val r = apiDe(host).preguntar(AsistenteIa.cuerpo(pregunta, eventoSlug, previos, ordenes), idInstalacion)
                if (r.texto.isBlank()) AsistenteIa.respuestaLocal(pregunta, faqAsistente)
                else AsistenteIa.Turno(false, r.texto, r.botones)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // Tope del mes, IA apagada, sin red o API vieja (404): la FAQ del teléfono y soporte.
                AsistenteIa.respuestaLocal(pregunta, faqAsistente)
            }
            _charla.value = _charla.value + turno
            _pensando.value = false
        }
    }

    fun reiniciarCharla() {
        if (!_pensando.value) _charla.value = emptyList()
    }

    // --- Recuperar mis boletos (ronda 8 §4.6) ---------------------------------------------------

    /** `/orders/recover` es por host: con varios clientes en la cartera se pregunta «¿De qué evento?». */
    var hostRecuperar: String? by mutableStateOf(null)

    /** Clientes (host → nombre) de los que hay compras en este teléfono, más el de esta build. */
    fun clientesConCompras(): List<Pair<String, String>> {
        if (marketplace) return emptyList()
        val hosts = (listOf(hostCliente) + cartera.ordenes.value.map { it.host }).distinct()
        return hosts.map { h ->
            h to (if (h == hostCliente) _config.value.nombre else cartera.ordenes.value.firstOrNull { it.host == h }?.titulo ?: h)
        }
    }

    fun recuperar(correo: String) {
        if (_recuperacion.value is Recuperacion.Enviando) return
        _recuperacion.value = Recuperacion.Enviando
        viewModelScope.launch {
            _recuperacion.value = try {
                apiDe(hostRecuperar ?: hostCliente).recuperar(correo, general = marketplace)
                Recuperacion.Enviada
            } catch (e: ApiError) {
                when (e.status) {
                    404 -> Recuperacion.NoDisponible
                    429 -> Recuperacion.Limite
                    else -> Recuperacion.Error(e.message ?: "No pudimos enviar los enlaces.")
                }
            }
        }
    }

    fun reiniciarRecuperacion() { _recuperacion.value = Recuperacion.Quieta }

    // --- Cuenta entre teléfonos (ola 3 §3.1) -----------------------------------------------------
    // Las cuentas son de toda la plataforma; se habla con el host de esta build.

    private val apiCuenta: Api get() = apiDe(hostCliente)

    fun reiniciarCuenta() { _estadoCuenta.value = EstadoCuenta.Quieta }

    fun entrar(correo: String, contrasena: String, codigo: String? = null) = abrirSesion {
        apiCuenta.entrar(correo, contrasena, codigo)
    }

    fun registrarCuenta(nombre: String, apellido: String, correo: String, contrasena: String) = abrirSesion {
        apiCuenta.registrar(nombre, apellido, correo, contrasena)
    }

    private val _accesos = MutableStateFlow<Set<String>>(emptySet())

    /** Accesos externos que el servidor puede atender; los demás no se dibujan. */
    val accesos: StateFlow<Set<String>> = _accesos

    fun cargarAccesos() {
        if (BuildConfig.DEMO) { _accesos.value = setOf("google"); return }
        viewModelScope.launch { runCatching { apiCuenta.accesos() }.onSuccess { _accesos.value = it } }
    }

    /**
     * Página de Google para abrir en la pestaña del sistema. El verificador se guarda en el teléfono porque Android
     * puede cerrar la app mientras la persona elige su cuenta.
     */
    fun prepararAcceso(proveedor: String): String {
        val v = AccesoExterno.verificador()
        prefsAcceso.edit().putString("verificador", v).apply()
        _estadoCuenta.value = EstadoCuenta.Quieta
        return apiCuenta.urlAcceso(proveedor, BuildConfig.APPLICATION_ID, v)
    }

    private val prefsAcceso get() = getApplication<android.app.Application>().getSharedPreferences("acceso", android.content.Context.MODE_PRIVATE)

    /** Regreso de Google por el esquema de la app. Devuelve `true` si el enlace era de acceso. */
    fun terminarAcceso(enlace: String): Boolean {
        val r = AccesoExterno.leer(enlace, BuildConfig.APPLICATION_ID) ?: return false
        val v = prefsAcceso.getString("verificador", null)
        prefsAcceso.edit().remove("verificador").apply()
        when (r) {
            is AccesoExterno.Regreso.Boleto ->
                if (v == null) _estadoCuenta.value = EstadoCuenta.Error(AccesoExterno.mensaje("")!!)
                else abrirSesion(externo = true) { apiCuenta.canjearAcceso(r.ticket, v) }
            is AccesoExterno.Regreso.Fallo ->
                _estadoCuenta.value = AccesoExterno.mensaje(r.motivo)?.let { EstadoCuenta.Error(it) } ?: EstadoCuenta.Quieta
        }
        return true
    }

    private fun abrirSesion(externo: Boolean = false, pedir: suspend () -> org.json.JSONObject) {
        if (_estadoCuenta.value is EstadoCuenta.Enviando) return
        _estadoCuenta.value = EstadoCuenta.Enviando
        viewModelScope.launch {
            try {
                val r = pedir()
                val s = Sesion.deApi(r) ?: throw ApiError(-1, "La respuesta del servidor no se pudo leer.")
                acceso = r.optString("accessToken").takeIf { it.isNotBlank() }?.let { it to vence(r) }
                boveda.guardar(s)
                _comoPublico.value = false
                _cuenta.value = s
                _estadoCuenta.value = EstadoCuenta.Quieta
                sincronizarCuenta()
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiError) {
                _estadoCuenta.value = when {
                    e.codigo == "TWO_FACTOR_REQUIRED" -> EstadoCuenta.PideCodigo(null)
                    e.codigo == "TWO_FACTOR_INVALID" -> EstadoCuenta.PideCodigo(e.message ?: "Ese código no es válido.")
                    externo && e.status == 401 -> EstadoCuenta.Error(e.message ?: AccesoExterno.mensaje("")!!)
                    else -> EstadoCuenta.Error(mensajeCuenta(e))
                }
            } catch (e: org.json.JSONException) {
                _estadoCuenta.value = EstadoCuenta.Error("La respuesta del servidor no se pudo leer.")
            }
        }
    }

    fun olvideContrasena(correo: String) {
        if (_estadoCuenta.value is EstadoCuenta.Enviando) return
        _estadoCuenta.value = EstadoCuenta.Enviando
        viewModelScope.launch {
            _estadoCuenta.value = try {
                apiCuenta.olvideContrasena(correo)
                EstadoCuenta.CorreoEnviado
            } catch (e: ApiError) {
                EstadoCuenta.Error(if (e.status == 429) "Ya te lo enviamos. Espera unos minutos y revisa Spam." else mensajeCuenta(e))
            }
        }
    }

    /** Cierra la sesión en el servidor y en el teléfono. Los boletos guardados se quedan. */
    fun salirCuenta() {
        val s = _cuenta.value ?: return
        cerrarLocal()
        viewModelScope.launch { runCatching { apiCuenta.salirSesion(s.refresh) } }
    }

    /** Baja de la cuenta (pide la contraseña si la cuenta tiene una). Los boletos guardados en este teléfono siguen abriendo. */
    fun borrarCuenta(contrasena: String?, alTerminar: () -> Unit) {
        if (_estadoCuenta.value is EstadoCuenta.Enviando) return
        _estadoCuenta.value = EstadoCuenta.Enviando
        viewModelScope.launch {
            try {
                val a = accesoVigente() ?: throw ApiError(401, "")
                apiCuenta.borrarCuenta(a, contrasena)
                cerrarLocal()
                avisar("Cuenta eliminada. Tus boletos siguen en este equipo.")
                alTerminar()
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiError) {
                _estadoCuenta.value = EstadoCuenta.Error(
                    if (e.status == 401 || e.status == 403) "La contraseña no coincide." else mensajeCuenta(e),
                )
            }
        }
    }

    private fun cerrarLocal() {
        if (_cuenta.value?.puesto?.trabaja == true) EquipoSesion.olvidar(getApplication<Application>())
        _comoPublico.value = false
        boveda.borrar()
        acceso = null
        _cuenta.value = null
        _asignado.value = null
        _buzon.value = BuzonTransferencias()
        _estadoCuenta.value = EstadoCuenta.Quieta
    }

    /**
     * Liga a la cuenta lo que tiene el teléfono y baja lo que la cuenta tiene en otros teléfonos. Las compras nuevas
     * se agregan a la cartera y bajan sus pases como si se abriera el enlace del correo.
     */
    fun sincronizarCuenta() {
        if (_cuenta.value == null || _sincronizando.value || (BuildConfig.DEMO && Demo.sesion != null)) return
        _sincronizando.value = true
        viewModelScope.launch {
            try {
                val a = accesoVigente() ?: return@launch
                ligarCon(a)
                runCatching { apiCuenta.miCuenta(a) }.getOrNull()?.let { u ->
                    val s = _cuenta.value ?: return@let
                    val v = u.optBoolean("emailVerified", s.verificada)
                    val nueva = s.copy(verificada = v, conClave = u.optBoolean("hasPassword", s.conClave), rol = u.optString("role").ifBlank { s.rol })
                    if (nueva != s) { boveda.guardar(nueva); _cuenta.value = nueva }
                }
                if (_cuenta.value?.puesto?.trabaja == true) {
                    runCatching { apiCuenta.trabajo(a) }.getOrNull()?.let { o -> boveda.trabajo = o; _asignado.value = Trabajo.leer(o, hostCliente) }
                } else if (_asignado.value != null) {
                    boveda.trabajo = null
                    _asignado.value = null
                }
                val ahora = System.currentTimeMillis()
                val nuevas = ComprasCuenta.leer(apiCuenta.comprasDeCuenta(a), ahora) { Catalogo.permitido(it) }
                nuevas.forEach { o ->
                    val ya = cartera.buscar(o.publicId)
                    if (ya == null) {
                        cartera.guardar(o)
                        boveda.ligadas = boveda.ligadas + o.publicId
                        refrescarDetalle(o.publicId, forzar = true)
                        descargarCodigos(o.publicId, forzar = true)
                    } else if (ya.enlaceVencido || ya.token.isBlank()) {
                        cartera.actualizar(o.publicId) { it.copy(token = o.token, enlaceVencido = false) }
                    }
                }
                sincronizarRecibidos(a)
                ultimaSincronia = ahora
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // Sin red: se intenta al volver a primer plano.
            } finally {
                _sincronizando.value = false
            }
        }
    }

    // --- Transferir boletos ---------------------------------------------------------------------

    private val _buzon = MutableStateFlow(if (BuildConfig.DEMO && Demo.sesion != null) Demo.buzon else BuzonTransferencias())
    val buzon: StateFlow<BuzonTransferencias> = _buzon

    /**
     * Los boletos que otras personas pasaron a esta cuenta, con su QR para abrir sin señal. Los que esta cuenta ya no
     * tiene (los volvió a transferir o se reembolsaron) salen de la cartera; los de otra cuenta no se tocan.
     */
    private suspend fun sincronizarRecibidos(a: String) {
        val r = try {
            apiCuenta.pasesRecibidos(a)
        } catch (_: ApiError) {
            return
        }
        val vigentes = Transferencias.recibidos(r, System.currentTimeMillis()) { Catalogo.permitido(it) }
        vigentes.forEach { n ->
            if (cartera.buscar(n.publicId) == null) cartera.guardar(n) else cartera.actualizar(n.publicId) {
                it.copy(pases = n.pases, titulo = n.titulo, inicia = n.inicia ?: it.inicia, termina = n.termina ?: it.termina, eventoEstado = n.eventoEstado ?: it.eventoEstado)
            }
        }
        val ids = vigentes.map { it.publicId }.toSet()
        val deEstaCuenta = boveda.ligadas
        cartera.ordenes.value.filter { it.recibida && it.publicId in deEstaCuenta && it.publicId !in ids }.forEach { cartera.quitar(it.publicId) }
        boveda.ligadas = deEstaCuenta + ids
    }

    fun cargarBuzon() {
        if (BuildConfig.DEMO && Demo.sesion != null) return
        if (_cuenta.value == null) { _buzon.value = BuzonTransferencias(); return }
        viewModelScope.launch {
            runCatching { accesoVigente()?.let { apiCuenta.transferencias(it) } }.getOrNull()?.let { _buzon.value = Transferencias.leer(it) }
        }
    }

    /** Envía el boleto; null si salió bien o lo que hay que decirle a la persona. */
    suspend fun transferir(ticketId: String, correo: String, mensaje: String): String? = operarTransferencia(
        mapOf(
            400 to "Este boleto no se puede transferir: el evento no lo permite o ya se usó.",
            403 to "Este boleto no está a nombre de tu cuenta. Confirma tu correo en «Tu cuenta» e inténtalo de nuevo.",
            409 to "Este boleto ya tiene un envío pendiente. Cancélalo para mandarlo a otra persona.",
        ),
    ) { a ->
        // La compra de este teléfono pasa primero a la cuenta: solo su dueño puede transferirla.
        ligarCon(a)
        apiCuenta.transferir(a, ticketId, correo.trim().lowercase(), mensaje.trim().take(280))
    }

    suspend fun aceptarTransferencia(codigo: String): String? = operarTransferencia(
        mapOf(
            400 to "Ese envío venció. Pide que te lo manden otra vez.",
            403 to "Ese boleto se envió a otro correo. Entra con la cuenta de ese correo.",
            404 to "No encontramos ese código. Revísalo e inténtalo de nuevo.",
            409 to "Ese boleto ya se aceptó o el envío se canceló.",
        ),
    ) { a ->
        apiCuenta.aceptarTransferencia(a, codigo)
        sincronizarRecibidos(a)
    }

    suspend fun cancelarTransferencia(id: String): String? = operarTransferencia(
        mapOf(409 to "Ya lo aceptaron: el boleto es de la otra persona."),
    ) { a -> apiCuenta.cancelarTransferencia(a, id) }

    private suspend fun operarTransferencia(mensajes: Map<Int, String>, accion: suspend (String) -> Unit): String? {
        val error = try {
            val a = accesoVigente() ?: return if (_cuenta.value == null) "Entra otra vez a tu cuenta." else "Revisa tu señal e inténtalo de nuevo."
            accion(a)
            null
        } catch (e: ApiError) {
            mensajes[e.status] ?: if (e.sinRed) "Revisa tu señal e inténtalo de nuevo." else "No pudimos completar la operación. Inténtalo en un momento."
        } catch (_: org.json.JSONException) {
            "La respuesta del servidor no se pudo leer."
        }
        cargarBuzon()
        return error
    }

    /** Compras nuevas del teléfono (recién pagadas o pegadas) se ligan solas si hay sesión. */
    private fun ligarPendientes() {
        if (_cuenta.value == null) return
        viewModelScope.launch {
            runCatching { accesoVigente()?.let { ligarCon(it) } }
        }
    }

    private suspend fun ligarCon(a: String) {
        val ya = boveda.ligadas
        val pendientes = cartera.ordenes.value.filter { it.token.isNotBlank() && it.publicId !in ya }
        if (pendientes.isEmpty()) return
        apiCuenta.ligarCompras(a, pendientes.map { it.publicId to it.token })
        boveda.ligadas = ya + pendientes.map { it.publicId }
    }

    /** El permiso que usan los módulos de trabajo. El refresh se queda aquí: dos dueños lo quemarían. */
    suspend fun accesoEquipo(): EquipoAcceso? {
        val token = accesoVigente() ?: return null
        return EquipoAcceso(token, acceso?.second ?: (System.currentTimeMillis() + 600_000L))
    }

    /** Access vigente; si venció se renueva con el refresh (que rota). Refresh inválido: se cierra la sesión. */
    private suspend fun accesoVigente(): String? = candadoSesion.withLock {
        val ahora = System.currentTimeMillis()
        acceso?.takeIf { it.second - 60_000L > ahora }?.let { return@withLock it.first }
        val s = _cuenta.value ?: return@withLock null
        try {
            val r = apiCuenta.renovarSesion(s.refresh)
            val nueva = Sesion.deApi(r, s) ?: return@withLock null
            boveda.guardar(nueva)
            _cuenta.value = nueva
            val a = r.optString("accessToken").takeIf { it.isNotBlank() } ?: return@withLock null
            acceso = a to vence(r)
            a
        } catch (e: ApiError) {
            if (e.status == 401 || e.status == 403) {
                cerrarLocal()
                avisar("Tu sesión venció. Entra otra vez para ver tus compras en otros teléfonos.")
            }
            null
        }
    }

    private fun vence(r: org.json.JSONObject): Long =
        System.currentTimeMillis() + r.optLong("expiresIn", 900L).coerceIn(60L, 3_600L) * 1000L

    private fun mensajeCuenta(e: ApiError): String = when {
        e.sinRed -> e.message ?: "Revisa tu señal e inténtalo de nuevo."
        e.codigo == "TWO_FACTOR_BROKEN" -> e.message ?: "No se pudo iniciar sesión."
        e.status == 401 -> "Correo o contraseña incorrectos."
        e.status == 403 -> "Demasiados intentos. Espera unos minutos o elige una contraseña nueva."
        e.status == 409 -> "Ya hay una cuenta con ese correo. Entra con tu contraseña."
        e.status == 429 -> "Demasiados intentos. Espera un minuto."
        e.status == 400 -> "Revisa tu correo y que la contraseña tenga al menos 8 caracteres."
        else -> e.message ?: "No pudimos completar la operación."
    }


    // --- Avisarme cuando abra (ronda 8 §4.7) ----------------------------------------------------

    private fun aperturaConocida(): Instant? = (_carga.value as? Carga.Listo)?.evento?.let { it.ventaInicia ?: it.venta.siguienteCambio }

    private fun aperturaActual(): Instant = aperturaConocida() ?: AperturaPorOmision

    /** Activa los avisos locales (el permiso ya se pidió en la pantalla). */
    fun activarAviso() {
        if (marketplace) {
            if (!esFavorito(eventoHost, eventoSlug)) alternarFavorito(eventoHost, eventoSlug, catalogo.titulo, aperturaActual())
            return
        }
        AvisosApertura.activar(getApplication(), aperturaActual(), catalogo.titulo)
        _avisoActivo.value = true
    }

    fun desactivarAviso() {
        if (marketplace) {
            if (esFavorito(eventoHost, eventoSlug)) alternarFavorito(eventoHost, eventoSlug)
            return
        }
        AvisosApertura.desactivar(getApplication())
        _avisoActivo.value = false
    }

    private val _avisosEventos = MutableStateFlow(AvisosApertura.eventosActivos(app) || (BuildConfig.DEMO && Demo.sesion != null))

    /** Interruptor «Avisos» de Tu cuenta: un día antes y dos horas antes de cada evento con boleto. */
    val avisosEventos: StateFlow<Boolean> = _avisosEventos

    fun cambiarAvisosEventos(si: Boolean) {
        AvisosApertura.activarEventos(getApplication(), si, cartera.ordenes.value)
        _avisosEventos.value = si && AvisosApertura.eventosActivos(getApplication())
    }

    /** Hora de apertura para el botón «Te avisaremos · 15 ene, 10:00». */
    fun aperturaAviso(): Instant = AvisosApertura.apertura(getApplication())?.takeIf { !marketplace } ?: aperturaActual()

    private fun sincronizarAviso(listo: Carga.Listo) {
        if (BuildConfig.DEMO && Demo.pantalla == "aviso-activo") return
        val e = listo.evento
        _avisoActivo.value = AvisosApertura.sincronizar(getApplication(), e.ventaInicia ?: e.venta.siguienteCambio, e.venta.puedeComprar)
    }

    // --- Capturas (DEMO) -------------------------------------------------------------------------

    internal fun demoFila(f: PasoFila) { _fila.value = f }
    internal fun demoCarrito(carrito: Map<String, Int>) = cotizarCarrito(carrito)

    internal fun demoPrecios() {
        val e = (_carga.value as? Carga.Listo)?.evento ?: return
        _conCargos.value = e.ofertas.filter { it.disponible }.associate { it.id to Demo.cobro(e.ofertas, mapOf(it.id to 1)).total }
    }
    internal fun demoMapa() {
        _mapa.value = JSONObject(getApplication<Application>().assets.open("muestra.json").bufferedReader().use { it.readText() })
    }
    internal fun demoConfig(c: ConfigCliente) = aplicarConfig(c)
    internal fun demoCartelera(e: EstadoCartelera) { _cartelera.value = e }
    internal fun demoEvento(host: String, slug: String, c: Carga.Listo, campos: CamposCompra) {
        eventoHost = host
        eventoSlug = slug
        _campos.value = campos
        _carga.value = c
        demoPrecios()
        if (marketplace) aplicarEvento(clienteDe(host))
    }
    internal fun demoEventoPlataforma(host: String, slug: String) =
        demoEvento(host, slug, Carga.Listo(DemoPlataforma.evento(host, slug), DemoClientes.pago), CamposCompra())
    internal fun demoPlataforma(eventos: List<EventoResumen>) {
        aplicarConfig(_config.value.copy(eventos = eventos))
        _cartelera.value = EstadoCartelera(eventos = eventos, facetas = Cartelera.facetasDe(eventos), actualizadaEn = System.currentTimeMillis())
    }
    internal fun demoAviso(activo: Boolean) {
        if (marketplace) {
            _avisoActivo.value = activo
            return
        }
        if (activo) {
            AvisosApertura.activar(getApplication(), AperturaPorOmision, catalogo.titulo)
        } else {
            AvisosApertura.desactivar(getApplication())
        }
        _avisoActivo.value = activo
    }

    companion object {
        private const val UNA_HORA = 60 * 60_000L
        private const val UN_DIA = 24 * UNA_HORA
        /** Un pase de la fila que vence en menos de esto ya no se manda. */
        private const val MARGEN_PASE_S = 5L
        /** Un apartado al que le queda menos de esto no se reusa: se pide uno nuevo. */
        private const val MARGEN_APARTADO_S = 30L
        private const val LIMITE_CARTELERA = 40
        /** Ofertas que se cotizan al abrir un evento; con más, las demás dicen «más cargos». */
        private const val MAX_COTIZADAS = 16

        /** Apertura de la venta si la API aún no la manda: 15 ene 2027, 10:00 en Puebla. */
        val AperturaPorOmision: Instant = Instant.parse("2027-01-15T16:00:00Z")

        /** Llave local de un favorito: `host|slug` (el mismo slug puede existir en dos clientes). */
        fun llaveFavorito(host: String, slug: String): String = host.lowercase() + "|" + slug
    }
}

/**
 * Capturas del capataz (solo DEMO): `--ez vacio true` arranca sin el boleto de muestra y `-e pantalla <nombre>` abre
 * una pantalla nueva de la ronda 8 con datos de muestra: fila-espera, fila-turno, detalle-compra, recuperar,
 * aviso-activo, orden-fallida, orden-reembolsada, comprar-desglose.
 */
object Demo {
    @Volatile var vacio = false

    /** Cuenta de muestra, sin red, para las capturas `cuenta-sesion` y `transferir-sesion`. */
    val sesion: Sesion?
        get() = puesto?.let { DemoPlataforma.sesion(it) }
            ?: Sesion("prueba@ejemplo.com", "Persona de Prueba", "demo", verificada = true).takeIf { pantalla?.endsWith("-sesion") == true }

    /** `-e pantalla cuenta-taquilla` y las demás: la cuenta de muestra de ese puesto. */
    private val puesto: mx.experiencebt.boletos.data.Puesto?
        get() = mx.experiencebt.boletos.data.Puesto.entries.firstOrNull {
            val suyo = it.name.lowercase()
            pantalla == "cuenta-$suyo" || pantalla == "trabajo-$suyo" || pantalla == "inicio-$suyo"
        }

    /** `trabajo-taquilla` abre los módulos del puesto contra la API de prueba; las demás pantallas, la app del comprador. */
    val comoPublico: Boolean get() = pantalla?.startsWith("trabajo-") != true
    val acceso: Pair<String, Long>? get() = puesto?.takeIf { !comoPublico }?.let { "prueba-" + it.clave to System.currentTimeMillis() + 86_400_000L }
    val trabajo: Trabajo? get() = puesto?.takeIf { it.trabaja }?.let { DemoPlataforma.trabajo(it) }

    /** Los datos de muestra ya están puestos: no se pide nada a la red. */
    val armado: Boolean get() = cliente != null || Catalogo.marketplace
    val buzon get() = BuzonTransferencias(
        enviadas = listOf(Transferencia("d1", "demo-0002-feria", "ana@ejemplo.com", null, "PENDING", "Feria de Puebla 2027", null, null)),
        recibidas = listOf(Transferencia("d2", "demo-recibido", "prueba@ejemplo.com", "TRF-0000000000000000", "PENDING", "Gala de Primavera", "VIP · Fila A · Asiento 4", null)),
    )

    /** Texto ya escrito en la búsqueda de la cartelera (`-e busca foro`). */
    @Volatile var busca = ""

    /** Las capturas nunca van a la red por la config del cliente: se quedan con la copia empaquetada. */
    const val sinRed = true

    /**
     * Cliente de muestra pedido con `-e cliente <cartelera|marca>` (ronda 9 §7): «cartelera» es un cliente con varios
     * eventos y marca azul; «marca» uno de un evento con marca amarilla y ficha IA completa. Null = la Feria.
     */
    @Volatile var cliente: String? = null

    /** La cartelera de muestra ya está puesta: no se pide a la red. */
    val cartelera: Boolean get() = cliente != null

    /** Host del cliente de muestra (null = el de la build). */
    fun hostCliente(): String? = when (cliente) {
        "cartelera" -> DemoClientes.HOST_CARTELERA
        "marca" -> DemoClientes.HOST_MARCA
        else -> null
    }

    /** Pantalla pedida con `-e pantalla`; null en las capturas de siempre. */
    @Volatile var pantalla: String? = null

    const val ORDEN = "EBT-7Q2K9M"
    const val ORDEN_FALLIDA = "EBT-3F8D1A"
    const val ORDEN_REEMBOLSADA = "EBT-9R4T6W"
    const val ORDEN_EVENTO = "EBT-EV3NT0"

    /** Compra con recinto 3D: `comprar-mapa`, `comprar-zona` (una zona elegida) y `comprar-lugares` (butacas). */
    val conMapa: Boolean get() = pantalla in setOf("comprar-mapa", "comprar-zona", "comprar-lugares", "comprar-pagar")

    /** Total de muestra: 10 % de cargo por servicio y su IVA. */
    fun cobro(ofertas: List<Oferta>, carrito: Map<String, Int>): Desglose {
        val sub = ofertas.sumOf { it.precio * (carrito[it.id] ?: 0) }
        val cargos = Math.round(sub * 10) / 100.0
        val iva = Math.round(cargos * 16) / 100.0
        return Desglose(carrito.values.sum(), sub, cargos, iva, 0.0, sub + cargos + iva)
    }

    /** Butacas de muestra: una de cada cuatro ocupada. */
    fun butacas(mapa: JSONObject?, ofertas: List<Oferta>, ofertaId: String): List<Butaca> {
        val s = mapa?.optJSONArray("sections") ?: return emptyList()
        val oferta = ofertas.first { it.id == ofertaId }
        val seccion = (0 until s.length()).map { s.getJSONObject(it) }.first { it.optString("slug") == oferta.zona }
        val asientos = seccion.getJSONArray("seats")
        val boletos = (0 until asientos.length()).map { i ->
            val a = asientos.getJSONObject(i)
            BoletoLugar(ofertaId, a.getString("id"), a.optString("row"), null, (i * 7 + i / 5) % 4 != 0)
        }
        return LectorButacas.leer(mapa, ofertas, ofertaId, boletos)
    }

    /** La orden que abre la captura (`--ez boleto true` o una pantalla de orden). */
    val ordenPorAbrir: String?
        get() = when (pantalla) {
            "orden-fallida" -> ORDEN_FALLIDA
            "orden-reembolsada" -> ORDEN_REEMBOLSADA
            "orden-cancelada", "orden-movida" -> ORDEN_EVENTO
            else -> null
        }

    /**
     * Deja la cartera y el estado como los pide la captura. Los datos sobreviven entre capturas (solo se fuerza el
     * cierre), así que cada arranque quita lo que dejó la anterior: órdenes de muestra extra y el aviso activo.
     */
    internal fun preparar(m: AppModelo) {
        when (cliente) {
            "cartelera" -> {
                val c = DemoClientes.cartelera()
                m.demoConfig(c)
                m.demoCartelera(DemoClientes.estadoCartelera(c))
                m.demoEvento(
                    DemoClientes.HOST_CARTELERA, "demo-evento-0",
                    Carga.Listo(DemoClientes.evento(DemoClientes.HOST_CARTELERA, "demo-evento-0", "Gala de Primavera", conMapa), DemoClientes.pago),
                    DemoClientes.campos,
                )
                if (conMapa) m.demoMapa()
            }
            "marca" -> {
                val c = DemoClientes.marca()
                m.demoConfig(c)
                m.demoEvento(
                    DemoClientes.HOST_MARCA, "demo-circo",
                    Carga.Listo(DemoClientes.evento(DemoClientes.HOST_MARCA, "demo-circo", "Circo Demo"), DemoClientes.pago),
                    DemoClientes.campos,
                )
            }
        }
        if (m.marketplace) {
            m.demoPlataforma(DemoPlataforma.eventos())
            if (pantalla == "evento-feria" || pantalla == "tu-dia" || pantalla == "asistente" || pantalla == "aviso-activo") {
                m.demoEventoPlataforma(Catalogo.HOST_FERIA, Catalogo.SLUG_FERIA)
            } else if (pantalla != null) {
                m.demoEvento(
                    DemoPlataforma.HOST_ROCK, DemoPlataforma.SLUG_ROCK,
                    Carga.Listo(DemoPlataforma.evento(DemoPlataforma.HOST_ROCK, DemoPlataforma.SLUG_ROCK, conMapa), DemoClientes.pago),
                    if (pantalla == "datos-asistentes") DemoClientes.campos else CamposCompra(),
                )
                if (conMapa) m.demoMapa()
            }
        }
        // El boleto de muestra es de la Feria aunque la captura sea de otro cliente (Mis boletos junta clientes).
        val host = Catalogo.HOST_FERIA
        if (!vacio && m.cartera.buscar(ORDEN)?.pases == null) m.cartera.guardar(orden(host))
        if (!vacio && m.cartera.buscar(ORDEN)?.detalle == null) {
            m.cartera.actualizar(ORDEN) { it.copy(detalle = detalle(ORDEN, "COMPLETED", 2), detalleEn = System.currentTimeMillis()) }
        }
        m.cartera.quitar(ORDEN_FALLIDA)
        m.cartera.quitar(ORDEN_REEMBOLSADA)
        m.cartera.quitar(ORDEN_EVENTO)
        val ahora = System.currentTimeMillis()
        when (pantalla) {
            "orden-fallida" -> m.cartera.guardar(
                OrdenGuardada(
                    host, ORDEN_FALLIDA, "", "Feria de Puebla 2027", "FAILED", emptyList(), ahora - 3_600_000L,
                    creadaEn = ahora - 3_600_000L, detalle = detalle(ORDEN_FALLIDA, "FAILED", 3), detalleEn = ahora,
                ),
            )
            "orden-reembolsada" -> m.cartera.guardar(
                OrdenGuardada(
                    host, ORDEN_REEMBOLSADA, "", "Feria de Puebla 2027", "REFUNDED", emptyList(), ahora - 86_400_000L,
                    creadaEn = ahora - 86_400_000L, detalle = detalle(ORDEN_REEMBOLSADA, "REFUNDED", 1), detalleEn = ahora,
                ),
            )
            "orden-cancelada", "orden-movida" -> {
                val evento = if (pantalla == "orden-cancelada") "CANCELLED" else "RESCHEDULED"
                m.cartera.guardar(
                    orden(host).copy(publicId = ORDEN_EVENTO, vista = true)
                        .conDetalle(detalle(ORDEN_EVENTO, "COMPLETED", 2).copy(eventoEstado = evento), ahora),
                )
            }
            "fila-espera" -> m.demoFila(
                PasoFila.Esperando(EstadoFila.Esperando("demo-fila", turno = 1_520, delante = 1_284, etaSegundos = 245, porMinuto = 300)),
            )
            "fila-turno" -> m.demoFila(
                PasoFila.Turno(EstadoFila.Admitida("demo-fila", 1_520, "demo-pase", Instant.now().plusSeconds(9 * 60 + 41))),
            )
            "comprar-varias", "datos-asistentes" -> if (armado) m.demoCarrito(mapOf("o-vip" to 2, "o-gen" to 1))
            "comprar-pagar" -> m.demoCarrito(mapOf("o-vip" to 2))
            // Sin nada elegido: se ve la propuesta de los mejores juntos.
            "comprar-zona", "comprar-lugares", "comprar-mapa" -> m.demoCarrito(emptyMap())
            "comprar-desglose" -> m.demoCarrito(mapOf("o-gen" to 2))
        }
        m.demoAviso(pantalla == "aviso-activo")
    }

    /**
     * Boleto de muestra con dos pases de QR dinámico. La llave es falsa (no entra en ninguna puerta): solo sirve
     * para que las capturas muestren el QR que cambia, el reloj y la barra.
     */
    fun orden(host: String): OrdenGuardada {
        val ahora = System.currentTimeMillis()
        val pases = PasesOrden(
            publicId = ORDEN,
            eventTitle = "Feria de Puebla 2027",
            startsAt = "2027-04-22T16:00:00.000Z",
            rotationSeconds = 15,
            algorithm = "qr-v2",
            pases = listOf(
                Pase("demo-0001-feria", "demo-evento-feria", "demo-llave-solo-capturas-1", "SOLD", "VIP", "C", "7"),
                Pase("demo-0002-feria", "demo-evento-feria", "demo-llave-solo-capturas-2", "SOLD", "VIP", "C", "8"),
            ),
            offsetMs = 0L,
            descargadoEn = ahora,
        )
        return OrdenGuardada(
            host = host, publicId = ORDEN, token = "", titulo = "Feria de Puebla 2027",
            estado = "COMPLETED", codigos = emptyList(), guardadaEn = ahora, pases = pases, vista = false,
            creadaEn = Instant.parse("2027-01-15T16:03:00Z").toEpochMilli(),
        )
    }

    /** Recibo de muestra (datos ficticios, solo capturas). */
    private fun detalle(publicId: String, estado: String, cantidad: Int): DetalleOrden {
        val sub = 50.0 * cantidad
        val cargos = 6.0 * cantidad
        val iva = 0.96 * cantidad
        return DetalleOrden(
            publicId = publicId, estado = estado,
            creadaEn = Instant.parse("2027-01-15T16:03:00Z"),
            completadaEn = if (estado == "COMPLETED") Instant.parse("2027-01-15T16:04:12Z") else null,
            nombre = "Persona de Prueba", correo = "prueba@ejemplo.com",
            subtotal = sub, cargos = cargos, descuento = 0.0, iva = iva, total = sub + cargos + iva, moneda = "MXN",
            metodo = "CARD", canal = "WEB",
            lineas = listOf(LineaOrden("Entrada General", "General", cantidad, 50.0, 6.0, sub)),
            eventoTitulo = "Feria de Puebla 2027", eventoInicia = Instant.parse("2027-04-22T16:00:00Z"), eventoTermina = Instant.parse("2027-05-10T08:00:00Z"),
            sede = "Centro Expositor de Puebla", ciudad = "Puebla", direccion = "Los Fuertes, Puebla, Pue.",
            pagoSinLugar = false, token = null,
        )
    }
}
