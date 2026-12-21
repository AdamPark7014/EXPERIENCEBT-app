package mx.experiencebt.mobile.ui.event

import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.EventHub
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.statusTone

/**
 * Ficha del evento en solo lectura.
 *
 * La API movil no expone edicion del evento (`EventsApi` solo tiene crear,
 * reprogramar, ventanas, reparto de inventario y zonas), asi que aqui no hay
 * botones de guardar: hay datos y los atajos a los modulos que SI escriben.
 */

data class SettingsUiState(
    val load: LoadState = LoadState(),
    val hub: EventHub? = null,
)

class EventSettingsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(SettingsUiState())
    val state: StateFlow<SettingsUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(eventId: String) {
        if (bound == eventId) return
        bound = eventId
        load(eventId, initial = true)
    }

    fun refresh(eventId: String) = load(eventId, initial = false)

    private fun load(eventId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial)) }
        viewModelScope.launch {
            try {
                val hub = repo.hub(eventId)
                _state.update { it.copy(load = LoadState.Idle, hub = hub) }
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState()) }
            }
        }
    }
}

@Composable
fun EventSettingsScreen(
    event: EventCard,
    padding: PaddingValues,
    visibleModules: Set<String>,
    onOpenModule: (String) -> Unit,
) {
    val vm: EventSettingsViewModel = viewModel()
    val ui by vm.state.collectAsState()

    LaunchedEffect(event.id) { vm.bind(event.id) }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.hub != null,
        what = "la configuración de este evento",
        onRetry = { vm.refresh(event.id) },
        modifier = Modifier.padding(padding),
    ) {
        val e = ui.hub?.event.orEmpty()
        val inventory = ui.hub?.inventory.orEmpty()
        val currency = JsonMaps.str(e, "currency").ifBlank { "MXN" }
        val status = JsonMaps.str(e, "status").ifBlank { event.status }

        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(event.id) }) {
            LazyColumn(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
            ) {
                item(key = "identidad") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader(
                            JsonMaps.str(e, "title").ifBlank { event.title },
                            JsonMaps.str(e, "slug").ifBlank { event.slug },
                            trailing = { EbtChip(eventStatusLabel(status), statusTone(status)) },
                        )
                        val description = JsonMaps.str(e, "description")
                        if (description.isNotBlank()) DataRow("Descripción", description)
                        DataRow("Categoría", prettify(JsonMaps.str(e, "category")))
                        val genre = JsonMaps.str(e, "genre")
                        if (genre.isNotBlank()) DataRow("Género", genre)
                        val rating = JsonMaps.str(e, "rating")
                        if (rating.isNotBlank()) DataRow("Clasificación", rating)
                        val externalId = JsonMaps.str(e, "externalId")
                        if (externalId.isNotBlank()) DataRow("Id externo", externalId)
                    }
                }

                item(key = "recinto") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Recinto y fechas")
                        DataRow(
                            "Recinto",
                            JsonMaps.str(JsonMaps.map(e, "venue"), "name")
                                .ifBlank { event.venue?.name.orEmpty() }
                                .ifBlank { "Sin recinto" },
                        )
                        DataRow("Inicio", formatEventDate(JsonMaps.str(e, "startsAt")) ?: "Sin definir")
                        DataRow("Fin", formatEventDate(JsonMaps.str(e, "endsAt")) ?: "Sin definir")
                        DataRow("Zona horaria", mx.experiencebt.mobile.ui.util.timeZoneLabel(JsonMaps.str(e, "timezone")))
                        val published = formatEventDate(JsonMaps.str(e, "publishedAt"))
                        if (published != null) DataRow("Publicado", published)
                        val cancelled = formatEventDate(JsonMaps.str(e, "cancelledAt"))
                        if (cancelled != null) DataRow("Cancelado", cancelled)
                    }
                }

                item(key = "aforo") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Aforo y precios")
                        DataRow(
                            "Capacidad total",
                            formatInt(JsonMaps.int(e, "totalCapacity") ?: JsonMaps.int(inventory, "total")),
                        )
                        val holdable = JsonMaps.int(e, "holdableCapacity")
                        if (holdable != null) DataRow("Capacidad apartable", formatInt(holdable))
                        DataRow("Precio mínimo", formatMoney(JsonMaps.num(e, "minPrice"), currency))
                        DataRow("Precio máximo", formatMoney(JsonMaps.num(e, "maxPrice"), currency))
                        DataRow("Moneda", currency)
                    }
                }

                item(key = "politicas") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Políticas")
                        DataRow("Reventa permitida", yesNo(JsonMaps.bool(e, "allowResale")))
                        DataRow("Transferencias", yesNo(JsonMaps.bool(e, "transferAllowed")))
                        DataRow("Reembolsable", yesNo(JsonMaps.bool(e, "refundable")))
                        DataRow("Boleto intransferible", yesNo(JsonMaps.bool(e, "nonTransferable")))
                        val hold = JsonMaps.int(e, "holdExpiration")
                        if (hold != null) DataRow("Apartado expira en", "${hold / 60} minutos")
                        DataRow("Precio dinámico", yesNo(JsonMaps.bool(e, "enableDynamic")))
                    }
                }

                item(key = "atajos") {
                    val links = buildList {
                        if (visibleModules.contains("schedule")) add("schedule" to "Fechas y funciones")
                        if (visibleModules.contains("channels")) add("channels" to "Canales e inventario")
                        if (visibleModules.contains("zones")) add("zones" to "Zonas de acceso")
                        if (visibleModules.contains("domains")) add("domains" to "Dominios")
                    }
                    if (links.isNotEmpty()) {
                        Column(
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                            verticalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                        ) {
                            EbtSectionHeader("Lo que sí se puede cambiar desde la app")
                            links.forEach { (key, label) ->
                                EbtSecondaryButton(label, { onOpenModule(key) }, Modifier.fillMaxWidth())
                            }
                        }
                    }
                }

                item(key = "nota") {
                    ConsoleNote(
                        "Nombre, imágenes, precios, categoría y políticas se editan en la consola web: la API móvil no expone un endpoint para modificar el evento.",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }
            }
        }
    }
}

private fun yesNo(value: Boolean?): String = when (value) {
    true -> "Sí"
    false -> "No"
    null -> "Sin definir"
}

private fun prettify(raw: String): String =
    if (raw.isBlank()) "Sin definir"
    else raw.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
