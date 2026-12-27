package mx.experiencebt.mobile.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

/**
 * Lo que se cambia o se confirma sin salir de la pantalla: titulo grande, el contenido y un solo boton ancho abajo.
 * Mientras se guarda no se cierra, para que un doble toque no mande dos peticiones. `peligro`: lo que no se deshace.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EbtHoja(
    titulo: String,
    accion: String,
    onAccion: () -> Unit,
    onCerrar: () -> Unit,
    activa: Boolean = true,
    cargando: Boolean = false,
    peligro: Boolean = false,
    contenido: @Composable () -> Unit,
) {
    val ocupada by rememberUpdatedState(cargando)
    ModalBottomSheet(
        onDismissRequest = { if (!ocupada) onCerrar() },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true, confirmValueChange = { it != SheetValue.Hidden || !ocupada }),
        containerColor = EbtColors.Ink,
        contentColor = EbtColors.Paper,
    ) {
        Column(Modifier.fillMaxWidth().imePadding()) {
            Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(titulo, style = MaterialTheme.typography.headlineMedium, color = EbtColors.Paper, modifier = Modifier.weight(1f))
                IconButton(onClick = onCerrar, enabled = !cargando) { Icon(Icons.Outlined.Close, contentDescription = "Cerrar", tint = EbtColors.Paper) }
            }
            Column(
                Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = EbtDimens.Gap),
                verticalArrangement = Arrangement.Top,
            ) { contenido() }
            val boton = Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 20.dp, vertical = EbtDimens.Gap)
            if (peligro) EbtDangerButton(if (cargando) "Enviando…" else accion, onAccion, boton, enabled = activa && !cargando)
            else EbtPrimaryButton(text = if (cargando) "Enviando…" else accion, onClick = onAccion, modifier = boton, enabled = activa && !cargando, loading = cargando)
        }
    }
}
