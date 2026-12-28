package mx.experiencebt.mobile.ui.hub

import androidx.compose.foundation.clickable
import androidx.compose.ui.semantics.Role
import mx.experiencebt.mobile.ui.components.EbtIconos
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import mx.experiencebt.mobile.ui.components.EbtPortada
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Logout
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.EbtVerPublicoIcono
import mx.experiencebt.mobile.access.Surface
import mx.experiencebt.mobile.access.SurfaceResolver
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtMark
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.parseInstant
import java.time.Instant
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.eventTone
import mx.experiencebt.mobile.ui.components.EbtTablero

/**
 * Aterrizaje tras el login para quien tiene mas de un sitio a donde ir:
 * el operador de plataforma (consola + cualquier evento) y el organizador con
 * varios eventos. Un cajero o escaner de un solo evento no pasa por aqui.
 */
@Composable
fun HubScreen(
    onOpenPlatform: () -> Unit,
    onOpenEvent: (String) -> Unit,
    onOpenAccess: (String) -> Unit,
    onOpenPos: (String) -> Unit,
    onLogout: () -> Unit,
) {
    val context = LocalContext.current
    val repo = remember(context) { AuthRepository.get(context) }
    val boot by repo.bootstrap.collectAsState()
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var loading by remember { mutableStateOf(boot == null) }
    var error by remember { mutableStateOf<String?>(null) }

    fun reload() {
        loading = true; error = null
        scope.launch {
            try { repo.loadBootstrap() } catch (e: Exception) { if (boot == null) error = e.toUserMessage() }
            loading = false
        }
    }
    LaunchedEffect(Unit) { if (boot == null) reload() else repo.refreshBootstrapQuietly() }

    EbtModuleScaffold(
        title = boot?.user?.displayName ?: "ExperienceBT",
        showBack = false,
        actions = { EbtVerPublicoIcono(); IconButton(onClick = onLogout) { Icon(Icons.Outlined.Logout, contentDescription = "Cerrar sesión", tint = EbtColors.Muted) } },
    ) { padding ->
        val b = boot
        when {
            b == null && loading -> EbtLoading("Preparando tu espacio…")
            b == null && error != null -> EbtError(error!!, onRetry = ::reload)
            b == null -> EbtEmpty("Sin datos", "No se pudo cargar tu perfil.", "Reintentar", ::reload)
            else -> EbtScreen(isRefreshing = loading, onRefresh = ::reload) {
                val surfaces = SurfaceResolver.surfaces(b)
                val soloPublico = SurfaceResolver.isPublic(b)
                val events = remember(b, soloPublico) { if (soloPublico) emptyList() else porCercania(b.events) }
                EbtTablero(contentPadding = PaddingValues(bottom = 32.dp), modifier = Modifier.padding(padding), desdeTableta = true) {
                    if (b.isPlatformOperator) {
                        item(ancho = true) {
                            EbtCard(Modifier.padding(EbtDimens.Gutter), onClick = onOpenPlatform) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    EbtMark(size = 48.dp)
                                    Spacer(Modifier.width(EbtDimens.Gap))
                                    Column(Modifier.weight(1f)) {
                                        Text(Surface.PLATFORM.title, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                                        Text(Surface.PLATFORM.tagline, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                                    }
                                    Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = EbtColors.Faint)
                                }
                            }
                        }
                    }
                    if (events.isEmpty()) {
                        item(ancho = true) {
                            EbtEmpty(
                                if (soloPublico) "Esta app es para el equipo" else "Sin eventos asignados",
                                if (soloPublico) "Con tu cuenta, tus boletos están en la app ExperienceBT. Si trabajas en un evento, pide a tu encargado una cuenta de equipo."
                                else if (b.user.eventScoped) "Tu cuenta está limitada a eventos concretos y todavía no tienes ninguno. Pídele a quien administra que te asigne uno."
                                else "Tu organización aún no tiene eventos.",
                            )
                        }
                    } else {
                        item(ancho = true) {
                            EbtEyebrow(
                                if (b.isPlatformOperator) "Todos los eventos (${events.size})" else "Tus eventos (${events.size})",
                                Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp),
                            )
                        }
                        items(events, key = { it.id }) { ev ->
                            EventHubRow(ev, showOrg = b.isPlatformOperator, onOpen = { onOpenEvent(ev.id) },
                                onAccess = if (ev.can("ticket:scan") || b.isPlatformOperator) ({ onOpenAccess(ev.id) }) else null,
                                onPos = if (ev.can("order:write") || b.isPlatformOperator) ({ onOpenPos(ev.id) }) else null)
                        }
                    }
                    if (surfaces.isEmpty() && events.isEmpty() && !b.isPlatformOperator) {
                        item(ancho = true) { Spacer(Modifier.height(8.dp)); EbtSecondaryButton("Cerrar sesión", onLogout, Modifier.padding(EbtDimens.Gutter)) }
                    }
                }
            }
        }
    }
}

/** Lo que viene, de lo mas cercano a lo mas lejano; lo que ya paso, al final. */
internal fun porCercania(eventos: List<EventCard>, ahora: Instant = Instant.now()): List<EventCard> {
    val (vienen, pasaron) = eventos.partition { e -> (parseInstant(e.endsAt) ?: parseInstant(e.startsAt))?.let { !it.isBefore(ahora) } ?: true }
    return vienen.sortedBy { parseInstant(it.startsAt) ?: Instant.MAX } + pasaron.sortedByDescending { parseInstant(it.startsAt) }
}

@Composable
private fun EventHubRow(ev: EventCard, showOrg: Boolean, onOpen: () -> Unit, onAccess: (() -> Unit)?, onPos: (() -> Unit)?) {
    Column(Modifier.padding(horizontal = EbtDimens.Gutter).padding(bottom = 20.dp).clickable(role = Role.Button, onClick = onOpen)) {
        EbtPortada(
            url = ev.image,
            titulo = ev.title,
            linea = listOfNotNull(
                formatEventDate(ev.startsAt, ev.timezone),
                ev.venue?.name,
                if (showOrg) ev.organization.name else ev.station?.let { "Estación $it" },
            ).joinToString(" · "),
            estado = eventStatusLabel(ev),
            tono = eventTone(ev),
        )
        if (ev.status.equals("DRAFT", ignoreCase = true)) {
            // Un borrador ni vende ni recibe gente: lo que falta es terminarlo.
            EbtSecondaryButton("Terminar de configurar", onOpen, Modifier.fillMaxWidth().padding(top = 10.dp), icon = EbtIconos.Ajustes)
        } else if (onAccess != null || onPos != null) {
            Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (onPos != null) EbtSecondaryButton("Vender", onPos, Modifier.weight(1f), icon = EbtIconos.Taquilla)
                if (onAccess != null) EbtSecondaryButton("Escanear", onAccess, Modifier.weight(1f), icon = EbtIconos.Escanear)
            }
        }
    }
}
