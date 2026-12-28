package mx.experiencebt.mobile.ui.event

import mx.experiencebt.mobile.ui.components.EbtIconos
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material3.Icon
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.core.api.EventoExtraApi
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.components.lineaArriba
import mx.experiencebt.mobile.ui.platform.TituloSeccion
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.diaEnMexico
import mx.experiencebt.mobile.ui.util.diaRelativo
import mx.experiencebt.mobile.ui.util.formatTime
import mx.experiencebt.mobile.ui.util.parseInstant
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.time.Instant

/*
 * Mensajes del evento: un hilo por tema y uno por estacion. Que hilos ve cada
 * quien y donde puede escribir lo decide la API; aqui solo se pinta.
 */

internal data class HiloEvento(
    val id: String, val titulo: String, val tipo: String, val audiencia: String,
    val sinLeer: Int, val ultimo: String?,
)

internal data class CarrilEvento(val nombre: String, val hilos: List<HiloEvento>)

internal data class MensajeEvento(val id: String, val texto: String, val autor: String, val puesto: String, val mio: Boolean, val nota: Boolean, val fecha: String)

internal data class HiloAbierto(val titulo: String, val audiencia: String, val escribe: Boolean, val cerrado: Boolean, val mensajes: List<MensajeEvento>)

internal class MensajesRepository {
    private val api: EventoExtraApi by lazy { ApiClient.service<EventoExtraApi>() }

    suspend fun carriles(eventId: String): List<CarrilEvento> = withContext(Dispatchers.IO) {
        JsonMaps.list(JsonMaps.toMap(api.conversacion(eventId)), "lanes").map { c ->
            CarrilEvento(
                JsonMaps.str(c, "label"),
                JsonMaps.list(c, "threads").map { h ->
                    HiloEvento(
                        JsonMaps.str(h, "id"), JsonMaps.str(h, "title"), JsonMaps.str(h, "kind"), JsonMaps.str(h, "audience"),
                        JsonMaps.int(h, "unread") ?: 0, JsonMaps.str(h, "lastMessageAt").ifBlank { null },
                    )
                },
            )
        }.filter { it.hilos.isNotEmpty() }
    }

    suspend fun hilo(eventId: String, hiloId: String): HiloAbierto = withContext(Dispatchers.IO) {
        val raiz = JsonMaps.toMap(api.mensajes(eventId, hiloId))
        val h = JsonMaps.map(raiz, "thread")
        HiloAbierto(
            JsonMaps.str(h, "title"), JsonMaps.str(h, "audience"), JsonMaps.bool(h, "canWrite") ?: false, JsonMaps.bool(h, "closed") ?: false,
            JsonMaps.list(raiz, "messages").map(::mensaje),
        )
    }

    suspend fun escribir(eventId: String, hiloId: String, texto: String): MensajeEvento = withContext(Dispatchers.IO) {
        val body = JSONObject().put("body", texto).put("internalNote", false).toString().toRequestBody("application/json; charset=utf-8".toMediaType())
        mensaje(JsonMaps.toMap(api.escribir(eventId, hiloId, body)))
    }

    private fun mensaje(m: Map<String, Any?>) = MensajeEvento(
        JsonMaps.str(m, "id"), JsonMaps.str(m, "body"), JsonMaps.str(m, "authorName"), JsonMaps.str(m, "authorLevel"),
        JsonMaps.bool(m, "mine") ?: false, JsonMaps.bool(m, "internalNote") ?: false, JsonMaps.str(m, "createdAt"),
    )
}

/** Mientras la pantalla esta a la vista, vuelve a pedir cada `cadaMs`. */
@Composable
internal fun CadaRato(clave: Any?, cadaMs: Long, pedir: suspend () -> Unit) {
    val dueno = LocalLifecycleOwner.current
    LaunchedEffect(clave, dueno) {
        dueno.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                pedir()
                delay(cadaMs)
            }
        }
    }
}

/** Cuantos mensajes hay sin leer; cero si no se pudo saber. */
@Composable
internal fun mensajesSinLeer(eventId: String): Int {
    var n by rememberSaveable(eventId) { mutableStateOf(0) }
    CadaRato(eventId, 60_000) {
        try {
            n = MensajesRepository().carriles(eventId).sumOf { c -> c.hilos.sumOf { it.sinLeer } }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
        }
    }
    return n
}

@Composable
fun EventMensajesScreen(eventId: String, padding: PaddingValues, onOpenHilo: (String) -> Unit) {
    val repo = remember { MensajesRepository() }
    val clave = "mensajes:$eventId"
    var carriles by remember(eventId) { mutableStateOf(Memoria.leer<List<CarrilEvento>>(clave)) }
    var carga by remember(eventId) { mutableStateOf(LoadState(loading = carriles == null)) }
    val scope = rememberCoroutineScope()

    suspend fun pedir() {
        try {
            val nuevos = repo.carriles(eventId)
            carriles = nuevos
            Memoria.guardar(clave, nuevos)
            carga = LoadState.Idle
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            carga = e.toLoadState()
        }
    }
    CadaRato(eventId, 15_000) { pedir() }
    val recargar: () -> Unit = {
        carga = LoadState(loading = carriles == null, refreshing = carriles != null)
        scope.launch { pedir() }
    }

    ConsoleStateHost(carga, carriles != null, "los mensajes de este evento", recargar, Modifier.padding(padding)) {
        EbtScreen(isRefreshing = carga.refreshing, onRefresh = recargar) {
            LazyColumn(Modifier.padding(padding).columna(), contentPadding = PaddingValues(bottom = 32.dp)) {
                val lista = carriles.orEmpty()
                if (lista.isEmpty()) item { EbtEmpty("Sin conversaciones", "Aquí hablan el equipo, las taquillas y las puertas de este evento.", art = R.drawable.mod_chat) }
                lista.forEach { carril ->
                    item(key = "c-${carril.nombre}") { TituloSeccion(carril.nombre, Modifier.padding(top = 18.dp, bottom = 6.dp)) }
                    items(carril.hilos, key = { it.id }) { h -> RenglonHilo(h) { onOpenHilo(h.id) } }
                }
            }
        }
    }
}

/** Una caja y una puerta se distinguen sin leer. */
private fun iconoEstacion(nombre: String): ImageVector = nombre.lowercase().let {
    when {
        "taquilla" in it || "caja" in it -> EbtIconos.Taquilla
        "puerta" in it || "acceso" in it -> EbtIconos.Escanear
        else -> Icons.Outlined.Place
    }
}

@Composable
private fun RenglonHilo(h: HiloEvento, onClick: () -> Unit) {
    val nuevo = h.sinLeer > 0
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = EbtDimens.Gutter, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val icono = when (h.tipo) { "BROADCAST" -> Icons.Outlined.Campaign; "STATION" -> iconoEstacion("${h.titulo} ${h.audiencia}"); else -> Icons.Outlined.Forum }
        Box(
            Modifier.size(50.dp).clip(RoundedCornerShape(16.dp)).then(if (nuevo) Modifier.background(EbtColors.Cta) else Modifier.background(EbtColors.SurfaceHigh)),
            contentAlignment = Alignment.Center,
        ) { Icon(icono, contentDescription = null, tint = if (nuevo) Color.White else EbtColors.Paper, modifier = Modifier.size(24.dp)) }
        Column(Modifier.weight(1f).padding(horizontal = 14.dp)) {
            Text(h.titulo, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, fontWeight = if (nuevo) FontWeight.Bold else null, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(h.audiencia, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(5.dp)) {
            cuando(h.ultimo)?.let { Text(it, style = MaterialTheme.typography.labelSmall, color = EbtColors.Muted) }
            if (nuevo) EbtGlobo(h.sinLeer)
        }
    }
}

/** Lo que espera respuesta, en un circulo rojo. */
@Composable
internal fun EbtGlobo(n: Int, modifier: Modifier = Modifier) {
    Box(
        modifier.heightIn(min = 22.dp).widthIn(min = 22.dp).background(Color(0xFFD92D3A), CircleShape).padding(horizontal = 6.dp)
            .semantics { contentDescription = if (n == 1) "1 sin leer" else "$n sin leer" },
        contentAlignment = Alignment.Center,
    ) { Text(if (n > 99) "99+" else "$n", style = MaterialTheme.typography.labelSmall, color = Color.White, fontWeight = FontWeight.Bold) }
}

/** Hoy la hora; antes, el dia. */
private fun cuando(iso: String?): String? {
    val i = parseInstant(iso) ?: return null
    return if (diaEnMexico(i) == diaEnMexico(Instant.now())) formatTime(iso) else diaRelativo(i)
}

@Composable
fun EventHiloScreen(eventId: String, hiloId: String, onBack: () -> Unit) {
    val repo = remember { MensajesRepository() }
    val scope = rememberCoroutineScope()
    var hilo by remember(hiloId) { mutableStateOf<HiloAbierto?>(null) }
    var carga by remember(hiloId) { mutableStateOf(LoadState()) }
    var texto by rememberSaveable(hiloId) { mutableStateOf("") }
    var enviando by remember { mutableStateOf(false) }
    var fallo by remember { mutableStateOf<String?>(null) }
    val lista = rememberLazyListState()

    suspend fun pedir() {
        try {
            hilo = repo.hilo(eventId, hiloId)
            carga = LoadState.Idle
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            carga = e.toLoadState()
        }
    }
    CadaRato(hiloId, 6_000) { if (!enviando) pedir() }

    val enviar: () -> Unit = {
        val t = texto.trim()
        if (t.isNotEmpty() && !enviando) {
            enviando = true
            fallo = null
            scope.launch {
                try {
                    val m = repo.escribir(eventId, hiloId, t)
                    hilo = hilo?.let { h -> if (h.mensajes.any { it.id == m.id }) h else h.copy(mensajes = h.mensajes + m) }
                    texto = ""
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    // El texto se queda escrito para volver a mandarlo.
                    fallo = e.toUserMessage("No se envió. Inténtalo otra vez.")
                } finally {
                    enviando = false
                }
            }
        }
    }

    val h = hilo
    EbtModuleScaffold(
        title = h?.titulo ?: "Mensajes",
        context = h?.audiencia,
        onBack = onBack,
        topExtra = { ConsoleSyncBar() },
        bottomBar = {
            if (h != null) Column(
                Modifier.fillMaxWidth().background(EbtColors.Ink).lineaArriba().windowInsetsPadding(WindowInsets.navigationBars.union(WindowInsets.ime))
                    .padding(horizontal = 12.dp, vertical = 9.dp),
            ) {
                fallo?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger, modifier = Modifier.padding(start = 8.dp, bottom = 6.dp)) }
                if (h.escribe) Redactar(texto, { texto = it }, enviando, enviar)
                else Row(Modifier.fillMaxWidth().padding(8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Outlined.Lock, contentDescription = null, tint = EbtColors.Muted, modifier = Modifier.size(18.dp))
                    Text(if (h.cerrado) "Este tema ya se cerró." else "Aquí solo se leen los avisos.", style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
                }
            }
        },
    ) { padding ->
        ConsoleStateHost(carga, h != null, "esta conversación", { scope.launch { pedir() } }, Modifier.padding(padding)) {
            Box(Modifier.padding(padding).fillMaxSize().background(EbtColors.Ink)) {
                val mensajes = h?.mensajes.orEmpty()
                // La lista crece desde abajo: el mensaje nuevo siempre queda junto al teclado.
                LazyColumn(
                    Modifier.fillMaxSize().columna(), state = lista, reverseLayout = true,
                    contentPadding = PaddingValues(horizontal = EbtDimens.Gutter, vertical = 14.dp),
                ) {
                    items(mensajes.indices.reversed().toList(), key = { mensajes[it].id }) { i ->
                        val m = mensajes[i]
                        val antes = mensajes.getOrNull(i - 1)
                        val dia = parseInstant(m.fecha)?.let(::diaEnMexico)
                        val otroDia = dia != antes?.let { parseInstant(it.fecha) }?.let(::diaEnMexico)
                        Column(Modifier.fillMaxWidth()) {
                            if (otroDia) parseInstant(m.fecha)?.let {
                                Text(
                                    diaRelativo(it).replaceFirstChar(Char::uppercase), style = MaterialTheme.typography.labelMedium, color = EbtColors.Muted,
                                    modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = 14.dp, bottom = 6.dp),
                                )
                            }
                            Globo(m, conNombre = !m.mio && (otroDia || antes?.autor != m.autor))
                        }
                    }
                }
                if (h != null && mensajes.isEmpty()) EbtEmpty(
                    "Todavía no hay mensajes", if (h.escribe) "Escribe el primero. ${h.audiencia}." else "Los avisos del evento salen aquí.",
                    modifier = Modifier.align(Alignment.Center), art = R.drawable.mod_chat,
                )
            }
        }
    }
    LaunchedEffect(h?.mensajes?.lastOrNull()?.id) { if (h != null && lista.firstVisibleItemIndex <= 2) lista.animateScrollToItem(0) }
}

@Composable
private fun Globo(m: MensajeEvento, conNombre: Boolean) {
    Column(Modifier.fillMaxWidth().padding(top = if (conNombre) 12.dp else 3.dp), horizontalAlignment = if (m.mio) Alignment.End else Alignment.Start) {
        if (conNombre) Row(Modifier.padding(start = 6.dp, bottom = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(m.autor, style = MaterialTheme.typography.labelLarge, color = EbtColors.Paper)
            if (m.puesto.isNotBlank()) Text(m.puesto, style = MaterialTheme.typography.labelMedium, color = EbtColors.Muted)
        }
        val forma = if (m.mio) RoundedCornerShape(20.dp, 20.dp, 6.dp, 20.dp) else RoundedCornerShape(20.dp, 20.dp, 20.dp, 6.dp)
        val fondo = when { m.mio -> Modifier.background(EbtColors.Cta, forma); m.nota -> Modifier.background(EbtColors.Warning.copy(alpha = 0.16f), forma); else -> Modifier.background(EbtColors.SurfaceHigh, forma) }
        Column(Modifier.widthIn(max = 300.dp).then(fondo).padding(horizontal = 14.dp, vertical = 9.dp)) {
            if (m.nota) Text("Nota interna", style = MaterialTheme.typography.labelSmall, color = if (m.mio) Color.White else EbtColors.Warning)
            Text(m.texto, style = MaterialTheme.typography.bodyLarge, color = if (m.mio) Color.White else EbtColors.Paper)
            formatTime(m.fecha)?.let {
                Text(it, style = MaterialTheme.typography.labelSmall, color = if (m.mio) Color.White.copy(alpha = 0.88f) else EbtColors.Muted, modifier = Modifier.align(Alignment.End).padding(top = 2.dp))
            }
        }
    }
}

@Composable
private fun Redactar(texto: String, onTexto: (String) -> Unit, enviando: Boolean, onEnviar: () -> Unit) {
    val puede = texto.isNotBlank() && !enviando
    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        BasicTextField(
            value = texto, onValueChange = { onTexto(it.take(4000)) },
            modifier = Modifier.weight(1f).semantics { contentDescription = "Escribe un mensaje" },
            textStyle = MaterialTheme.typography.bodyLarge.copy(color = EbtColors.Paper), cursorBrush = SolidColor(EbtColors.Paper), maxLines = 5,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            decorationBox = { campo ->
                Box(Modifier.background(EbtColors.SurfaceHigh, RoundedCornerShape(24.dp)).heightIn(min = 48.dp).padding(horizontal = 18.dp, vertical = 12.dp), contentAlignment = Alignment.CenterStart) {
                    if (texto.isEmpty()) Text("Escribe un mensaje", style = MaterialTheme.typography.bodyLarge, color = EbtColors.Muted)
                    campo()
                }
            },
        )
        Box(
            Modifier.size(48.dp).clip(CircleShape).then(if (puede) Modifier.background(EbtColors.Cta) else Modifier.background(EbtColors.SurfaceHigh))
                .clickable(enabled = puede, role = Role.Button, onClick = onEnviar).semantics { contentDescription = "Enviar" },
            contentAlignment = Alignment.Center,
        ) { Icon(Icons.AutoMirrored.Outlined.Send, contentDescription = null, tint = if (puede) Color.White else EbtColors.Faint, modifier = Modifier.size(22.dp)) }
    }
}
