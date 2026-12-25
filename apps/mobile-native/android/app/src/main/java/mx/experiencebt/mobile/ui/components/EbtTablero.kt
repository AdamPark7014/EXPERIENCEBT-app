package mx.experiencebt.mobile.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** Lo que se puede poner en un tablero. `ancho`: ocupa todo el renglon (titulos, cifras, filas de una lista). */
interface EbtTableroScope {
    fun item(key: Any? = null, ancho: Boolean = false, content: @Composable () -> Unit)
    fun <T> items(items: List<T>, key: ((T) -> Any)? = null, ancho: Boolean = false, content: @Composable (T) -> Unit)
}

/**
 * Tablero de tarjetas: una columna en telefono, dos en tableta horizontal
 * (o desde tableta vertical si `desdeTableta`).
 *
 * Cada tarjeta va a la columna mas corta, asi no quedan huecos entre una alta y
 * una baja; una tarjeta sola entre dos renglones completos se estira. Es la
 * misma regla que `EbtTablero.swift`.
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
        DosColumnas(
            Recolector().apply(content).piezas,
            modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(contentPadding),
            espacio,
        )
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

private class Pieza(val key: Any, val ancho: Boolean, val content: @Composable () -> Unit)

private class Recolector : EbtTableroScope {
    val piezas = mutableListOf<Pieza>()
    override fun item(key: Any?, ancho: Boolean, content: @Composable () -> Unit) {
        piezas += Pieza(key ?: piezas.size, ancho, content)
    }
    override fun <T> items(items: List<T>, key: ((T) -> Any)?, ancho: Boolean, content: @Composable (T) -> Unit) =
        items.forEach { item(key?.invoke(it), ancho) { content(it) } }
}

@Composable
private fun DosColumnas(piezas: List<Pieza>, modifier: Modifier, espacio: Dp) {
    Layout(
        content = { piezas.forEach { p -> key(p.key) { Column { p.content() } } } },
        modifier = modifier,
    ) { medibles, limites ->
        val total = limites.maxWidth
        val entre = espacio.roundToPx()
        val fin = intArrayOf(0, 0) // donde termina cada columna, con su espacio
        val marcos = medibles.mapIndexed { i, medible ->
            val enColumna = !piezas[i].ancho &&
                ((i > 0 && !piezas[i - 1].ancho) || (i < piezas.lastIndex && !piezas[i + 1].ancho))
            val w = if (enColumna) total / 2 else total
            val caja = medible.measure(Constraints(minWidth = w, maxWidth = w))
            val columna = if (enColumna && fin[1] < fin[0]) 1 else 0
            val y = if (enColumna) fin[columna] else maxOf(fin[0], fin[1])
            val siguiente = if (caja.height > 0) y + caja.height + entre else y
            if (enColumna) fin[columna] = siguiente else fin.fill(siguiente)
            Triple(caja, columna * w, y)
        }
        // Con menos contenido que pantalla mide lo que la pantalla: si no, Compose lo centra y deja un hueco arriba.
        layout(total, (maxOf(fin[0], fin[1]) - entre).coerceAtLeast(limites.minHeight)) {
            marcos.forEach { (caja, x, y) -> caja.placeRelative(x, y) }
        }
    }
}
