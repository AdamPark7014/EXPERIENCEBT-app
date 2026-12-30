package mx.experiencebt.mobile.ui.event

import mx.experiencebt.mobile.ui.pos.PosCantidad
import mx.experiencebt.mobile.ui.components.EbtSegmentos
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.Alignment
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.material3.IconButton
import androidx.compose.material3.Icon
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.Icons
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.border
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.core.api.EventoExtraApi
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.platform.EbtPildora
import mx.experiencebt.mobile.ui.platform.TituloSeccion
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatInt
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.UUID

private data class ZonaCortesia(val id: String, val nombre: String, val quedan: Int)

private data class Invitado(val nombre: String, val correo: String, val boletos: Int, val fallo: String? = null)

/** El servidor acepta de 1 a 10 boletos por persona. */
private const val MAXIMO = 10

/** A quien se le regala, capturado persona por persona. */
private data class Persona(val nombre: String = "", val correo: String = "", val boletos: Int = 1) {
    val vacia get() = nombre.isBlank() && correo.isBlank()
    val lista get() = "@" in correo

    /** Un renglon como los lee el servidor: las comas separan, asi que no caben en el nombre. */
    val renglon get() = "${nombre.replace(',', ' ').trim()}, ${correo.trim()}, $boletos"
}

private val PersonasGuardadas = listSaver<List<Persona>, String>(
    save = { todas -> todas.flatMap { listOf(it.nombre, it.correo, it.boletos.toString()) } },
    restore = { datos -> datos.chunked(3).map { Persona(it[0], it[1], it[2].toInt()) } },
)

/** Lo que el servidor leyo de la lista, antes o despues de enviar. */
private data class RespuestaCortesias(val invitados: List<Invitado>, val boletos: Int, val errores: List<String>)

private fun leerRespuesta(r: Map<String, Any?>): RespuestaCortesias {
    val filas = JsonMaps.list(r, "recipients").ifEmpty { JsonMaps.list(r, "results") }
    return RespuestaCortesias(
        invitados = filas.map {
            Invitado(JsonMaps.str(it, "name"), JsonMaps.str(it, "email"), JsonMaps.int(it, "quantity") ?: 1, JsonMaps.str(it, "error").ifBlank { null })
        },
        boletos = JsonMaps.int(r, "totalTickets", "tickets") ?: 0,
        errores = JsonMaps.list(r, "errors").map { "Renglón ${JsonMaps.int(it, "line") ?: 0}: ${JsonMaps.str(it, "message")}" },
    )
}

/** Boletos sin costo: persona por persona o con la lista pegada. El servidor dice que entendio y hasta entonces se envian. */
@Composable
fun EventCortesiasScreen(event: EventCard, padding: PaddingValues) {
    val api = remember { ApiClient.service<EventoExtraApi>() }
    val repo = remember { EventConsoleRepository() }
    val scope = rememberCoroutineScope()
    var zonas by remember(event.id) { mutableStateOf<List<ZonaCortesia>?>(null) }
    var carga by remember(event.id) { mutableStateOf(LoadState()) }
    var zona by rememberSaveable { mutableStateOf<String?>(null) }
    var pegada by rememberSaveable { mutableStateOf(false) }
    var personas by rememberSaveable(stateSaver = PersonasGuardadas) { mutableStateOf(listOf(Persona())) }
    var lista by rememberSaveable { mutableStateOf("") }
    var motivo by rememberSaveable { mutableStateOf("") }
    var revisada by remember { mutableStateOf<RespuestaCortesias?>(null) }
    var enviada by remember { mutableStateOf<RespuestaCortesias?>(null) }
    // Dura hasta que el servidor contesta, aunque se corrija la lista: con el mismo folio, a quien ya le llego no le llega otra vez.
    var folioDeEnvio by rememberSaveable(event.id) { mutableStateOf(UUID.randomUUID().toString()) }
    var ocupado by remember { mutableStateOf(false) }
    var fallo by remember { mutableStateOf<String?>(null) }

    suspend fun pedir() {
        try {
            val leidas = JsonMaps.list(repo.hub(event.id).event.orEmpty(), "offers").map {
                ZonaCortesia(JsonMaps.str(it, "id"), JsonMaps.str(it, "name").ifBlank { JsonMaps.str(it, "zone") }, JsonMaps.int(it, "remainingQuantity") ?: 0)
            }.filter { it.id.isNotBlank() }
            zonas = leidas
            if (zona == null || leidas.none { it.id == zona }) zona = leidas.firstOrNull { it.quedan > 0 }?.id
            carga = LoadState.Idle
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            carga = e.toLoadState()
        }
    }
    LaunchedEffect(event.id) { pedir() }

    fun mandar(soloRevisar: Boolean) {
        val id = zona ?: return
        ocupado = true
        fallo = null
        val texto = if (pegada) lista.trim() else personas.filterNot { it.vacia }.joinToString("\n") { it.renglon }
        scope.launch {
            try {
                val body = JSONObject().put("offerId", id).put("list", texto).put("dryRun", soloRevisar)
                if (motivo.isNotBlank()) body.put("reason", motivo.trim())
                if (!soloRevisar) body.put("batchId", folioDeEnvio)
                val r = withContext(Dispatchers.IO) {
                    leerRespuesta(JsonMaps.toMap(api.cortesias(event.id, body.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))))
                }
                if (soloRevisar) revisada = r
                else {
                    revisada = null
                    enviada = r
                    folioDeEnvio = UUID.randomUUID().toString()
                    lista = ""
                    personas = listOf(Persona())
                    pedir()
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                fallo = if (!soloRevisar && e.isOffline()) "Se cortó la conexión. Vuelve a enviar: a quien ya le llegó no le llega otra vez." else e.toUserMessage()
            } finally {
                ocupado = false
            }
        }
    }

    ConsoleStateHost(carga, zonas != null, "las cortesías de este evento", { carga = LoadState(); scope.launch { pedir() } }, Modifier.padding(padding)) {
        EbtScreen {
            Column(Modifier.padding(padding).imePadding().verticalScroll(rememberScrollState()).columna().padding(bottom = 32.dp)) {
                val lado = Modifier.padding(horizontal = EbtDimens.Gutter)
                val hechas = enviada
                val todas = zonas.orEmpty()
                val elegida = todas.firstOrNull { it.id == zona }
                when {
                    hechas != null -> {
                        val bien = hechas.invitados.filter { it.fallo == null }
                        val mal = hechas.invitados.filter { it.fallo != null }
                        EbtCifraPrincipal(
                            label = "Cortesías enviadas", value = formatInt(hechas.boletos), modifier = Modifier.padding(EbtDimens.Gutter),
                            detalle = if (bien.size == 1) "A 1 persona, por correo" else "A ${formatInt(bien.size)} personas, por correo",
                        )
                        if (mal.isNotEmpty()) TituloSeccion("No salieron", Modifier.padding(top = 10.dp))
                        mal.forEach { EbtRow(title = it.nombre.ifBlank { it.correo }, subtitle = it.fallo, avatar = it.nombre.ifBlank { it.correo }) }
                        hechas.errores.forEach { ConsoleNote(it, lado, EbtTone.Warning) }
                        EbtSecondaryButton("Enviar más cortesías", { enviada = null }, lado.fillMaxWidth().padding(top = EbtDimens.Gutter))
                    }
                    todas.none { it.quedan > 0 } -> EbtEmpty("Sin lugares para regalar", "Este evento no tiene boletos disponibles en ninguna zona.", art = R.drawable.mod_regalo)
                    else -> Column(lado.padding(top = EbtDimens.GapSmall), verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                        val puestas = personas.filterNot { it.vacia }
                        val conLugar = todas.filter { it.quedan > 0 }
                        if (conLugar.size > 1) EbtPildora(conLugar.map { it.id to it.nombre }, zona, que = "Zona", ancho = 320.dp, onElegir = { zona = it })
                        elegida?.let { z ->
                            EbtCifraPrincipal(
                                label = "Quedan en ${z.nombre}", value = formatInt(z.quedan), detalle = "Llegan por correo y no cuestan nada", oscura = true,
                                datos = if (pegada || puestas.isEmpty()) emptyList() else listOf(
                                    (if (puestas.size == 1) "Persona" else "Personas") to formatInt(puestas.size),
                                    "Boletos" to formatInt(puestas.sumOf { it.boletos }),
                                ),
                            )
                        }
                        EbtSegmentos(listOf("una" to "Una por una", "lista" to "Pegar lista"), if (pegada) "lista" else "una", { pegada = it == "lista" })
                        if (pegada) {
                            EbtTextField(
                                lista, { lista = it.take(40_000) }, "Una persona por renglón", singleLine = false,
                                hint = "Nombre, correo y cuántos boletos. Puedes pegarla de Excel.", imeAction = androidx.compose.ui.text.input.ImeAction.Default,
                            )
                        } else {
                            personas.forEachIndexed { i, persona ->
                                FichaPersona(
                                    i + 1, persona, { nueva -> personas = personas.mapIndexed { j, p -> if (j == i) nueva else p } },
                                    onQuitar = if (personas.size > 1) ({ personas = personas.filterIndexed { j, _ -> j != i } }) else null,
                                )
                            }
                            EbtSecondaryButton("Agregar otra persona", { personas = personas + Persona() }, Modifier.fillMaxWidth())
                        }
                        EbtTextField(motivo, { motivo = it.take(80) }, "Motivo (opcional)", hint = "Prensa, patrocinador, invitados del artista")
                        if (revisada == null) fallo?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Danger) }
                        val completa = if (pegada) lista.trim().length >= 3 else puestas.isNotEmpty() && puestas.all { it.lista }
                        EbtPrimaryButton("Revisar antes de enviar", { mandar(true) }, Modifier.fillMaxWidth(), enabled = completa && zona != null, loading = ocupado && revisada == null)
                    }
                }
            }
        }
    }

    revisada?.let { r ->
        EbtHoja(
            titulo = "¿Las enviamos?", accion = if (r.boletos == 1) "Enviar 1 boleto" else "Enviar ${formatInt(r.boletos)} boletos",
            activa = r.invitados.isNotEmpty(), cargando = ocupado, onCerrar = { revisada = null; fallo = null }, onAccion = { mandar(false) },
        ) {
            Column {
                Text("Salen de inmediato y no se pueden recoger del correo.", style = MaterialTheme.typography.bodyLarge, color = EbtColors.Muted, modifier = Modifier.padding(bottom = 8.dp))
                r.errores.forEach { ConsoleNote(it, tone = EbtTone.Warning) }
                fallo?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Danger, modifier = Modifier.padding(vertical = 6.dp)) }
                r.invitados.take(60).forEach { i ->
                    DataRow(i.nombre.ifBlank { i.correo }, if (i.boletos == 1) "1 boleto" else "${i.boletos} boletos")
                }
                if (r.invitados.size > 60) Text("y ${r.invitados.size - 60} personas más", style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted, modifier = Modifier.padding(top = 6.dp))
            }
        }
    }
}

@Composable
private fun FichaPersona(numero: Int, persona: Persona, onCambio: (Persona) -> Unit, onQuitar: (() -> Unit)?) {
    val forma = RoundedCornerShape(EbtDimens.Radius)
    Column(
        Modifier.fillMaxWidth().background(EbtColors.Surface, forma).border(1.dp, EbtColors.Border, forma).padding(EbtDimens.Gutter),
        verticalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
    ) {
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Persona $numero", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, modifier = Modifier.weight(1f))
            if (onQuitar != null) IconButton(onQuitar) { Icon(Icons.Outlined.Close, contentDescription = "Quitar a la persona $numero", tint = EbtColors.Muted) }
        }
        EbtTextField(persona.nombre, { onCambio(persona.copy(nombre = it.take(120))) }, "Nombre")
        EbtTextField(persona.correo, { onCambio(persona.copy(correo = it.take(160))) }, "Correo", keyboardType = KeyboardType.Email)
        PosCantidad(persona.boletos, MAXIMO, true, { onCambio(persona.copy(boletos = it)) }, Modifier.padding(top = 4.dp), nombre = "Boletos")
    }
}
