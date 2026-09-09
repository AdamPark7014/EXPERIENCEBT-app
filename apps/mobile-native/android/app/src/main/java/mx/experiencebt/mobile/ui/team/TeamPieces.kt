package mx.experiencebt.mobile.ui.team

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import mx.experiencebt.mobile.core.model.OrgRef
import mx.experiencebt.mobile.core.model.PermissionCatalog
import mx.experiencebt.mobile.core.team.PermissionOrigin
import mx.experiencebt.mobile.core.team.PolicyDraft
import mx.experiencebt.mobile.core.team.groupedEntries
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtOffline
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone

/*
 * Piezas compartidas por las cinco pantallas de equipo. Nada de esto declara
 * color propio: todo sale de EbtColors / EbtTone.
 */

/**
 * Los cinco estados obligatorios en un solo sitio: cargando, sin permiso, sin
 * conexion, error con reintento y vacio. Ninguna pantalla se queda en blanco.
 */
@Composable
fun TeamStateHost(
    loading: Boolean,
    forbidden: Boolean,
    offline: Boolean,
    error: String?,
    isEmpty: Boolean,
    loadingMessage: String,
    forbiddenWhat: String,
    emptyTitle: String,
    emptyBody: String,
    onRetry: () -> Unit,
    emptyActionLabel: String? = null,
    onEmptyAction: (() -> Unit)? = null,
    content: @Composable () -> Unit = {},
) {
    when {
        loading -> EbtLoading(loadingMessage)
        forbidden -> EbtForbidden(forbiddenWhat)
        offline -> EbtOffline(onRetry = onRetry)
        error != null -> EbtError(error, onRetry = onRetry)
        isEmpty -> EbtEmpty(emptyTitle, emptyBody, emptyActionLabel, onEmptyAction)
        else -> content()
    }
}

@Composable
fun ChoiceChip(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(EbtDimens.RadiusPill))
            .clickable(onClick = onClick),
    ) {
        EbtChip(text, if (selected) EbtTone.Brand else EbtTone.Neutral)
    }
}

/** Selector de organizacion: solo aparece cuando el usuario alcanza varias. */
@Composable
fun OrgSelectorBar(
    organizations: List<OrgRef>,
    selectedId: String?,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    if (organizations.size < 2) return
    Column(modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) {
        EbtEyebrow("Organización")
        Spacer(Modifier.height(6.dp))
        Row(
            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
        ) {
            organizations.forEach { org ->
                ChoiceChip(org.name, org.id == selectedId, { onSelect(org.id) })
            }
        }
    }
}

@Composable
fun SectionCard(
    title: String,
    subtitle: String? = null,
    modifier: Modifier = Modifier,
    trailing: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    EbtCard(modifier.padding(horizontal = EbtDimens.Gutter, vertical = 6.dp)) {
        EbtSectionHeader(title, subtitle, trailing = trailing)
        Spacer(Modifier.height(EbtDimens.Gap))
        content()
    }
}

@Composable
fun OriginChip(origin: PermissionOrigin, modifier: Modifier = Modifier) {
    when (origin) {
        PermissionOrigin.Base -> EbtChip("Del rol", EbtTone.Neutral, modifier)
        PermissionOrigin.Granted -> EbtChip("Concedido", EbtTone.Success, modifier)
        PermissionOrigin.Revoked -> EbtChip("Retirado", EbtTone.Danger, modifier)
        PermissionOrigin.Absent -> Unit
    }
}

/**
 * Permisos del catalogo, agrupados, con su origen a la vista.
 *
 * La misma lista sirve para leer (editable = false) y para editar: un solo
 * interruptor por permiso, porque "conceder" y "retirar" son las dos caras de
 * encender y apagar sobre la base del rol.
 */
@Composable
fun PermissionStateList(
    catalog: PermissionCatalog,
    base: Set<String>,
    draft: PolicyDraft,
    editable: Boolean,
    modifier: Modifier = Modifier,
    showOrigin: Boolean = true,
    onToggle: (String) -> Unit = {},
) {
    val effective = draft.effective(base)
    Column(modifier.fillMaxWidth()) {
        catalog.groupedEntries().forEachIndexed { index, group ->
            if (index > 0) Spacer(Modifier.height(EbtDimens.Gap))
            EbtEyebrow(group.label)
            group.entries.forEach { entry ->
                val checked = entry.key in effective
                val row = Modifier.fillMaxWidth().heightIn(min = EbtDimens.Touch)
                Row(
                    modifier = if (editable) row.clickable { onToggle(entry.key) } else row,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Checkbox(
                        checked = checked,
                        onCheckedChange = if (editable) ({ onToggle(entry.key) }) else null,
                        enabled = editable,
                        colors = CheckboxDefaults.colors(
                            checkedColor = EbtColors.Silver,
                            uncheckedColor = EbtColors.BorderStrong,
                            checkmarkColor = EbtColors.Ink,
                            disabledCheckedColor = EbtColors.Silver,
                            disabledUncheckedColor = EbtColors.Border,
                        ),
                    )
                    Spacer(Modifier.width(EbtDimens.GapSmall))
                    Column(Modifier.weight(1f)) {
                        Text(
                            entry.label,
                            style = MaterialTheme.typography.bodyMedium,
                            color = if (checked) EbtColors.Paper else EbtColors.Muted,
                        )
                        if (!entry.hint.isNullOrBlank()) {
                            Text(entry.hint!!, style = MaterialTheme.typography.bodySmall, color = EbtColors.Faint)
                        }
                    }
                    if (showOrigin) {
                        Spacer(Modifier.width(EbtDimens.GapSmall))
                        OriginChip(draft.originOf(entry.key, base))
                    }
                }
            }
        }
    }
}

@Composable
fun SwitchRow(
    title: String,
    subtitle: String?,
    checked: Boolean,
    enabled: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier.fillMaxWidth().heightIn(min = EbtDimens.Touch),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            }
        }
        Spacer(Modifier.width(EbtDimens.GapSmall))
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            enabled = enabled,
            colors = SwitchDefaults.colors(
                checkedThumbColor = EbtColors.Ink,
                checkedTrackColor = EbtColors.Silver,
                checkedBorderColor = EbtColors.Silver,
                uncheckedThumbColor = EbtColors.Muted,
                uncheckedTrackColor = EbtColors.SurfaceHigh,
                uncheckedBorderColor = EbtColors.BorderStrong,
            ),
        )
    }
}

@Composable
fun RadioRow(
    title: String,
    subtitle: String?,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier.fillMaxWidth().heightIn(min = EbtDimens.Touch).clickable(onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(
            selected = selected,
            onClick = onClick,
            colors = RadioButtonDefaults.colors(
                selectedColor = EbtColors.Silver,
                unselectedColor = EbtColors.BorderStrong,
            ),
        )
        Spacer(Modifier.width(EbtDimens.GapSmall))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            }
        }
    }
}

@Composable
fun CheckRow(
    title: String,
    subtitle: String?,
    checked: Boolean,
    enabled: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier.fillMaxWidth().heightIn(min = EbtDimens.Touch).clickable(enabled = enabled) { onCheckedChange(!checked) },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(
            checked = checked,
            onCheckedChange = { onCheckedChange(it) },
            enabled = enabled,
            colors = CheckboxDefaults.colors(
                checkedColor = EbtColors.Silver,
                uncheckedColor = EbtColors.BorderStrong,
                checkmarkColor = EbtColors.Ink,
                disabledCheckedColor = EbtColors.Silver,
                disabledUncheckedColor = EbtColors.Border,
            ),
        )
        Spacer(Modifier.width(EbtDimens.GapSmall))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            }
        }
    }
}

/**
 * Hoja de edicion casi a pantalla completa: los formularios de permisos no caben
 * en un dialogo estandar y partirlos en pasos esconde el efecto de lo que marcas.
 */
@Composable
fun TeamSheet(
    title: String,
    onDismiss: () -> Unit,
    subtitle: String? = null,
    confirmLabel: String? = null,
    onConfirm: (() -> Unit)? = null,
    confirmEnabled: Boolean = true,
    busy: Boolean = false,
    error: String? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Dialog(
        onDismissRequest = { if (!busy) onDismiss() },
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth(0.94f).fillMaxHeight(0.9f),
            color = EbtColors.Surface,
            shape = RoundedCornerShape(EbtDimens.Radius),
            border = BorderStroke(1.dp, EbtColors.Border),
        ) {
            Column(Modifier.fillMaxSize()) {
                Column(Modifier.padding(EbtDimens.Gutter)) { EbtSectionHeader(title, subtitle) }
                EbtDivider()
                Column(
                    Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.Gap),
                    content = content,
                )
                if (!error.isNullOrBlank()) {
                    Text(
                        error,
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Danger,
                        modifier = Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = 6.dp),
                    )
                }
                EbtDivider()
                Row(
                    Modifier.fillMaxWidth().padding(EbtDimens.Gutter),
                    horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                ) {
                    if (confirmLabel != null && onConfirm != null) {
                        EbtSecondaryButton("Cancelar", onDismiss, Modifier.weight(1f), enabled = !busy)
                        EbtPrimaryButton(confirmLabel, onConfirm, Modifier.weight(1f), enabled = confirmEnabled, loading = busy)
                    } else {
                        EbtSecondaryButton("Cerrar", onDismiss, Modifier.weight(1f), enabled = !busy)
                    }
                }
            }
        }
    }
}

@Composable
fun TeamConfirm(
    title: String,
    message: String,
    confirmLabel: String,
    busy: Boolean,
    danger: Boolean,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    error: String? = null,
) {
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(title) },
        text = {
            Column {
                Text(message, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
                if (!error.isNullOrBlank()) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onConfirm, enabled = !busy) {
                Text(confirmLabel, color = if (danger) EbtColors.Danger else EbtColors.Silver)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancelar", color = EbtColors.Muted) }
        },
        containerColor = EbtColors.Surface,
        titleContentColor = EbtColors.Paper,
        textContentColor = EbtColors.Muted,
    )
}
