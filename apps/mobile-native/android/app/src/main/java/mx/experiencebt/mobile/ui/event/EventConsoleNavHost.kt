package mx.experiencebt.mobile.ui.event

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
import mx.experiencebt.mobile.catalog.ModuleCatalog
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.theme.EbtDimens

/**
 * Consola de un evento. ESQUELETO INICIAL: el agente de consola de evento lo
 * sustituye entero por el NavHost anidado con todos los modulos. Solo existe
 * para que el grafo raiz compile antes de esa sustitucion.
 */
@Composable
fun EventConsoleNavHost(
    eventId: String,
    initialModule: String?,
    onOpenAccess: () -> Unit,
    onOpenPos: () -> Unit,
    onExit: () -> Unit,
) {
    val context = LocalContext.current
    val repo = remember(context) { AuthRepository.get(context) }
    val boot by repo.bootstrap.collectAsState()
    val event = boot?.events?.firstOrNull { it.id == eventId }
    EbtModuleScaffold(title = event?.title ?: "Evento", context = event?.organization?.name, onBack = onExit, onHome = onExit) { padding ->
        if (event == null || boot == null) {
            EbtEmpty("Evento no disponible", "No está entre los eventos que puedes ver.", "Volver", onExit)
        } else {
            val groups = ModuleCatalog.eventModules(event, boot!!.isPlatformOperator)
            LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(bottom = 24.dp)) {
                groups.forEach { g ->
                    item { EbtEyebrow(g.label, Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
                    items(g.modules, key = { it.key }) { m ->
                        EbtRow(m.label, m.blurb, icon = m.icon, onClick = {
                            when (m.key) { "scan" -> onOpenAccess(); "pos" -> onOpenPos(); else -> Unit }
                        })
                    }
                }
            }
        }
    }
}
