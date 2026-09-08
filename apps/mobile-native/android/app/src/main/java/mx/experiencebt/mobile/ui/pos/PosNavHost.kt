package mx.experiencebt.mobile.ui.pos

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold

/**
 * Taquilla. ESQUELETO INICIAL: el agente de taquilla lo sustituye entero
 * (terminal, turno, venta, will call, corte, impresora Bluetooth).
 */
@Composable
fun PosNavHost(eventId: String, onExit: () -> Unit, onLogout: () -> Unit) {
    val context = LocalContext.current
    val repo = remember(context) { AuthRepository.get(context) }
    val boot by repo.bootstrap.collectAsState()
    val event = boot?.events?.firstOrNull { it.id == eventId }
    EbtModuleScaffold(title = "Taquilla", context = event?.title, onBack = onExit) { _ ->
        EbtEmpty("Taquilla", "El módulo de venta se monta en esta pantalla.", "Volver", onExit)
    }
}
