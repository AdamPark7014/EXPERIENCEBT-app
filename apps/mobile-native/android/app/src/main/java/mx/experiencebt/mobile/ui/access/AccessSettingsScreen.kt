package mx.experiencebt.mobile.ui.access

import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.ui.util.formatInt
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.components.EbtRowDivider
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.scan.DIRECTION_ENTRY
import mx.experiencebt.mobile.core.scan.DIRECTION_EXIT
import mx.experiencebt.mobile.core.scan.ScanQueueSync
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSelectedButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.components.columna

/**
 * Ajustes de la puerta. Todo lo que cambia entre un turno y otro: que zona se
 * cubre, como se llama esta puerta, si se registra entrada o salida, linterna y
 * sonido. Se guarda por evento en el dispositivo.
 */
@Composable
fun AccessSettingsScreen(vm: AccessViewModel, modifier: Modifier = Modifier) {
    val state by vm.state.collectAsState()
    val pending by OfflineQueue.pendingCount.collectAsState()
    val replaying by ScanQueueSync.isReplaying.collectAsState()

    EbtScreen(modifier) {
        LazyColumn(Modifier.columna(), contentPadding = PaddingValues(bottom = 32.dp)) {

            item { EbtEyebrow("Zona", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
            item {
                Text(
                    if (state.zoneRequired) {
                        "Este recinto cuenta a la gente por zona. Elige la tuya para empezar a escanear."
                    } else {
                        "Este recinto no exige zona. Elegir una hace que el aforo se atribuya a esta puerta."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Muted,
                    modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                )
                Spacer(Modifier.height(EbtDimens.GapSmall))
            }
            if (state.zones.isEmpty()) {
                item {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        Text(
                            if (state.zonesOffline) "No se pudieron leer las zonas: no hay red." else "Este recinto no tiene zonas configuradas.",
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Muted,
                        )
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        EbtSecondaryButton("Volver a intentar", onClick = vm::reload)
                    }
                    Spacer(Modifier.height(EbtDimens.Gap))
                }
            } else {
                items(state.zones, key = { it.id }) { zone ->
                    EbtRow(
                        title = zone.name,
                        art = R.drawable.mod_llegar,
                        subtitle = zone.capacity?.let { "${formatInt(it)} lugares" } ?: "Sin límite de aforo",
                        onClick = { vm.setZone(zone.id) },
                        trailing = { if (zone.id == state.zoneId) EbtChip("Elegida", EbtTone.Success) },
                    )
                    EbtRowDivider()
                }
                item {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Row(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSecondaryButton("Actualizar zonas", onClick = vm::reload)
                    }
                    Spacer(Modifier.height(EbtDimens.Gap))
                }
            }

            item { EbtEyebrow("Estación", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
            item {
                Column(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    EbtTextField(
                        value = state.station,
                        onValueChange = vm::setStation,
                        label = "Nombre de esta puerta",
                        hint = "Viaja con cada escaneo y aparece en los reportes. Ej: Puerta norte.",
                    )
                    Spacer(Modifier.height(EbtDimens.Gap))
                }
            }

            item { EbtEyebrow("Dirección", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
            item {
                Column(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall), modifier = Modifier.fillMaxWidth()) {
                        if (state.isExit) {
                            EbtSecondaryButton("Entrada", onClick = { vm.setDirection(DIRECTION_ENTRY) }, modifier = Modifier.weight(1f))
                            EbtSelectedButton("Salida", onClick = { vm.setDirection(DIRECTION_EXIT) }, modifier = Modifier.weight(1f))
                        } else {
                            EbtSelectedButton("Entrada", onClick = { vm.setDirection(DIRECTION_ENTRY) }, modifier = Modifier.weight(1f))
                            EbtSecondaryButton("Salida", onClick = { vm.setDirection(DIRECTION_EXIT) }, modifier = Modifier.weight(1f))
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "La salida solo aplica a boletos que ya entraron: libera el reingreso y descuenta del aforo.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                    Spacer(Modifier.height(EbtDimens.Gap))
                }
            }

            item { EbtEyebrow("Dispositivo", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
            item {
                EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter), padding = 0.dp) {
                    ToggleRow(
                        title = "Linterna",
                        subtitle = "Para boletos impresos y pantallas apagadas",
                        checked = state.torch,
                        onCheckedChange = { vm.toggleTorch() },
                    )
                    EbtDivider()
                    ToggleRow(
                        title = "Sonido",
                        subtitle = "Un tono distinto para admitido, denegado y en cola",
                        checked = state.sound,
                        onCheckedChange = vm::setSound,
                    )
                }
            }

            item { EbtEyebrow("Sincronización", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
            item {
                EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    Text(
                        when {
                            replaying -> "Enviando los escaneos guardados…"
                            pending > 0 -> "$pending escaneos guardados sin enviar"
                            else -> "No hay nada pendiente de enviar"
                        },
                        style = MaterialTheme.typography.titleMedium,
                        color = EbtColors.Paper,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Lo que escanees sin conexión se envía solo al volver la red, y ningún boleto entra dos veces.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtSecondaryButton(
                        "Reenviar ahora",
                        onClick = { ScanQueueSync.requestSync() },
                        enabled = pending > 0 && !replaying,
                    )
                }
            }
        }
    }
}

@Composable
private fun ToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = EbtDimens.Gutter, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
        }
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = EbtColors.Ink,
                checkedTrackColor = EbtColors.Silver,
                checkedBorderColor = EbtColors.Silver,
                uncheckedThumbColor = EbtColors.Muted,
                uncheckedTrackColor = EbtColors.Surface,
                uncheckedBorderColor = EbtColors.BorderStrong,
            ),
        )
    }
}
