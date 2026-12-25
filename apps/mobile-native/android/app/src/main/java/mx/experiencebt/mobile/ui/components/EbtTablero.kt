package mx.experiencebt.mobile.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.staggeredgrid.LazyStaggeredGridScope
import androidx.compose.foundation.lazy.staggeredgrid.LazyVerticalStaggeredGrid
import androidx.compose.foundation.lazy.staggeredgrid.StaggeredGridCells
import androidx.compose.foundation.lazy.staggeredgrid.StaggeredGridItemSpan
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** Lo que se puede poner en un tablero. `ancho`: ocupa todo el renglon (titulos, cifras, filas de una lista). */
interface EbtTableroScope {
    fun item(key: Any? = null, ancho: Boolean = false, content: @Composable () -> Unit)
    fun <T> items(items: List<T>, key: ((T) -> Any)? = null, ancho: Boolean = false, content: @Composable (T) -> Unit)
}

/**
 * Tablero de tarjetas: una columna en telefono, dos en tableta horizontal
 * (o desde tableta vertical si `desdeTableta`). Las tarjetas se acomodan en la
 * columna mas corta, asi no quedan huecos entre una alta y una baja.
 */
@Composable
fun EbtTablero(
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = PaddingValues(0.dp),
    espacio: Dp = 0.dp,
    desdeTableta: Boolean = false,
    content: EbtTableroScope.() -> Unit,
) {
    val ancho = LocalAncho.current
    if (ancho.doble || (desdeTableta && ancho.grande)) {
        LazyVerticalStaggeredGrid(
            columns = StaggeredGridCells.Fixed(2),
            modifier = modifier.fillMaxSize(),
            contentPadding = contentPadding,
            verticalItemSpacing = espacio,
        ) { EnRejilla(this).content() }
    } else {
        LazyColumn(modifier, contentPadding = contentPadding, verticalArrangement = Arrangement.spacedBy(espacio)) {
            EnLista(this).content()
        }
    }
}

private class EnLista(private val s: LazyListScope) : EbtTableroScope {
    override fun item(key: Any?, ancho: Boolean, content: @Composable () -> Unit) = s.item(key) { content() }
    override fun <T> items(items: List<T>, key: ((T) -> Any)?, ancho: Boolean, content: @Composable (T) -> Unit) =
        s.items(items.size, if (key != null) ({ i: Int -> key(items[i]) }) else null) { content(items[it]) }
}

private class EnRejilla(private val s: LazyStaggeredGridScope) : EbtTableroScope {
    private fun tramo(ancho: Boolean) = if (ancho) StaggeredGridItemSpan.FullLine else StaggeredGridItemSpan.SingleLane
    override fun item(key: Any?, ancho: Boolean, content: @Composable () -> Unit) = s.item(key = key, span = tramo(ancho)) { content() }
    override fun <T> items(items: List<T>, key: ((T) -> Any)?, ancho: Boolean, content: @Composable (T) -> Unit) =
        s.items(items.size, if (key != null) ({ i: Int -> key(items[i]) }) else null, span = { tramo(ancho) }) { content(items[it]) }
}
