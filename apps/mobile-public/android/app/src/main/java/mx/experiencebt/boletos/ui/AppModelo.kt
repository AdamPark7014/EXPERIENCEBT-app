package mx.experiencebt.boletos.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.avisos.AvisosApertura
import mx.experiencebt.boletos.data.Api
import mx.experiencebt.boletos.data.ApiError
import mx.experiencebt.boletos.data.Cartera
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.data.ConfigPago
import mx.experiencebt.boletos.data.Desglose
import mx.experiencebt.boletos.data.DetalleOrden
import mx.experiencebt.boletos.data.EstadoFila
import mx.experiencebt.boletos.data.EstadoPago
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.EventoCatalogo
import mx.experiencebt.boletos.data.LineaOrden
import mx.experiencebt.boletos.data.LugarFila
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.Pase
import mx.experiencebt.boletos.data.PasesOrden
import mx.experiencebt.boletos.ui.theme.Apariencia
import org.json.JSONObject
import java.time.Instant
import kotlin.random.Random

sealed interface Carga {
    data object Cargando : Carga
    data class Listo(val evento: Evento, val pago: ConfigPago?) : Carga {
        val ventaAbierta: Boolean get() = (pago?.ventaEnLinea == true) && evento.venta.puedeComprar
    }
    data class Error(val mensaje: String, val sinRed: Boolean) : Carga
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
    ) : Compra
    data class Revisando(val publicId: String) : Compra
    data class Pendiente(val publicId: String) : Compra
    data class Lista(val publicId: String) : Compra
    data class Fallo(val mensaje: String) : Compra
}

/** Total que se enseña en Comprar para la cantidad actual (ronda 8 §4.1). */
data class Cotizacion(
    val cantidad: Int = 1,
    /** Desglose de la API para [cantidad]; null mientras carga o si no se pudo calcular. */
    val desglose: Desglose? = null,
    val cargando: Boolean = false,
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
    val catalogo: EventoCatalogo = Catalogo.feria
    private val api = Api(catalogo)
    val cartera = Cartera(app)
    private val prefs = app.getSharedPreferences("ajustes", 0)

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
    private val totales = mutableMapOf<Int, Desglose>()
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

    private val _recuperacion = MutableStateFlow<Recuperacion>(Recuperacion.Quieta)
    val recuperacion: StateFlow<Recuperacion> = _recuperacion

    private val _avisoActivo = MutableStateFlow(AvisosApertura.activo(app))
    val avisoActivo: StateFlow<Boolean> = _avisoActivo

    init {
        if (BuildConfig.DEMO) Demo.preparar(this) else cargarLugar()
        recargar()
    }

    fun recargar() {
        trabajo?.cancel()
        trabajo = viewModelScope.launch {
            if (_carga.value !is Carga.Listo) _carga.value = Carga.Cargando
            _carga.value = try {
                val evento = api.evento()
                val pago = runCatching { api.configPago() }.getOrNull()
                // Los precios pudieron cambiar: el total se vuelve a pedir.
                totales.clear()
                Carga.Listo(evento, pago).also { sincronizarAviso(it) }
            } catch (e: ApiError) {
                if (_carga.value is Carga.Listo) return@launch
                Carga.Error(e.message ?: "No pudimos cargar el evento.", e.sinRed)
            }
            refrescarBoletos()
        }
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
     * Pide el total de la API para [cantidad] con 300 ms de espera (cancela el anterior). Sin red se queda el último
     * total válido de esa cantidad; si nunca lo hubo, «Pagar» va sin monto.
     */
    fun cotizar(cantidad: Int) {
        val listo = _carga.value as? Carga.Listo ?: return
        val oferta = listo.evento.ofertas.firstOrNull { it.disponible } ?: return
        totales[cantidad]?.let {
            trabajoTotal?.cancel()
            _cotizacion.value = Cotizacion(cantidad, it, cargando = false)
            return
        }
        if (BuildConfig.DEMO && Demo.pantalla == "comprar-desglose") return
        _cotizacion.value = Cotizacion(cantidad, null, cargando = true)
        trabajoTotal?.cancel()
        trabajoTotal = viewModelScope.launch {
            delay(300)
            val d = try {
                api.cotizar(listo.evento.id, oferta.id, cantidad)
            } catch (e: ApiError) {
                null
            } catch (e: org.json.JSONException) {
                null
            }
            if (d != null) totales[cantidad] = d
            _cotizacion.value = Cotizacion(cantidad, d, cargando = false)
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

    /** Aparta, crea la orden y entrega la URL de cobro de la pasarela del evento (hoy CentumPay). */
    fun comprar(cantidad: Int, nombre: String, correo: String) {
        val listo = _carga.value as? Carga.Listo ?: return
        val oferta = listo.evento.ofertas.firstOrNull { it.disponible } ?: return
        if (_compra.value is Compra.Apartando) return
        _compra.value = Compra.Apartando
        val mostrado = _cotizacion.value.desglose?.takeIf { it.cantidad == cantidad }
        viewModelScope.launch {
            val sesion = Api.nuevaLlave()
            val pase = paseVigente()
            var apartados: List<String> = emptyList()
            try {
                apartados = api.apartar(listo.evento.id, oferta.id, cantidad, sesion, pase)
                val orden = api.crearOrden(listo.evento.id, oferta.id, apartados, nombre, correo, Api.nuevaLlave(), pase)
                val ahora = System.currentTimeMillis()
                cartera.guardar(
                    OrdenGuardada(
                        catalogo.host, orden.publicId, orden.token, listo.evento.titulo, EstadoPago.PENDIENTE.api,
                        emptyList(), ahora, vista = false, urlPago = orden.urlPago, creadaEn = ahora,
                    ),
                )
                _compra.value = when {
                    // El total de la orden manda: si no es el que se enseñó (o nunca se enseñó uno), se
                    // pregunta antes de cobrar.
                    orden.total > 0 && (mostrado == null || mostrado.difiereDe(orden.total)) ->
                        Compra.TotalCambio(
                            orden.publicId, orden.token, orden.urlPago, orden.total, apartados, sesion,
                            habiaTotal = mostrado != null,
                        )
                    orden.urlPago != null -> Compra.EnPago(orden.publicId, orden.token, orden.urlPago)
                    else -> Compra.Revisando(orden.publicId).also { revisar(orden.publicId) }
                }
            } catch (e: ApiError) {
                if (apartados.isNotEmpty()) api.liberar(apartados, sesion)
                when {
                    // La fila se encendió después de cargar el evento: se forma sin enseñar error.
                    e.codigo == EstadoFila.REQUERIDA -> {
                        _compra.value = Compra.Quieta
                        entrarFila()
                    }
                    e.codigo in EstadoFila.PASE_GASTADO -> {
                        _compra.value = Compra.Quieta
                        guardarLugar(null)
                        _fila.value = PasoFila.Vencida
                    }
                    else -> _compra.value = Compra.Fallo(e.message ?: "No pudimos apartar tus accesos.")
                }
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
        cartera.quitar(c.publicId)
        viewModelScope.launch { api.liberar(c.apartados, c.sesion) }
    }

    /** Al volver del cobro: consulta el estado unas veces antes de darlo por pendiente. */
    fun revisar(publicId: String) {
        _compra.value = Compra.Revisando(publicId)
        viewModelScope.launch {
            repeat(6) { intento ->
                val estado = runCatching { api.estadoOrden(publicId) }.getOrNull()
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
            cartera.guardar(OrdenGuardada(host, id, token, catalogo.nombre + " " + catalogo.edicion, EstadoPago.PENDIENTE.api, emptyList(), System.currentTimeMillis(), vista = false))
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
                api.estadoOrden(publicId).also { _falloPases.value = _falloPases.value - publicId }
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
            val pases = api.pases(publicId, guardada.token)
            // Reemplazar la copia entera concilia: un pase reembolsado o transferido ya no viene y deja de salir.
            cartera.actualizar(publicId) {
                it.copy(
                    estado = if (it.pagada) it.estado else EstadoPago.PAGADA.api,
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
            val d = api.detalle(publicId, o.token)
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

    private fun cargarLugar() {
        // El id del evento aún no se conoce: se guarda uno solo (la app vende un evento a la vez).
        val raw = prefs.getString("fila", null) ?: return
        _lugar.value = runCatching { LugarFila.deJson(JSONObject(raw)) }.getOrNull()
    }

    private fun guardarLugar(l: LugarFila?) {
        _lugar.value = l
        if (BuildConfig.DEMO && Demo.pantalla != null) return
        prefs.edit().apply { if (l == null) remove("fila") else putString("fila", l.aJson().toString()) }.apply()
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
                _fila.value = PasoFila.Turno(e)
            }
            is EstadoFila.Vencida -> {
                guardarLugar(null)
                _fila.value = PasoFila.Vencida
            }
        }
    }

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

    /** Al volver a primer plano: en segundo plano no hay sondeo garantizado, se pregunta de inmediato. */
    fun filaPrimerPlano() {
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

    // --- Recuperar mis boletos (ronda 8 §4.6) ---------------------------------------------------

    fun recuperar(correo: String) {
        if (_recuperacion.value is Recuperacion.Enviando) return
        _recuperacion.value = Recuperacion.Enviando
        viewModelScope.launch {
            _recuperacion.value = try {
                api.recuperar(correo)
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

    // --- Avisarme cuando abra (ronda 8 §4.7) ----------------------------------------------------

    private fun aperturaActual(): Instant =
        (_carga.value as? Carga.Listo)?.evento?.let { it.ventaInicia ?: it.venta.siguienteCambio } ?: AperturaPorOmision

    /** Activa los avisos locales (el permiso ya se pidió en la pantalla). */
    fun activarAviso() {
        AvisosApertura.activar(getApplication(), aperturaActual(), "${catalogo.nombre} ${catalogo.edicion}")
        _avisoActivo.value = true
    }

    fun desactivarAviso() {
        AvisosApertura.desactivar(getApplication())
        _avisoActivo.value = false
    }

    /** Hora de apertura para el botón «Te avisaremos · 15 ene, 10:00». */
    fun aperturaAviso(): Instant = AvisosApertura.apertura(getApplication()) ?: aperturaActual()

    private fun sincronizarAviso(listo: Carga.Listo) {
        if (BuildConfig.DEMO && Demo.pantalla == "aviso-activo") return
        val e = listo.evento
        _avisoActivo.value = AvisosApertura.sincronizar(getApplication(), e.ventaInicia ?: e.venta.siguienteCambio, e.venta.puedeComprar)
    }

    // --- Capturas (DEMO) -------------------------------------------------------------------------

    internal fun demoFila(f: PasoFila) { _fila.value = f }
    internal fun demoCotizacion(c: Cotizacion) { _cotizacion.value = c; totales[c.cantidad] = c.desglose ?: return }
    internal fun demoAviso(activo: Boolean) {
        if (activo) {
            AvisosApertura.activar(getApplication(), AperturaPorOmision, "${catalogo.nombre} ${catalogo.edicion}")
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

        /** Apertura de la venta si la API aún no la manda: 15 ene 2027, 10:00 en Puebla. */
        val AperturaPorOmision: Instant = Instant.parse("2027-01-15T16:00:00Z")
    }
}

/**
 * Capturas del capataz (solo DEMO): `--ez vacio true` arranca sin el boleto de muestra y `-e pantalla <nombre>` abre
 * una pantalla nueva de la ronda 8 con datos de muestra: fila-espera, fila-turno, detalle-compra, recuperar,
 * aviso-activo, orden-fallida, orden-reembolsada, comprar-desglose.
 */
object Demo {
    @Volatile var vacio = false

    /** Pantalla pedida con `-e pantalla`; null en las capturas de siempre. */
    @Volatile var pantalla: String? = null

    const val ORDEN = "EBT-7Q2K9M"
    const val ORDEN_FALLIDA = "EBT-3F8D1A"
    const val ORDEN_REEMBOLSADA = "EBT-9R4T6W"

    /** La orden que abre la captura (`--ez boleto true` o una pantalla de orden). */
    val ordenPorAbrir: String?
        get() = when (pantalla) {
            "orden-fallida" -> ORDEN_FALLIDA
            "orden-reembolsada" -> ORDEN_REEMBOLSADA
            else -> null
        }

    /**
     * Deja la cartera y el estado como los pide la captura. Los datos sobreviven entre capturas (solo se fuerza el
     * cierre), así que cada arranque quita lo que dejó la anterior: órdenes de muestra extra y el aviso activo.
     */
    internal fun preparar(m: AppModelo) {
        val host = m.catalogo.host
        if (!vacio && m.cartera.buscar(ORDEN)?.pases == null) m.cartera.guardar(orden(host))
        if (!vacio && m.cartera.buscar(ORDEN)?.detalle == null) {
            m.cartera.actualizar(ORDEN) { it.copy(detalle = detalle(ORDEN, "COMPLETED", 2), detalleEn = System.currentTimeMillis()) }
        }
        m.cartera.quitar(ORDEN_FALLIDA)
        m.cartera.quitar(ORDEN_REEMBOLSADA)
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
            "fila-espera" -> m.demoFila(
                PasoFila.Esperando(EstadoFila.Esperando("demo-fila", turno = 1_520, delante = 1_284, etaSegundos = 245, porMinuto = 300)),
            )
            "fila-turno" -> m.demoFila(
                PasoFila.Turno(EstadoFila.Admitida("demo-fila", 1_520, "demo-pase", Instant.now().plusSeconds(9 * 60 + 41))),
            )
            "comprar-desglose" -> m.demoCotizacion(
                Cotizacion(2, Desglose(cantidad = 2, subtotal = 100.0, cargos = 12.0, iva = 1.92, descuento = 0.0, total = 113.92)),
            )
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
                Pase("demo-0001-feria", "demo-evento-feria", "demo-llave-solo-capturas-1", "SOLD"),
                Pase("demo-0002-feria", "demo-evento-feria", "demo-llave-solo-capturas-2", "SOLD"),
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
            eventoTitulo = "Feria de Puebla 2027", eventoInicia = Instant.parse("2027-04-22T16:00:00Z"),
            sede = "Centro Expositor de Puebla", ciudad = "Puebla", direccion = "Los Fuertes, Puebla, Pue.",
            pagoSinLugar = false, token = null,
        )
    }
}
