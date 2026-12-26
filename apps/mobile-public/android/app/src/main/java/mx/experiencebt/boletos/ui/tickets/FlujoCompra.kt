package mx.experiencebt.boletos.ui.tickets

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.Butaca
import mx.experiencebt.boletos.data.Desglose
import mx.experiencebt.boletos.data.LectorButacas
import mx.experiencebt.boletos.data.LectorMapa
import mx.experiencebt.boletos.data.MapaZonas
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.data.ZonaVenta
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.Compra
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.ui.EstadoApartado
import mx.experiencebt.boletos.ui.PasoFila
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
import org.json.JSONObject

/**
 * La compra de un evento: qué se lleva, cuánto cuesta y en qué paso va. Vive en la pantalla del evento (o en la pestaña
 * Comprar de un cliente de un solo evento): los boletos se eligen ahí mismo, y de ahí se pasa a los lugares o a Pagar.
 */
@Stable
class FlujoCompra internal constructor(
    val modelo: AppModelo,
    val listo: Carga.Listo,
    val carrito: Map<String, Int>,
    val total: Desglose?,
    val calculando: Boolean,
    val conCargos: Map<String, Double>,
    /** El plano por zonas; null si el evento vende por lista. */
    val mapa: MapaZonas?,
    internal val crudo: JSONObject?,
    val butacas: Map<String, List<Butaca>>,
    private val poner: (Map<String, Int>) -> Unit,
    /** Abre los lugares numerados en una zona (o en la que ya se eligió). */
    val abrirLugares: (String?) -> Unit,
) {
    val ofertas: List<Oferta> get() = listo.evento.ofertas
    val abierta: Boolean get() = listo.ventaAbierta
    val tope: Int get() = modelo.topePorCompra()
    val enCarrito: Int get() = carrito.values.sum()
    val pideCodigo: Boolean get() = listo.evento.pideCodigo

    /** Preventa con código (§2.4): el código es el primer paso; sin él no se paga. */
    val puedeSeguir: Boolean get() = abierta && enCarrito > 0 && (!pideCodigo || modelo.codigoVenta != null)

    fun zona(ofertaId: String): ZonaVenta? = mapa?.zonas?.firstOrNull { it.ofertaId == ofertaId }

    /** Cuántos boletos de esta oferta caben todavía en la compra. */
    fun maximo(o: Oferta): Int {
        val n = carrito[o.id] ?: 0
        return minOf(o.maxPorOrden.coerceAtLeast(1), if (o.restantes > 0) o.restantes else Int.MAX_VALUE, n + (tope - enCarrito))
    }

    fun cambiar(ofertaId: String, n: Int, lugares: List<Butaca> = emptyList()) {
        poner(if (n > 0) carrito + (ofertaId to n) else carrito - ofertaId)
        modelo.elegirButacas(ofertaId, lugares)
    }

    /** «VIP, fila D, 25 y 26» con un solo tipo numerado; si no, «3 boletos». */
    val resumen: String
        get() {
            val lineas = ofertas.filter { (carrito[it.id] ?: 0) > 0 }
            val unica = lineas.singleOrNull()
            val suyas = unica?.let { butacas[it.id] }.orEmpty()
            return if (unica != null && suyas.size == carrito[unica.id]) "${unica.nombre}, ${LectorButacas.frase(suyas)}" else boletosTexto(enCarrito)
        }

    /** Precio de lista de lo elegido, para mientras llega el total. */
    val lista: Double get() = ofertas.sumOf { it.precio * (carrito[it.id] ?: 0) }

    /** El boleto más barato, con cargos si se sabe el de todos. */
    val desde: Pair<Double, Boolean>?
        get() {
            val libres = ofertas.filter { it.disponible && it.restantes != 0 && it.precio > 0 }
            val todos = libres.mapNotNull { conCargos[it.id] }
            return if (libres.isNotEmpty() && todos.size == libres.size) todos.min() to true
            else (libres.minOfOrNull { it.precio } ?: listo.evento.precioMin)?.let { it to false }
        }
}

/** «1 boleto», «2 boletos». */
internal fun boletosTexto(n: Int): String = if (n == 1) "1 boleto" else "$n boletos"

/** «$496 con cargos» si la API ya lo cotizó; si no, el precio de lista «más cargos». */
internal fun textoPrecio(precio: Double, conCargos: Double?): String = when {
    precio <= 0 -> "Gratis"
    conCargos != null -> "${pesos(conCargos)} con cargos"
    else -> "${pesos(precio)} más cargos"
}

/**
 * Arma la compra del evento cargado y pinta encima lo que toque: los lugares, Pagar, y los avisos del cobro. [contenido]
 * es la pantalla donde se eligen los boletos.
 */
@Composable
internal fun ConCompra(modelo: AppModelo, listo: Carga.Listo, verBoleto: (String) -> Unit, contenido: @Composable (FlujoCompra) -> Unit) {
    val ctx = LocalContext.current
    val evento = listo.evento
    val compra by modelo.compra.collectAsStateWithLifecycle()
    val campos by modelo.campos.collectAsStateWithLifecycle()
    val cotizacion by modelo.cotizacion.collectAsStateWithLifecycle()
    val conCargos by modelo.conCargos.collectAsStateWithLifecycle()
    val butacas by modelo.butacas.collectAsStateWithLifecycle()
    val fila by modelo.fila.collectAsStateWithLifecycle()
    val abrirHoja by modelo.abrirHoja.collectAsStateWithLifecycle()
    val apartado by modelo.apartado.collectAsStateWithLifecycle()
    val promo by modelo.promo.collectAsStateWithLifecycle()
    val crudo by modelo.mapa.collectAsStateWithLifecycle()
    // Mapa de zonas (§2.1): solo si el evento vende por mapa y alguna zona está ligada a un boleto; si no, la lista.
    val mapa = remember(crudo, evento.ofertas) { if (evento.extra.modoMapa) LectorMapa.leer(crudo, evento.ofertas) else null }
    var carrito by remember(evento.id) { mutableStateOf(carritoInicial(listo, modelo.cotizacion.value.carrito)) }
    var pagando by rememberSaveable(evento.id) { mutableStateOf(BuildConfig.DEMO && Demo.pantalla in setOf("datos-asistentes", "comprar-pagar")) }
    var lugares by rememberSaveable(evento.id) { mutableStateOf(BuildConfig.DEMO && Demo.pantalla in setOf("comprar-lugares", "comprar-mapa")) }
    var zona by rememberSaveable(evento.id) { mutableStateOf<String?>(null) }
    var pagoAbierto by rememberSaveable { mutableStateOf<String?>(null) }

    LaunchedEffect(carrito, evento.id) { modelo.cotizarCarrito(carrito) }
    // Turno de la fila (o evento sin fila): se abre Pagar.
    LaunchedEffect(abrirHoja) {
        if (abrirHoja) {
            pagando = carrito.isNotEmpty()
            modelo.hojaAbierta()
        }
    }
    // Apartado con reloj (§2.3): se aparta al abrir Pagar.
    LaunchedEffect(pagando) { if (pagando) modelo.apartar(carrito) }
    // El apartado se perdió (venció, se pagó o falló): Pagar se cierra.
    var huboApartado by remember { mutableStateOf(false) }
    LaunchedEffect(apartado) {
        when (apartado) {
            EstadoApartado.Pidiendo, is EstadoApartado.Listo -> huboApartado = true
            else -> if (huboApartado) {
                huboApartado = false
                pagando = false
            }
        }
    }
    // Salir del evento suelta el apartado; girar o cambiar de tema no.
    DisposableEffect(Unit) { onDispose { if (actividad(ctx)?.isChangingConfigurations != true) modelo.soltarApartado() } }
    // La fila tapa la pantalla: Pagar se cierra para no quedar debajo.
    LaunchedEffect(fila) { if (fila !is PasoFila.Fuera) pagando = false }
    // El cobro se abre en la pestaña del sistema; al volver a la app revisamos el pago.
    LaunchedEffect(compra) {
        val c = compra
        if (c is Compra.TotalCambio) pagando = false
        if (c is Compra.Lista) lugares = false
        if (c is Compra.EnPago && pagoAbierto != c.publicId) {
            pagoAbierto = c.publicId
            pagando = false
            Acciones.abrirWeb(ctx, c.url)
        }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        val c = compra
        if (c is Compra.EnPago && pagoAbierto == c.publicId) modelo.revisar(c.publicId)
    }

    val flujo = FlujoCompra(
        modelo, listo, carrito, cotizacion.desglose?.takeIf { cotizacion.carrito == carrito }, cotizacion.cargando, conCargos, mapa, crudo, butacas,
        poner = { carrito = it }, abrirLugares = { zona = it; lugares = true },
    )
    contenido(flujo)

    if (lugares && mapa != null) PantallaLugares(flujo, mapa, zona, tapada = pagando) { lugares = false }
    if (pagando && carrito.isNotEmpty()) {
        val c = modelo.catalogo
        val x = evento.extra
        PantallaPagar(
            modelo, evento, portada = (if (modelo.activoEsPrincipal) c.portada else null) ?: x.banner ?: x.imagen,
            lineas = evento.ofertas.mapNotNull { o -> carrito[o.id]?.let { o to it } }, desglose = flujo.total,
            datos = campos, web = if (modelo.activoEsPrincipal) c.web else "https://${modelo.eventoHost}", apartado = apartado, promo = promo,
            reapartar = { modelo.apartar(carrito) },
            cerrar = {
                if (compra !is Compra.Apartando) {
                    pagando = false
                    modelo.soltarApartado()
                }
            },
        )
    }
    if (apartado is EstadoApartado.Vencido) ApartadoVencido(modelo)
    EstadoCompra(compra, modelo, verBoleto)
}

/** Con una sola oferta se abre con un boleto; con varias, en blanco (o con lo que ya se llevaba). */
private fun carritoInicial(listo: Carga.Listo, guardado: Map<String, Int>): Map<String, Int> {
    val ofertas = listo.evento.ofertas.filter { it.disponible && it.restantes != 0 }
    if (guardado.isNotEmpty() && guardado.keys.all { id -> ofertas.any { it.id == id } }) return guardado
    return if (ofertas.size == 1 && !listo.evento.extra.modoMapa) mapOf(ofertas[0].id to 1) else emptyMap()
}

/** La actividad detrás del contexto de Compose (para no soltar el apartado al girar o cambiar de tema). */
private fun actividad(ctx: android.content.Context): android.app.Activity? {
    var c: android.content.Context? = ctx
    while (c is android.content.ContextWrapper) {
        if (c is android.app.Activity) return c
        c = c.baseContext
    }
    return null
}

/** Barra de la compra, acoplada abajo: qué se lleva y su total a la izquierda; el paso que sigue, a la derecha. */
@Composable
internal fun BarraCompra(
    etiqueta: String?,
    cifra: String?,
    modifier: Modifier = Modifier,
    /** La cifra es la de antes: llega otra. */
    calculando: Boolean = false,
    accion: @Composable () -> Unit,
) {
    val p = LocalPaleta.current
    Column(modifier.fillMaxWidth().background(p.fondo)) {
        Divisor()
        Row(
            Modifier.fillMaxWidth().navigationBarsPadding().heightIn(min = 76.dp).padding(horizontal = Medidas.margen, vertical = Medidas.m),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // Es una barra: con la letra muy grande crece hasta 1.3 y el botón sigue cabiendo a su lado.
            TopeLetra(1.3f) {
                if (etiqueta != null || cifra != null) {
                    Column(
                        Modifier.weight(1f).semantics(mergeDescendants = true) {
                            liveRegion = LiveRegionMode.Polite
                            contentDescription = if (calculando) "Calculando el total" else listOfNotNull(etiqueta, cifra).joinToString(": ")
                        },
                    ) {
                        if (etiqueta != null) Text(etiqueta, style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (cifra != null) Text(cifra, style = Dato.medio, color = p.texto, maxLines = 1, modifier = Modifier.alpha(if (calculando) 0.45f else 1f))
                    }
                    Spacer(Modifier.width(Medidas.m))
                }
                accion()
            }
        }
    }
}

/** Lo que dice la barra con algo elegido: el total de la API o, sin él, el precio de lista «más cargos». */
internal fun FlujoCompra.etiquetaBarra(): String {
    val numerado = resumen != boletosTexto(enCarrito)
    return when {
        total == null && !calculando -> "$resumen, más cargos"
        numerado -> resumen
        else -> "$resumen, total"
    }
}

internal fun FlujoCompra.cifraBarra(): String = pesos(total?.total ?: lista)
