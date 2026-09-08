package mx.experiencebt.mobile.ui.access

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold

/**
 * Control de acceso. ESQUELETO INICIAL: el agente de acceso lo sustituye
 * entero (escaner con camara, zonas, aforo en vivo, historial, cola offline).
 */
@Composable
fun AccessNavHost(eventId: String, onExit: () -> Unit, onLogout: () -> Unit) {
    val context = LocalContext.current
    val repo = remember(context) { AuthRepository.get(context) }
    val boot by repo.bootstrap.collectAsState()
    val event = boot?.events?.firstOrNull { it.id == eventId }
    EbtModuleScaffold(title = "Control de acceso", context = event?.title, onBack = onExit) { _ ->
        EbtEmpty("Escáner", "El módulo de escaneo se monta en esta pantalla.", "Volver", onExit)
    }
}
