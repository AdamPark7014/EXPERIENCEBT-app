package mx.experiencebt.mobile.ui.event

import androidx.compose.foundation.layout.Box
import mx.experiencebt.mobile.ui.components.EbtHoja
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtSwitch
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.platform.Elegir
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.parseInstant
import org.json.JSONArray
import org.json.JSONObject
import java.math.BigDecimal
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/*
 * Lo que se cambia de la venta sin salir de la app: precios, reglas de compra,
 * fechas de venta y reparto entre canales. Espejo de `EventVentas.swift`.
 */

/** Guardar con su espera y su error, igual en los cuatro formularios. */
private class Guardado(private val lanzar: (suspend () -> Unit) -> Unit) {
    var trabajando by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)

    fun correr(accion: suspend () -> Unit) {
        if (trabajando) return
        trabajando = true
        error = null
        lanzar {
            try {
                accion()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.toUserMessage()
            } finally {
                trabajando = false
            }
        }
    }
}

@Composable
private fun rememberGuardado(): Guardado {
    val alcance = rememberCoroutineScope()
    return remember { Guardado { accion -> alcance.launch { accion() } } }
}

/** `EbtHoja` ya desliza: otro scroll aqui dentro cierra la app. */
@Composable
private fun Campos(content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) { content() }
}

@Composable
private fun Falla(mensaje: String?) {
    if (mensaje != null) Text(mensaje, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
}

@Composable
private fun Interruptor(etiqueta: String, encendido: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = EbtDimens.Touch).clickable(role = Role.Switch) { onChange(!encendido) },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(etiqueta, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper)
        Spacer(Modifier.width(EbtDimens.GapSmall))
        EbtSwitch(encendido, onCheckedChange = null)
    }
}

// ------------------------------------------------------------------ precios

private data class OfertaEvento(val id: String, val nombre: String, val zona: String, val precio: Double, val efectivo: Double?, val disponible: Boolean)

private fun ofertas(evento: Map<String, Any?>) = JsonMaps.list(evento, "offers").map {
    OfertaEvento(
        id = JsonMaps.str(it, "id"),
        nombre = JsonMaps.str(it, "name"),
        zona = JsonMaps.str(it, "zone"),
        precio = JsonMaps.num(it, "basePrice") ?: 0.0,
        efectivo = JsonMaps.num(it, "cashPrice"),
        disponible = JsonMaps.bool(it, "isAvailable") ?: true,
    )
}

/** «1,250.50» a 1250.5; null si no es un precio. */
private fun precioDe(s: String): Double? =
    s.filterNot { it in "$, " }.toDoubleOrNull()?.takeIf { it > 0 && it < 1_000_000 }?.let { Math.round(it * 100) / 100.0 }

private fun escribir(n: Double): String = BigDecimal.valueOf(n).stripTrailingZeros().toPlainString()

@Composable
fun PreciosCard(event: EventCard, evento: Map<String, Any?>, currency: String, onSaved: () -> Unit, modifier: Modifier = Modifier) {
    val lista = remember(evento) { ofertas(evento) }
    if (lista.isEmpty()) return
    val puede = event.can("event:write") && event.can("price:write")
    var editando by remember { mutableStateOf<OfertaEvento?>(null) }
    EbtCard(modifier, padding = 0.dp) {
        EbtSectionHeader("Precios", if (puede) "Toca un boleto para cambiarlo" else null, Modifier.padding(top = EbtDimens.Gutter, bottom = 6.dp))
        lista.forEachIndexed { i, o ->
            if (i > 0) EbtDivider()
            Row(
                Modifier.fillMaxWidth().heightIn(min = EbtDimens.Touch).clickable(enabled = puede) { editando = o }
                    .padding(vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(o.nombre, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                    val detalle = listOfNotNull(o.zona.takeIf { it.isNotBlank() && it != o.nombre }, "Fuera de venta".takeIf { !o.disponible })
                    if (detalle.isNotEmpty()) Text(detalle.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                }
                Spacer(Modifier.width(EbtDimens.GapSmall))
                Column(horizontalAlignment = Alignment.End) {
                    Text(formatMoneyCorto(o.precio, currency), style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                    if (o.efectivo != null) Text("${formatMoneyCorto(o.efectivo, currency)} en efectivo", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                }
                if (puede) Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = EbtColors.Faint)
            }
        }
    }
    editando?.let { o ->
        PrecioDialog(event.id, o, onDismiss = { editando = null }, onSaved = { editando = null; onSaved() })
    }
}

@Composable
private fun PrecioDialog(eventId: String, oferta: OfertaEvento, onDismiss: () -> Unit, onSaved: () -> Unit) {
    var precio by remember { mutableStateOf(escribir(oferta.precio)) }
    var efectivo by remember { mutableStateOf(oferta.efectivo?.let(::escribir).orEmpty()) }
    var disponible by remember { mutableStateOf(oferta.disponible) }
    val guardado = rememberGuardado()
    val nuevo = precioDe(precio)
    val nuevoEfectivo = precioDe(efectivo)
    val efectivoMal = efectivo.isNotBlank() && nuevoEfectivo == null
    EbtHoja(
        titulo = oferta.nombre, accion = "Guardar", activa = nuevo != null && !efectivoMal, cargando = guardado.trabajando,
        onAccion = {
            guardado.correr {
                val body = JSONObject().put("basePrice", nuevo).put("cashPrice", nuevoEfectivo ?: JSONObject.NULL)
                if (disponible != oferta.disponible) body.put("isAvailable", disponible)
                EventConsoleRepository().updateOffer(eventId, oferta.id, body)
                onSaved()
            }
        },
        onCerrar = onDismiss,
    ) {
        Campos {
            EbtTextField(
                value = precio, onValueChange = { precio = it }, label = "Precio con tarjeta y en línea",
                error = if (nuevo == null) "Escribe un precio mayor a 0" else null, keyboardType = KeyboardType.Decimal,
            )
            EbtTextField(
                value = efectivo, onValueChange = { efectivo = it }, label = "En efectivo (opcional)",
                hint = "Solo en taquilla. Vacío: lo mismo que con tarjeta.",
                error = if (efectivoMal) "Escribe un precio mayor a 0 o déjalo vacío" else null, keyboardType = KeyboardType.Decimal,
            )
            Interruptor("A la venta", disponible) { disponible = it }
            Text("Al guardar cambia en la página, la app y la taquilla.", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            Falla(guardado.error)
        }
    }
}

// ---------------------------------------------------------- reglas de compra

private val ESTADOS_VENTA = listOf(
    "auto" to "Según fechas e inventario", "coming_soon" to "Próximamente", "coming_soon_countdown" to "Próximamente con cuenta atrás",
    "box_office_only" to "Solo en taquilla", "sold_out" to "Agotado", "custom_closed" to "Cerrado con aviso propio",
)

private fun estadoVenta(clave: String) = ESTADOS_VENTA.firstOrNull { it.first == clave }?.second ?: ESTADOS_VENTA[0].second

private fun JSONObject.texto(k: String): String = if (isNull(k)) "" else optString(k)
private fun JSONObject.entero(k: String): Int? = if (isNull(k)) null else optInt(k)

/** Se leen y se guardan completas: lo que la app no ensena (redes, medicion) viaja igual que llego. */
@Composable
fun ReglasCard(event: EventCard, modifier: Modifier = Modifier) {
    var reglas by remember(event.id) { mutableStateOf<JSONObject?>(null) }
    var error by remember(event.id) { mutableStateOf<String?>(null) }
    var intento by remember { mutableIntStateOf(0) }
    var editando by remember { mutableStateOf(false) }
    LaunchedEffect(event.id, intento) {
        error = null
        try {
            reglas = EventConsoleRepository().saleSettings(event.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.toUserMessage()
        }
    }
    val r = reglas
    EbtCard(modifier) {
        EbtSectionHeader("Reglas de compra", trailing = { if (r != null && event.can("event:write")) EbtTextButton("Cambiar", { editando = true }) })
        when {
            r != null -> {
                DataRow("Venta en línea", estadoVenta(r.texto("status")))
                if (r.texto("statusText").isNotBlank()) DataRow("Aviso", r.texto("statusText"))
                DataRow("Boletos por compra", r.entero("maxPerOrder")?.let { "Hasta $it" } ?: "Sin tope")
                DataRow("Boletos por persona", r.entero("maxPerEmail")?.let { "Hasta $it" } ?: "Sin tope")
                DataRow("Nombre en cada boleto", if (r.optBoolean("holderName")) "Se pide" else "No se pide")
                DataRow("Identificación", if (r.optBoolean("holderId")) "Se pide" else "No se pide")
            }
            error != null -> {
                Falla(error)
                EbtTextButton("Reintentar", { intento++ })
            }
            else -> Text("Cargando…", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
        }
    }
    if (editando && r != null) ReglasDialog(event.id, r, onDismiss = { editando = false }, onSaved = { reglas = it; editando = false })
}

@Composable
private fun ReglasDialog(eventId: String, reglas: JSONObject, onDismiss: () -> Unit, onSaved: (JSONObject) -> Unit) {
    var estado by remember { mutableStateOf(reglas.texto("status").ifBlank { "auto" }) }
    var aviso by remember { mutableStateOf(reglas.texto("statusText")) }
    var abre by remember { mutableStateOf(parseInstant(reglas.texto("countdownTo"))) }
    var porCompra by remember { mutableStateOf(reglas.entero("maxPerOrder")?.toString().orEmpty()) }
    var porPersona by remember { mutableStateOf(reglas.entero("maxPerEmail")?.toString().orEmpty()) }
    var pideNombre by remember { mutableStateOf(reglas.optBoolean("holderName")) }
    var pideId by remember { mutableStateOf(reglas.optBoolean("holderId")) }
    var terminos by remember { mutableStateOf(reglas.texto("legalText")) }
    val guardado = rememberGuardado()

    fun topeMal(s: String) = if (s.isNotEmpty() && (s.toIntOrNull() ?: 0) !in 1..100) "De 1 a 100, o vacío" else null
    val compra = porCompra.toIntOrNull()
    val persona = porPersona.toIntOrNull()
    val falta = when {
        estado == "custom_closed" && aviso.isBlank() -> "Escribe el aviso que verá el comprador."
        estado == "coming_soon_countdown" && abre == null -> "Indica cuándo abre la venta."
        compra != null && persona != null && compra > persona -> "Por compra no puede ser más que por persona."
        else -> null
    }
    EbtHoja(
        titulo = "Reglas de compra", accion = "Guardar", cargando = guardado.trabajando,
        activa = falta == null && topeMal(porCompra) == null && topeMal(porPersona) == null,
        onAccion = {
            guardado.correr {
                val body = JSONObject(reglas.toString())
                    .put("status", estado).put("statusText", aviso).put("countdownTo", abre?.toString() ?: JSONObject.NULL)
                    .put("maxPerOrder", compra ?: JSONObject.NULL).put("maxPerEmail", persona ?: JSONObject.NULL)
                    .put("holderName", pideNombre).put("holderId", pideId).put("legalText", terminos)
                onSaved(EventConsoleRepository().saveSaleSettings(eventId, body))
            }
        },
        onCerrar = onDismiss,
    ) {
        Campos {
            Elegir(estadoVenta(estado), ESTADOS_VENTA, Modifier.fillMaxWidth(), etiqueta = "Venta en línea") { estado = it }
            Text("La taquilla sigue vendiendo en cualquier estado.", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            if (estado != "auto") EbtTextField(value = aviso, onValueChange = { aviso = it.take(140) }, label = "Aviso para el comprador")
            if (estado == "coming_soon_countdown") FechaOpcional("La venta abre", abre, ZONA_MX) { abre = it }
            Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                EbtTextField(
                    value = porCompra, onValueChange = { v -> porCompra = v.filter(Char::isDigit).take(3) }, label = "Por compra", modifier = Modifier.weight(1f),
                    hint = "Vacío: sin tope", error = topeMal(porCompra), keyboardType = KeyboardType.Number,
                )
                EbtTextField(
                    value = porPersona, onValueChange = { v -> porPersona = v.filter(Char::isDigit).take(3) }, label = "Por persona", modifier = Modifier.weight(1f),
                    hint = "En todo el evento", error = topeMal(porPersona), keyboardType = KeyboardType.Number,
                )
            }
            Interruptor("Pedir el nombre en cada boleto", pideNombre) { pideNombre = it }
            Interruptor("Pedir identificación (INE o pasaporte)", pideId) { pideId = it }
            EbtTextField(value = terminos, onValueChange = { terminos = it.take(4000) }, label = "Términos del evento", singleLine = false)
            Falla(guardado.error ?: falta)
        }
    }
}

// -------------------------------------------------------------- fila virtual

private const val FILA_MIN = 10
private const val FILA_MAX = 10_000

data class FilaVirtual(val encendida: Boolean, val porMinuto: Int, val minutos: Int) {
    companion object {
        fun de(o: JSONObject) = FilaVirtual(o.optBoolean("enabled"), o.optInt("admitPerMinute"), o.optInt("passMinutes"))
    }
}

/** Encenderla o apagarla en plena venta, desde donde uno este. */
@Composable
fun FilaCard(event: EventCard, modifier: Modifier = Modifier) {
    var fila by remember(event.id) { mutableStateOf<FilaVirtual?>(null) }
    var error by remember(event.id) { mutableStateOf<String?>(null) }
    var intento by remember { mutableIntStateOf(0) }
    var editando by remember { mutableStateOf(false) }
    LaunchedEffect(event.id, intento) {
        error = null
        try {
            fila = EventConsoleRepository().fila(event.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.toUserMessage()
        }
    }
    val f = fila
    EbtCard(modifier) {
        EbtSectionHeader("Fila virtual", trailing = { if (f != null && event.can("event:write")) EbtTextButton(if (f.encendida) "Ajustar" else "Encender", { editando = true }) })
        when {
            f != null -> {
                DataRow("Estado", if (f.encendida) "Encendida" else "Apagada")
                if (f.encendida) {
                    DataRow("Entran a comprar", "${formatInt(f.porMinuto)} personas por minuto")
                    DataRow("Tiempo para apartar", "${f.minutos} minutos")
                } else {
                    Text("Si llega mucha gente a la vez, cada persona espera su turno y la compra no se hace lenta.", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                }
            }
            error != null -> {
                Falla(error)
                EbtTextButton("Reintentar", { intento++ })
            }
            else -> Text("Cargando…", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
        }
    }
    if (editando && f != null) FilaDialog(event.id, f, onDismiss = { editando = false }, onSaved = { fila = it; editando = false })
}

@Composable
private fun FilaDialog(eventId: String, antes: FilaVirtual, onDismiss: () -> Unit, onSaved: (FilaVirtual) -> Unit) {
    // Quien la abre apagada viene a encenderla.
    var encendida by remember { mutableStateOf(true) }
    var ritmo by remember { mutableStateOf(antes.porMinuto.toString()) }
    val guardado = rememberGuardado()
    val n = ritmo.toIntOrNull()
    val mal = encendida && (n == null || n !in FILA_MIN..FILA_MAX)
    val cambio = encendida != antes.encendida || (encendida && n != antes.porMinuto)
    EbtHoja(
        titulo = "Fila virtual", cargando = guardado.trabajando, activa = cambio && !mal,
        accion = if (encendida == antes.encendida) "Guardar" else if (encendida) "Encender la fila" else "Apagar la fila",
        onAccion = {
            guardado.correr {
                val body = JSONObject().put("enabled", encendida)
                if (encendida) body.put("admitPerMinute", n)
                onSaved(EventConsoleRepository().guardarFila(eventId, body))
            }
        },
        onCerrar = onDismiss,
    ) {
        Campos {
            Interruptor("Usar fila en este evento", encendida) { encendida = it }
            if (encendida) EbtTextField(
                value = ritmo, onValueChange = { v -> ritmo = v.filter(Char::isDigit).take(5) }, label = "Personas que entran por minuto",
                hint = "Cada quien tiene ${antes.minutos} minutos para apartar sus boletos.",
                error = if (mal) "De $FILA_MIN a ${formatInt(FILA_MAX)}" else null, keyboardType = KeyboardType.Number,
            )
            Text("Aplica en unos segundos y solo en línea. La taquilla nunca hace fila.", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            Falla(guardado.error)
        }
    }
}

// ------------------------------------------------------------------- fechas

private val ZONA_MX: ZoneId = ZoneId.of("America/Mexico_City")
private val DIA_CORTO = DateTimeFormatter.ofPattern("d MMM yyyy", Locale("es", "MX"))
private val HORA = DateTimeFormatter.ofPattern("HH:mm")

/** Una fecha que puede no estar: el interruptor la pone o la quita. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FechaOpcional(etiqueta: String, fecha: Instant?, zona: ZoneId, onChange: (Instant?) -> Unit) {
    var verDia by remember { mutableStateOf(false) }
    var verHora by remember { mutableStateOf(false) }
    Column {
        Interruptor(etiqueta, fecha != null) { onChange(if (it) Instant.now().atZone(zona).withMinute(0).withSecond(0).withNano(0).toInstant() else null) }
        if (fecha != null) {
            val local = fecha.atZone(zona)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                EbtSecondaryButton(DIA_CORTO.format(local), { verDia = true }, Modifier.weight(1.7f))
                EbtSecondaryButton(HORA.format(local), { verHora = true }, Modifier.weight(1f))
            }
            if (verDia) {
                val estado = rememberDatePickerState(initialSelectedDateMillis = local.toLocalDate().atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
                DatePickerDialog(
                    onDismissRequest = { verDia = false },
                    confirmButton = {
                        EbtTextButton("Aceptar", {
                            estado.selectedDateMillis?.let {
                                val dia = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate()
                                onChange(dia.atTime(local.toLocalTime()).atZone(zona).toInstant())
                            }
                            verDia = false
                        })
                    },
                    dismissButton = { EbtTextButton("Cancelar", { verDia = false }) },
                ) { DatePicker(estado) }
            }
            if (verHora) {
                val estado = rememberTimePickerState(local.hour, local.minute, is24Hour = true)
                EbtHoja(
                    titulo = etiqueta, accion = "Aceptar", onCerrar = { verHora = false },
                    onAccion = { onChange(local.withHour(estado.hour).withMinute(estado.minute).withSecond(0).withNano(0).toInstant()); verHora = false },
                ) { Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { TimePicker(estado) } }
            }
        }
    }
}

private val VENTANAS = listOf(
    "announceAt" to "Anuncio", "publishAt" to "Publicación automática", "salesStartAt" to "Inicio de venta",
    "salesEndAt" to "Cierre de venta", "doorsAt" to "Apertura de puertas",
)

@Composable
fun VentanasDialog(eventId: String, evento: Map<String, Any?>, zona: ZoneId, onDismiss: () -> Unit, onSaved: () -> Unit) {
    fun leer(k: String) = parseInstant(JsonMaps.str(evento, k))
    val antes = remember { VENTANAS.associate { it.first to leer(it.first) } }
    val fechas = remember { mutableStateMapOf<String, Instant?>().apply { putAll(antes) } }
    val guardado = rememberGuardado()
    fun despues(a: String, b: String): Boolean { val x = fechas[a]; val y = fechas[b]; return x != null && y != null && x > y }
    val fin = leer("endsAt")
    val inicio = leer("startsAt")
    // Las mismas reglas que la API, dichas en claro.
    val falta = when {
        despues("announceAt", "publishAt") -> "El anuncio va antes de la publicación."
        despues("publishAt", "salesStartAt") -> "La publicación va antes de que abra la venta."
        despues("salesStartAt", "salesEndAt") || (fechas["salesStartAt"] != null && fechas["salesStartAt"] == fechas["salesEndAt"]) -> "La venta abre antes de cerrar."
        fin != null && fechas["salesEndAt"]?.let { it > fin } == true -> "La venta no puede cerrar después de que termine el evento."
        inicio != null && fechas["doorsAt"]?.let { it > inicio } == true -> "Las puertas abren antes de que empiece el evento."
        else -> null
    }
    val cambios = VENTANAS.map { it.first }.filter { fechas[it] != antes[it] }
    EbtHoja(
        titulo = "Fechas de venta", accion = "Guardar", activa = falta == null && cambios.isNotEmpty(), cargando = guardado.trabajando,
        onAccion = {
            guardado.correr {
                // Solo lo que cambio: mover la apertura de venta tambien mueve la de cada boleto.
                val body = JSONObject()
                cambios.forEach { body.put(it, fechas[it]?.toString() ?: JSONObject.NULL) }
                EventConsoleRepository().setWindows(eventId, body)
                onSaved()
            }
        },
        onCerrar = onDismiss,
    ) {
        Campos {
            VENTANAS.forEach { (clave, nombre) -> FechaOpcional(nombre, fechas[clave], zona) { fechas[clave] = it } }
            Falla(guardado.error ?: falta)
        }
    }
}

// ------------------------------------------------------------------ reparto

private val CANALES = listOf("web" to "En línea", "taquilla" to "Taquilla", "api" to "Socios", "phone" to "Teléfono")

@Composable
fun RepartoDialog(eventId: String, evento: Map<String, Any?>, capacidad: Int, onDismiss: () -> Unit, onSaved: () -> Unit) {
    val antes = remember { JsonMaps.map(JsonMaps.map(evento, "metadata"), "channels") }
    val partes = remember {
        mutableStateMapOf<String, String>().apply {
            CANALES.forEach { (k, _) -> put(k, (JsonMaps.int(JsonMaps.map(antes, k), "allocation") ?: if (antes.isEmpty() && k == "web") 100 else 0).toString()) }
        }
    }
    val guardado = rememberGuardado()
    fun parte(k: String) = partes[k]?.toIntOrNull() ?: 0
    val suma = CANALES.sumOf { parte(it.first) }
    EbtHoja(
        titulo = "Repartir boletos", accion = "Repartir", activa = suma == 100, cargando = guardado.trabajando,
        onAccion = {
            guardado.correr {
                val body = JSONObject()
                CANALES.forEach { (k, _) ->
                    val c = JSONObject(JsonMaps.map(antes, k)).put("enabled", parte(k) > 0).put("allocation", parte(k))
                    // La API pide estas listas aunque vayan vacias.
                    if (k == "taquilla" && !c.has("locations")) c.put("locations", JSONArray())
                    if (k == "api" && !c.has("partners")) c.put("partners", JSONArray())
                    body.put(k, c)
                }
                val repo = EventConsoleRepository()
                repo.configureChannels(eventId, body)
                repo.allocate(eventId, capacidad)
                onSaved()
            }
        },
        onCerrar = onDismiss,
    ) {
        Campos {
            Text(
                "Qué parte de los ${formatInt(capacidad)} boletos vende cada canal. Reemplaza el reparto anterior.",
                style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted,
            )
            CANALES.forEach { (k, nombre) ->
                EbtTextField(
                    value = partes[k].orEmpty(), onValueChange = { v -> partes[k] = v.filter(Char::isDigit).take(3) }, label = "$nombre (%)",
                    hint = "${formatInt(capacidad * parte(k) / 100)} boletos", keyboardType = KeyboardType.Number,
                )
            }
            Text(
                when { suma == 100 -> "Suma 100 %"; suma < 100 -> "Falta repartir ${100 - suma} %"; else -> "Sobra ${suma - 100} %" },
                style = MaterialTheme.typography.titleSmall, color = if (suma == 100) EbtColors.Success else EbtColors.Danger,
            )
            Falla(guardado.error)
        }
    }
}

// --------------------------------------------------------- ventas para Excel

/** El archivo de ventas que da la API es de todo el cliente: aqui se deja solo este evento, con titulos en espanol. */
internal object VentasCsv {

    suspend fun archivo(organizationId: String, evento: String): Pair<String, Int> = withContext(Dispatchers.Default) {
        val filas = mutableListOf<List<String>>()
        for (pagina in 1..20) {
            val leidas = leer(EventConsoleRepository().salesCsv(organizationId, pagina)).drop(1)
            filas += leidas.filter { it.size >= 7 && it[1] == evento }
            if (leidas.size < 5000) break
        }
        val dia = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(ZONA_MX)
        val salida = listOf(listOf("Folio", "Evento", "Canal", "Total", "Moneda", "Fecha", "Correo")) +
            filas.map { f -> listOf(f[0], f[1], channelLabel(f[2]), f[3], f[4], parseInstant(f[5])?.let(dia::format) ?: f[5], f[6]) }
        // La marca del principio hace que Excel lea bien los acentos.
        "\uFEFF" + salida.joinToString("\r\n") { it.joinToString(",", transform = ::celda) } to filas.size
    }

    private fun celda(s: String) = if (s.any { it in ",\"\n\r" }) "\"" + s.replace("\"", "\"\"") + "\"" else s

    fun leer(texto: String): List<List<String>> {
        val filas = mutableListOf<List<String>>()
        var fila = mutableListOf<String>()
        val campo = StringBuilder()
        var entre = false
        fun cerrarCampo() { fila.add(campo.toString()); campo.clear() }
        var i = 0
        while (i < texto.length) {
            val c = texto[i]
            when {
                entre && c == '"' && texto.getOrNull(i + 1) == '"' -> { campo.append('"'); i++ }
                c == '"' -> entre = !entre
                entre -> campo.append(c)
                c == ',' -> cerrarCampo()
                c == '\n' -> { cerrarCampo(); filas.add(fila); fila = mutableListOf() }
                c != '\r' -> campo.append(c)
            }
            i++
        }
        if (campo.isNotEmpty() || fila.isNotEmpty()) { cerrarCampo(); filas.add(fila) }
        return filas
    }
}

@Composable
fun DescargarVentas(event: EventCard, modifier: Modifier = Modifier) {
    val contexto = LocalContext.current
    val alcance = rememberCoroutineScope()
    val guardado = rememberGuardado()
    var csv by remember { mutableStateOf("") }
    var aviso by remember { mutableStateOf<String?>(null) }
    val guardar = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) alcance.launch {
            aviso = withContext(Dispatchers.IO) {
                runCatching { contexto.contentResolver.openOutputStream(uri)!!.use { it.write(csv.toByteArray()) } }
                    .fold({ "Archivo guardado. Ábrelo con Excel o Google Sheets." }, { "No se pudo guardar el archivo." })
            }
        }
    }
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
        EbtSecondaryButton(
            if (guardado.trabajando) "Preparando el archivo…" else "Descargar ventas en Excel",
            {
                aviso = null
                guardado.correr {
                    val (texto, ventas) = VentasCsv.archivo(event.organization.id, event.title)
                    csv = texto
                    if (ventas == 0) aviso = "Este evento todavía no tiene ventas completadas." else guardar.launch("ventas-${event.slug}.csv")
                }
            },
            Modifier.fillMaxWidth(),
            enabled = !guardado.trabajando,
        )
        (guardado.error ?: aviso)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted) }
    }
}
