package mx.experiencebt.mobile.ui.platform

import androidx.compose.ui.platform.LocalContext
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.core.session.AuthRepository
import android.app.Application
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.RotateLeft
import androidx.compose.material.icons.outlined.RotateRight
import androidx.compose.material.icons.outlined.ZoomIn
import androidx.compose.material.icons.outlined.ZoomOut
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.components.LocalAncho
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import org.json.JSONArray
import org.json.JSONObject
import java.text.Collator
import java.text.Normalizer
import java.text.NumberFormat
import java.util.Locale

private val MX: Locale = Locale.forLanguageTag("es-MX")
private fun miles(n: Int): String = NumberFormat.getIntegerInstance(MX).format(n)

/** Un recinto del catalogo (`admin/platform/venue-catalog`). */
data class VenueRow(val id: String, val name: String, val place: String, val capacity: Int) {
    private val buscable = plano("$name $place")

    fun matches(query: String): Boolean = plano(query).split(' ').all { it in buscable }

    private companion object {
        val ACENTOS = Regex("\\p{Mn}+")
        fun plano(s: String) = Normalizer.normalize(s.trim(), Normalizer.Form.NFD).replace(ACENTOS, "").lowercase()
    }
}

data class VenueZone(val id: String, val name: String, val kind: String, val capacity: Int, val color: String) {
    val detalle: String? get() = when (kind) { "standing" -> "De pie"; "tables" -> "Mesas"; else -> null }
}

class VenueDetail(
    val venue: VenueRow,
    val zones: List<VenueZone>,
    val plano: PlanoRecinto,
    /** Lo que recibe la escena; null si este recinto todavia no tiene 3D. */
    val escena: EscenaRecinto?,
)

private fun venueRow(o: JSONObject): VenueRow? {
    // «Cholula, Puebla»; sin repetir y sin los «Sin ciudad» que venian de origen.
    val lugar = listOf("city", "state").mapNotNull(o::texto)
        .filter { it.lowercase() !in setOf("sin ciudad", "sin estado") }
        .map { t -> t.replaceFirstChar { it.uppercase() } }.distinct().joinToString(", ")
    return VenueRow(o.texto("id") ?: return null, o.texto("name") ?: return null, lugar, o.optInt("totalCapacity"))
}

internal fun parseVenues(json: String): List<VenueRow> {
    val orden = Collator.getInstance(MX)
    return JSONArray(json).objetos().mapNotNull(::venueRow).sortedWith { a, b -> orden.compare(a.name, b.name) }
}

internal fun parseVenueDetail(json: String): VenueDetail {
    val o = JSONObject(json)
    val venue = o.optJSONObject("venue")?.let(::venueRow) ?: error("El recinto llegó incompleto.")
    return VenueDetail(
        venue = venue,
        zones = o.optJSONArray("zones").objetos().mapNotNull { z ->
            VenueZone(z.texto("slug") ?: return@mapNotNull null, z.texto("name") ?: return@mapNotNull null, z.texto("kind").orEmpty(), z.optInt("capacity"), z.texto("color").orEmpty())
        },
        plano = PlanoRecinto.de(o.optJSONObject("mapData") ?: JSONObject()),
        escena = o.optJSONObject("vista3D")?.optJSONObject("mapData")?.let { EscenaRecinto.de(it, venue.name) },
    )
}

// ------------------------------------------------------------------- lista

data class PlatformVenuesUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val venues: List<VenueRow> = emptyList(),
    val error: Throwable? = null,
)

class PlatformVenuesViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformVenuesUiState())
    val state: StateFlow<PlatformVenuesUiState> = _state
    private var started = false

    fun load(force: Boolean = false) {
        if (started && !force) return
        started = true
        if (_state.value.venues.isEmpty()) Memoria.leer<List<VenueRow>>("recintos")?.let { v -> _state.update { it.copy(venues = v) } }
        _state.update { it.copy(loading = it.venues.isEmpty(), refreshing = force && it.venues.isNotEmpty(), error = null) }
        viewModelScope.launch {
            val r = attempt { repo.venues() }
            r.getOrNull()?.let { Memoria.guardar("recintos", it) }
            _state.update { PlatformVenuesUiState(loading = false, venues = r.getOrNull() ?: it.venues, error = r.exceptionOrNull()) }
        }
    }
}

/** Recintos del catalogo: los que se eligen al crear un evento. */
@Composable
fun PlatformVenuesScreen(onOpenVenue: (VenueRow) -> Unit, onBack: () -> Unit) {
    val vm: PlatformVenuesViewModel = viewModel()
    val state by vm.state.collectAsState()
    var query by rememberSaveable { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.load() }
    val context = LocalContext.current
    val boot by remember(context) { AuthRepository.get(context) }.bootstrap.collectAsState()
    // La cara de un recinto es la del evento que lo ocupa; el catalogo no trae foto.
    val fotos = remember(boot) { boot?.events.orEmpty().filter { it.image != null }.mapNotNull { e -> e.venue?.name?.let { it to e.image } }.toMap() }
    val filtered = remember(state.venues, query) { state.venues.filter { it.matches(query) } }
    val failure = state.error
    val retry = { vm.load(force = true) }

    EbtModuleScaffold(title = "Recintos", showBack = true, onBack = onBack) { padding ->
        when {
            state.venues.isEmpty() && state.loading -> EbtLoading("Cargando recintos…", Modifier.padding(padding))
            state.venues.isEmpty() && failure != null -> PlatformFailure(failure, "los recintos", retry, Modifier.padding(padding))
            state.venues.isEmpty() -> EbtEmpty("Aún no hay recintos", "Aparecerán aquí cuando se carguen.", "Reintentar", retry, Modifier.padding(padding))
            else -> EbtScreen(isRefreshing = state.refreshing, onRefresh = retry) {
                LazyColumn(Modifier.padding(padding).columna(), contentPadding = PaddingValues(bottom = 32.dp)) {
                    item {
                        EbtTextField(
                            value = query, onValueChange = { query = it }, label = "Nombre o ciudad",
                            modifier = Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                        )
                    }
                    item {
                        EbtEyebrow(
                            if (filtered.size == 1) "1 recinto" else "${filtered.size} recintos",
                            Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                        )
                    }
                    if (filtered.isEmpty()) {
                        item { EbtEmpty("Ningún recinto coincide", "Prueba con otra palabra o con la ciudad.", "Limpiar", { query = "" }) }
                    }
                    items(filtered, key = { it.id }) { v ->
                        RenglonHito(fotos[v.name], v.name, v.place.ifBlank { null }, miles(v.capacity), "lugares", { onOpenVenue(v) })
                    }
                }
            }
        }
    }
}

// ----------------------------------------------------------------- detalle

data class VenueDetailUiState(val detail: VenueDetail? = null, val error: Throwable? = null, val armando: Boolean = false, val aviso: String? = null)

class VenueDetailViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(VenueDetailUiState())
    val state: StateFlow<VenueDetailUiState> = _state

    fun load(id: String) {
        _state.update { it.copy(detail = it.detail ?: Memoria.leer("recinto:$id"), error = null) }
        viewModelScope.launch {
            val r = attempt { repo.venue(id) }
            r.getOrNull()?.let { Memoria.guardar("recinto:$id", it) }
            _state.update { it.copy(detail = r.getOrNull() ?: it.detail, error = r.exceptionOrNull()) }
        }
    }

    /** Lo mismo que escribir «Hazme este mapa en 3D realista» en el panel. */
    fun armar3D(id: String) {
        if (_state.value.armando) return
        _state.update { it.copy(armando = true, aviso = null) }
        viewModelScope.launch {
            val r = attempt { repo.buildVenue3D(id) }
            val nuevo = r.getOrNull()
            _state.update {
                it.copy(
                    detail = nuevo ?: it.detail, armando = false,
                    aviso = r.exceptionOrNull()?.toUserMessage() ?: if (nuevo?.escena == null) "Este plano todavía no alcanza para armar el 3D." else null,
                )
            }
        }
    }
}

/**
 * Un recinto con su 3D dentro de la app: se gira, se acerca y se prueba la vista
 * desde cada zona. La escena queda fija arriba; si estuviera en la lista, girar el
 * recinto moveria la pantalla.
 */
@Composable
fun PlatformVenueDetailScreen(venueId: String, nombre: String, onBack: () -> Unit) {
    val vm: VenueDetailViewModel = viewModel()
    val state by vm.state.collectAsState()
    val mando = remember { MandoRecinto() }
    var en3D by rememberSaveable { mutableStateOf(true) }
    var zona by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(venueId) { if (vm.state.value.detail == null) vm.load(venueId) }

    val detail = state.detail
    val failure = state.error
    val mirar: (String?) -> Unit = { id ->
        zona = id
        if (en3D) mando.ver(id) else { mando.estado = MandoRecinto.Estado.Cargando; zona = null; en3D = true }
    }

    EbtModuleScaffold(
        title = detail?.venue?.name ?: nombre.ifBlank { "Recinto" },
        showBack = true, onBack = onBack,
    ) { padding ->
        when {
            detail == null && failure != null -> PlatformFailure(failure, "este recinto", { vm.load(venueId) }, Modifier.padding(padding))
            detail == null -> EbtLoading("Abriendo el recinto…", Modifier.padding(padding))
            LocalAncho.current.doble -> Row(Modifier.padding(padding).fillMaxSize()) {
                Visor(detail, mando, en3D, { zona = it }, Modifier.weight(1f).fillMaxHeight())
                Datos(detail, state, mando, en3D, zona, mirar, { en3D = false }, { vm.armar3D(venueId) }, Modifier.width(360.dp).fillMaxHeight())
            }
            else -> BoxWithConstraints(Modifier.padding(padding).fillMaxSize()) {
                val alto = maxOf(240.dp, maxHeight * 0.52f)
                Column {
                    Visor(detail, mando, en3D, { zona = it }, Modifier.fillMaxWidth().height(alto))
                    Datos(detail, state, mando, en3D, zona, mirar, { en3D = false }, { vm.armar3D(venueId) }, Modifier.weight(1f).fillMaxWidth())
                }
            }
        }
    }
}

@Composable
private fun Visor(detail: VenueDetail, mando: MandoRecinto, en3D: Boolean, onZona: (String) -> Unit, modifier: Modifier) {
    val escena = detail.escena
    Box(modifier.background(EbtColors.Surface).clipToBounds()) {
        if (en3D && escena != null && mando.estado != MandoRecinto.Estado.Falla) {
            Recinto3DVista(escena, mando, onZona, Modifier.fillMaxSize().semantics { contentDescription = "${detail.venue.name} en 3D" })
            if (mando.estado == MandoRecinto.Estado.Cargando) {
                EbtLoading("Armando el recinto en 3D…", Modifier.background(EbtColors.Ink))
            } else {
                Row(Modifier.align(Alignment.BottomEnd).padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Boton(Icons.Outlined.RotateLeft, "Girar a la izquierda") { mando.girar(-1) }
                    Boton(Icons.Outlined.RotateRight, "Girar a la derecha") { mando.girar(1) }
                    Boton(Icons.Outlined.ZoomIn, "Acercar") { mando.acercar(0.75) }
                    Boton(Icons.Outlined.ZoomOut, "Alejar") { mando.acercar(1.33) }
                }
            }
        } else {
            PlanoRecintoVista(detail.plano, Modifier.fillMaxSize().padding(EbtDimens.Gutter).semantics { contentDescription = "Plano de ${detail.venue.name}" })
        }
    }
}

@Composable
private fun Boton(icono: ImageVector, texto: String, accion: () -> Unit) {
    IconButton(onClick = accion, modifier = Modifier.size(48.dp).background(Color.Black.copy(alpha = 0.62f), CircleShape)) {
        Icon(icono, contentDescription = texto, tint = Color.White)
    }
}

@Composable
private fun Datos(
    detail: VenueDetail,
    state: VenueDetailUiState,
    mando: MandoRecinto,
    en3D: Boolean,
    zona: String?,
    mirar: (String?) -> Unit,
    verPlano: () -> Unit,
    armar: () -> Unit,
    modifier: Modifier,
) {
    val escena = detail.escena
    Column(modifier.verticalScroll(rememberScrollState()).padding(vertical = EbtDimens.Gutter), verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
        Text(
            "${miles(detail.venue.capacity)} lugares", style = MaterialTheme.typography.headlineSmall, color = EbtColors.Paper,
            modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
        )
        when {
            escena == null -> EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                EbtSectionHeader("Todavía no tiene 3D", "Se arma solo a partir de su plano.")
                Spacer(Modifier.height(EbtDimens.Gap))
                EbtPrimaryButton("Armar en 3D", armar, Modifier.fillMaxWidth(), loading = state.armando)
            }
            mando.estado == MandoRecinto.Estado.Falla -> Nota("Este equipo no pudo abrir el 3D. Te mostramos el plano.")
            // Plano, recinto completo o la vista desde una zona.
            else -> Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = EbtDimens.Gutter),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                EbtFilterChip("Todo el recinto", en3D && zona == null, { mirar(null) })
                escena.zonas.forEach { z -> EbtFilterChip(z.nombre, en3D && zona == z.id, { mirar(z.id) }) }
                EbtFilterChip("Plano", !en3D, verPlano)
            }
        }
        state.aviso?.let { Nota(it) }
        if (detail.zones.isNotEmpty()) {
            EbtSectionHeader("Zonas", modifier = Modifier.padding(horizontal = EbtDimens.Gutter))
            EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter), padding = 0.dp) {
                detail.zones.forEachIndexed { i, z ->
                    if (i > 0) EbtDivider(Modifier.padding(start = 24.dp))
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(vertical = 6.dp).semantics(mergeDescendants = true) { },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(Modifier.size(12.dp).background(PlanoRecinto.color(z.color), CircleShape))
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(z.name, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper)
                            z.detalle?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted) }
                        }
                        Text(miles(z.capacity), style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper)
                    }
                }
            }
        }
    }
}

@Composable
private fun Nota(texto: String) {
    Text(texto, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted, modifier = Modifier.padding(horizontal = EbtDimens.Gutter))
}
