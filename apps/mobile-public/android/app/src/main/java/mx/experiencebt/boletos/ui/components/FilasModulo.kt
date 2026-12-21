package mx.experiencebt.boletos.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/** Radio de las tarjetas de «Tu día», «Tu cuenta», Comprar y Mis boletos. */
internal val RadioMaqueta = 22.dp

/** Tarjeta de filas con ícono 3D propio. */
@Composable
fun GrupoModulos(modifier: Modifier = Modifier, contenido: @Composable () -> Unit) {
    Column(modifier.fillMaxWidth().superficie(RadioMaqueta)) { contenido() }
}

/** Fila con el ícono 3D de su módulo: cada fila uno distinto, para encontrarla sin leer. */
@Composable
fun FilaModulo(
    modulo: Modulo, titulo: String, subtitulo: String? = null, divisor: Boolean = false, chevron: Boolean = true, onClick: (() -> Unit)? = null,
) {
    Column {
        if (divisor) Divisor(sangria = 0.dp)
        Row(
            Modifier.fillMaxWidth().then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
                .heightIn(min = 64.dp).padding(horizontal = 14.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Cuerpo(modulo, titulo, subtitulo, Modifier.weight(1f))
            if (chevron && onClick != null) Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = LocalPaleta.current.apagado)
        }
    }
}

/** La misma fila con interruptor; toda la fila lo cambia. */
@Composable
fun FilaInterruptor(modulo: Modulo, titulo: String, subtitulo: String?, activo: Boolean, divisor: Boolean = false, cambiar: (Boolean) -> Unit) {
    val p = LocalPaleta.current
    Column {
        if (divisor) Divisor(sangria = 0.dp)
        Row(
            Modifier.fillMaxWidth().toggleable(value = activo, role = Role.Switch, onValueChange = cambiar)
                .heightIn(min = 64.dp).padding(horizontal = 14.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Cuerpo(modulo, titulo, subtitulo, Modifier.weight(1f))
            Spacer(Modifier.width(Medidas.s))
            Switch(
                activo, onCheckedChange = null,
                colors = SwitchDefaults.colors(
                    checkedThumbColor = Color.White, checkedTrackColor = Color(0xFF1E9E5A), checkedBorderColor = Color.Transparent,
                    uncheckedThumbColor = if (p.oscuro) p.apagado else Color.White, uncheckedTrackColor = if (p.oscuro) p.superficie2 else Color(0xFF8B929C),
                    uncheckedBorderColor = Color.Transparent,
                ),
            )
        }
    }
}

@Composable
private fun Cuerpo(modulo: Modulo, titulo: String, subtitulo: String?, modifier: Modifier) {
    val p = LocalPaleta.current
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Icono3D(modulo, lado = 40.dp)
        Spacer(Modifier.width(Medidas.m))
        Column(Modifier.weight(1f)) {
            Text(titulo, style = MaterialTheme.typography.titleMedium, color = p.texto)
            if (!subtitulo.isNullOrBlank()) Text(subtitulo, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        }
    }
}
