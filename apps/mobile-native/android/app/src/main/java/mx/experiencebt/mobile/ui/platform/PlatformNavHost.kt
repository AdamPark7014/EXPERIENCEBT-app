package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatEventDate

/**
 * Consola de plataforma. ESQUELETO INICIAL: el agente de plataforma lo
 * sustituye entero (dashboard, clientes, eventos, ordenes, liquidaciones,
 * reportes, auditoria). Solo existe para que el grafo raiz compile.
 */
@Composable
fun PlatformNavHost(onOpenEvent: (String) -> Unit, onExit: () -> Unit, onLogout: () -> Unit) {
    val context = LocalContext.current
    val repo = remember(context) { AuthRepository.get(context) }
    val boot by repo.bootstrap.collectAsState()
    EbtModuleScaffold(title = "Plataforma", context = "ExperienceBT", onBack = onExit) { padding ->
        val events = boot?.events.orEmpty()
        LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(bottom = 24.dp)) {
            item { EbtEyebrow("Eventos · ${events.size}", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
            items(events, key = { it.id }) { ev ->
                EbtRow(ev.title, listOfNotNull(formatEventDate(ev.startsAt), ev.organization.name).joinToString(" · "), onClick = { onOpenEvent(ev.id) })
            }
        }
    }
}
