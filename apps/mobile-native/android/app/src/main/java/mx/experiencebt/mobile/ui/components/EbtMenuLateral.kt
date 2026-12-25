package mx.experiencebt.mobile.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.theme.EbtColors
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.draw.clipToBounds

data class EbtMenuItem(val key: String, val label: String, @DrawableRes val art: Int? = null, val icon: ImageVector? = null)

data class EbtMenuGrupo(val label: String?, val items: List<EbtMenuItem>)

/**
 * Menu lateral de tableta, con el mismo orden y los mismos nombres que el panel
 * web. `amplio`: 248 dp con nombres al lado; si no, 96 dp con el nombre debajo.
 */
@Composable
fun EbtMenuLateral(
    grupos: List<EbtMenuGrupo>,
    activo: String?,
    onSelect: (String) -> Unit,
    amplio: Boolean = LocalAncho.current.doble,
    titulo: String = "ExperienceBT",
    subtitulo: String? = null,
    onSalir: (() -> Unit)? = null,
    salirLabel: String = "Volver",
    pie: List<EbtMenuItem> = emptyList(),
) {
    Row(Modifier.width(if (amplio) 248.dp else 96.dp).fillMaxHeight()) {
        Column(
            Modifier.weight(1f).fillMaxHeight().background(EbtColors.InkSoft).statusBarsPadding().navigationBarsPadding()
                .padding(horizontal = if (amplio) 12.dp else 6.dp),
        ) {
            // La salida y de quién es el evento no se van al bajar por el menú.
            Column(Modifier.padding(top = 14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                if (onSalir != null) {
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClickLabel = salirLabel, onClick = onSalir)
                            .padding(horizontal = 10.dp),
                        horizontalArrangement = if (amplio) Arrangement.Start else Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = if (amplio) null else salirLabel, tint = EbtColors.Muted, modifier = Modifier.size(20.dp))
                        if (amplio) Text(salirLabel, style = MaterialTheme.typography.labelLarge, color = EbtColors.Muted, modifier = Modifier.padding(start = 10.dp))
                    }
                }
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = if (amplio) 8.dp else 0.dp).padding(top = 4.dp, bottom = 12.dp),
                    horizontalArrangement = if (amplio) Arrangement.Start else Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
                ) {
                    EbtMark(size = 34.dp)
                    if (amplio) Column(Modifier.padding(start = 10.dp)) {
                        Text(titulo, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (!subtitulo.isNullOrBlank()) {
                            Text(subtitulo, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
            Column(
                Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 14.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                grupos.forEachIndexed { i, g ->
                    if (amplio && g.label != null) {
                        Text(
                            g.label, style = MaterialTheme.typography.labelMedium, color = EbtColors.Faint,
                            modifier = Modifier.padding(start = 10.dp, top = if (i == 0) 4.dp else 14.dp, bottom = 4.dp),
                        )
                    } else if (i > 0) {
                        Spacer(Modifier.height(10.dp))
                    }
                    g.items.forEach { Lugar(it, it.key == activo, amplio) { onSelect(it.key) } }
                }
            }
            if (pie.isNotEmpty()) {
                EbtDivider()
                Column(Modifier.padding(vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    pie.forEach { Lugar(it, it.key == activo, amplio) { onSelect(it.key) } }
                }
            }
        }
        Box(Modifier.width(1.dp).fillMaxHeight().background(EbtColors.Border))
    }
}

@Composable
private fun Lugar(item: EbtMenuItem, activo: Boolean, amplio: Boolean, onClick: () -> Unit) {
    val base = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
        .then(if (activo) Modifier.background(EbtColors.BorderStrong) else Modifier)
        .selectable(selected = activo, role = Role.Tab, onClick = onClick)
    val tinta = if (activo) EbtColors.Paper else EbtColors.Muted
    val icono = @Composable { lado: Int ->
        if (item.art != null) {
            Image(painterResource(item.art), contentDescription = null, modifier = Modifier.size(lado.dp))
        } else if (item.icon != null) {
            Icon(item.icon, contentDescription = null, tint = tinta, modifier = Modifier.size((lado - 4).dp))
        }
    }
    if (amplio) {
        Row(base.heightIn(min = 48.dp).padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(30.dp), contentAlignment = Alignment.Center) { icono(30) }
            Text(
                item.label, style = MaterialTheme.typography.bodyLarge, color = if (activo) EbtColors.Paper else EbtColors.SilverBright,
                fontWeight = if (activo) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(start = 10.dp),
            )
        }
    } else {
        Column(base.heightIn(min = 64.dp).padding(horizontal = 2.dp, vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            icono(30)
            Text(
                item.label, style = MaterialTheme.typography.labelMedium, color = tinta, textAlign = TextAlign.Center,
                maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 3.dp),
            )
        }
    }
}

/** Pone el menu a la izquierda en tableta; en telefono deja la pantalla como esta. `enMenu`: la pantalla es un destino del menu. */
@Composable
fun ConMenu(enMenu: Boolean, menu: @Composable () -> Unit, content: @Composable () -> Unit) {
    if (!LocalAncho.current.grande) {
        content()
        return
    }
    Row(Modifier.fillMaxSize()) {
        menu()
        CompositionLocalProvider(LocalEnMenu provides enMenu) {
            Box(Modifier.weight(1f).fillMaxHeight().clipToBounds()) { content() }
        }
    }
}
