package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.EbtVerPublico
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.Row
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtAvatar
import mx.experiencebt.mobile.ui.components.EbtMark
import mx.experiencebt.mobile.ui.components.EbtTalon
import mx.experiencebt.mobile.ui.util.roleName
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.components.columna

/** Quien entro, con que cliente trabaja y la salida. */
@Composable
fun PlatformAccountScreen(onBack: () -> Unit, onLogout: () -> Unit) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val orgs by PlatformScope.orgs.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()

    EbtModuleScaffold(title = "Tu cuenta", showBack = true, onBack = onBack) { padding ->
        EbtScreen {
            LazyColumn(Modifier.padding(padding).columna(), contentPadding = PaddingValues(bottom = 32.dp)) {
                item {
                    val nombre = boot?.user?.displayName.orEmpty()
                    // Su credencial: quien es y con que permiso entro.
                    EbtTalon(
                        Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.Gap),
                        pie = {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(roleName(boot?.user?.role), style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                                EbtMark(36.dp)
                            }
                        },
                    ) {
                        EbtAvatar(nombre, lado = 72.dp)
                        Text(nombre.ifBlank { "Tu sesión" }, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.padding(top = 16.dp))
                        boot?.user?.email?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.82f)) }
                    }
                }
                item {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        PlatformField("Organización", boot?.organization?.name ?: "Opera toda la plataforma")
                        PlatformField("Cliente activo", orgs.firstOrNull { it.id == orgId }?.name ?: "Todos")
                        PlatformField("Versión del sistema", boot?.app?.apiVersion)
                        Spacer(Modifier.height(EbtDimens.Gap))
                        EbtVerPublico()
                        CambiarContrasena(Modifier.fillMaxWidth().padding(top = EbtDimens.GapSmall))
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        EbtDangerButton("Cerrar sesión", onLogout, Modifier.fillMaxWidth())
                    }
                }
            }
        }
    }
}
