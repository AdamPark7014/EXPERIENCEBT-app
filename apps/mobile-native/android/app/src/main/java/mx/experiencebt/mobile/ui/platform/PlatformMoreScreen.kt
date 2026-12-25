package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.EbtVerPublico
import mx.experiencebt.mobile.ui.components.EbtDivider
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
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.catalog.ModuleDef
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.components.columna

/** Los modulos que no cupieron en la barra de abajo, en el mismo orden. La cuenta va en el circulo de arriba. */
@Composable
fun PlatformMoreScreen(modulos: List<ModuleDef>, onOpen: (String) -> Unit, onBack: () -> Unit) {
    EbtModuleScaffold(title = "Más", context = "Los demás módulos", showBack = true, onBack = onBack) { padding ->
        EbtScreen {
            LazyColumn(Modifier.padding(padding).columna(), contentPadding = PaddingValues(top = EbtDimens.GapSmall, bottom = 32.dp)) {
                item {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter), padding = 0.dp) {
                        modulos.forEachIndexed { i, module ->
                            if (i > 0) EbtDivider(Modifier.padding(start = 72.dp))
                            EbtRow(title = module.label, subtitle = module.blurb, art = module.icon, onClick = { onOpen(module.key) })
                        }
                    }
                }
            }
        }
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

    EbtModuleScaffold(title = "Tu cuenta", context = boot?.user?.displayName, showBack = true, onBack = onBack) { padding ->
        EbtScreen {
            LazyColumn(Modifier.padding(padding).columna(), contentPadding = PaddingValues(bottom = 32.dp)) {
                if (orgs.isNotEmpty()) {
                    item {
                        Spacer(Modifier.height(EbtDimens.Gap))
                        PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                        Spacer(Modifier.height(EbtDimens.Gap))
                    }
                }
                item {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Tu sesión", boot?.user?.email)
                        Spacer(Modifier.height(EbtDimens.GapSmall))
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
