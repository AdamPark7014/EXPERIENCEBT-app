package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.EbtVerPublico
import mx.experiencebt.mobile.ui.components.EbtDivider
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.catalog.ModuleCatalog
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.components.LocalAncho
import mx.experiencebt.mobile.ui.components.columna

/**
 * Lo que no cabe en la barra: recintos, liquidaciones, reportes, auditoria, operadores y
 * el cierre de sesion. Las tarjetas salen del catalogo de modulos, el mismo que
 * usa el panel web, para que las dos superficies no se separen con el tiempo.
 */
@Composable
fun PlatformMoreScreen(
    onOpenVenues: () -> Unit,
    onOpenAccounting: () -> Unit,
    onOpenPayouts: () -> Unit,
    onOpenReports: () -> Unit,
    onOpenAudit: () -> Unit,
    onOpenTeam: () -> Unit,
    onBack: () -> Unit,
    onLogout: () -> Unit,
    bottomBar: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val orgs by PlatformScope.orgs.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()

    val extra = setOf("venues", "accounting", "payouts", "reports", "audit", "team")
    // Con el menu lateral esos modulos ya estan a la vista: aqui queda la cuenta.
    val grande = LocalAncho.current.grande
    val groups = if (grande) emptyList() else ModuleCatalog.platformGroups
        .map { group -> group to group.modules.filter { it.key in extra } }
        .filter { it.second.isNotEmpty() }

    EbtModuleScaffold(
        title = if (grande) "Tu cuenta" else "Más",
        context = boot?.user?.displayName,
        showBack = true,
        onBack = onBack,
        bottomBar = bottomBar,
    ) { padding ->
        EbtScreen {
            LazyColumn(Modifier.padding(padding).columna(), contentPadding = PaddingValues(bottom = 32.dp)) {
                if (orgs.isNotEmpty()) {
                    item {
                        Spacer(Modifier.height(EbtDimens.Gap))
                        PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                        Spacer(Modifier.height(EbtDimens.Gap))
                    }
                }
                groups.forEach { (group, modules) ->
                    item {
                        EbtEyebrow(group.label, Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall))
                    }
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter), padding = 0.dp) {
                            modules.forEachIndexed { i, module ->
                                if (i > 0) EbtDivider(Modifier.padding(start = 72.dp))
                                EbtRow(
                                    title = module.label,
                                    subtitle = module.blurb,
                                    art = module.icon,
                                    onClick = {
                                        when (module.key) {
                                            "venues" -> onOpenVenues()
                                            "accounting" -> onOpenAccounting()
                                            "payouts" -> onOpenPayouts()
                                            "reports" -> onOpenReports()
                                            "audit" -> onOpenAudit()
                                            "team" -> onOpenTeam()
                                        }
                                    },
                                )
                            }
                        }
                    }
                }
                item {
                    Spacer(Modifier.height(EbtDimens.Gutter))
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
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Text(
                        "Consola de plataforma de ExperienceBT.",
                        style = MaterialTheme.typography.labelSmall,
                        color = EbtColors.Faint,
                        modifier = Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 4.dp),
                    )
                }
            }
        }
    }
}
