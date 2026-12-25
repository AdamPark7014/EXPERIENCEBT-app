package mx.experiencebt.mobile.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

/**
 * Pantalla de trabajo en dos paneles: a la izquierda se elige, a la derecha se
 * confirma. Cada panel se desplaza por su cuenta, asi el boton de cobrar no se
 * pierde al bajar. En telefono (y tableta vertical) van uno debajo del otro.
 */
@Composable
fun EbtPaneles(
    modifier: Modifier = Modifier,
    anchoDerecha: Dp = 392.dp,
    izquierda: @Composable ColumnScope.() -> Unit,
    /** Lo que nunca se va al bajar: el total y el boton de cobrar. */
    pie: (@Composable ColumnScope.() -> Unit)? = null,
    derecha: @Composable ColumnScope.() -> Unit,
) {
    val espacio = Arrangement.spacedBy(EbtDimens.Gap)
    if (LocalAncho.current.doble) {
        Row(modifier.fillMaxSize()) {
            Column(
                Modifier.weight(1f).fillMaxHeight().verticalScroll(rememberScrollState()).padding(EbtDimens.Gutter),
                verticalArrangement = espacio, content = izquierda,
            )
            Box(Modifier.width(1.dp).fillMaxHeight().background(EbtColors.Border))
            Column(Modifier.width(anchoDerecha).fillMaxHeight().background(EbtColors.InkSoft)) {
                Column(
                    Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(EbtDimens.Gutter),
                    verticalArrangement = espacio, content = derecha,
                )
                if (pie != null) Pie(pie)
            }
        }
    } else {
        Column(modifier.fillMaxSize()) {
            Column(
                Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).columna(720.dp).padding(EbtDimens.Gutter),
                verticalArrangement = espacio,
            ) {
                izquierda()
                derecha()
            }
            if (pie != null) Pie(pie)
        }
    }
}

@Composable
private fun Pie(content: @Composable ColumnScope.() -> Unit) {
    EbtDivider()
    Column(
        Modifier.fillMaxWidth().background(EbtColors.InkSoft).columna(720.dp).padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.Gap),
        verticalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall), content = content,
    )
}
