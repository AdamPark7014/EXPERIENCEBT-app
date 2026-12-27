package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.EbtVerPublico
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import mx.experiencebt.mobile.ui.theme.EbtColors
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
import mx.experiencebt.mobile.catalog.ModuleDef
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtAvatar
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.components.columna

/** Los modulos que no cupieron en la barra de abajo, en el mismo orden. La cuenta va en el circulo de arriba. */
@Composable
fun PlatformMoreScreen(modulos: List<ModuleDef>, onOpen: (String) -> Unit, onBack: () -> Unit) {
    EbtModuleScaffold(title = "Más", showBack = true, onBack = onBack) { padding ->
        EbtScreen {
            LazyColumn(Modifier.padding(padding).columna(), contentPadding = PaddingValues(top = EbtDimens.GapSmall, bottom = 32.dp)) {
                items(modulos.chunked(3), key = { it.first().key }) { renglon ->
                    Row(Modifier.fillMaxWidth().padding(horizontal = EbtDimens.GapSmall)) {
                        renglon.forEach { Lanzador(it, Modifier.weight(1f)) { onOpen(it.key) } }
                        repeat(3 - renglon.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Lanzador(modulo: ModuleDef, modifier: Modifier, onClick: () -> Unit) {
    Column(
        modifier.clip(RoundedCornerShape(EbtDimens.Radius)).clickable(role = Role.Button, onClick = onClick).padding(vertical = 14.dp, horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        modulo.art?.let { Image(painterResource(it), contentDescription = null, modifier = Modifier.size(60.dp)) }
        Text(modulo.label, style = MaterialTheme.typography.labelMedium, color = EbtColors.Paper, textAlign = TextAlign.Center, maxLines = 2, modifier = Modifier.padding(top = 8.dp))
    }
}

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
                    Row(Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.Gap), verticalAlignment = Alignment.CenterVertically) {
                        EbtAvatar(nombre, lado = 76.dp)
                        Column(Modifier.padding(start = EbtDimens.Gutter)) {
                            Text(nombre.ifBlank { "Tu sesión" }, style = MaterialTheme.typography.headlineMedium, color = EbtColors.Paper)
                            boot?.user?.email?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted) }
                        }
                    }
                }
                item {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        PlatformField("Rol", mx.experiencebt.mobile.ui.util.roleName(boot?.user?.role))
                        PlatformField("Organización", boot?.organization?.name ?: "Opera toda la plataforma")
                        PlatformField("Cliente activo", orgs.firstOrNull { it.id == orgId }?.name ?: "Todos")
                        PlatformField("Versión del sistema", boot?.app?.apiVersion)
                        Spacer(Modifier.height(EbtDimens.Gap))
                        EbtVerPublico()
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        EbtDangerButton("Cerrar sesión", onLogout, Modifier.fillMaxWidth())
                    }
                }
            }
        }
    }
}
