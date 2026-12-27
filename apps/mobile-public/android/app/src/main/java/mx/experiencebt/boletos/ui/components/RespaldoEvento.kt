package mx.experiencebt.boletos.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import mx.experiencebt.boletos.ui.theme.Contraste
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Marca
import mx.experiencebt.boletos.ui.theme.Paleta
import mx.experiencebt.boletos.ui.theme.TemaCliente

/**
 * Lo que se ve donde un evento o un cliente no tiene foto, o no se pudo bajar: su inicial en grande sobre el color de su
 * marca ([marca], o la de la paleta en uso). [discreto]: la inicial se va a la esquina, para llevar el nombre encima.
 */
@Composable
fun RespaldoEvento(nombre: String?, modifier: Modifier = Modifier, marca: Marca? = null, discreto: Boolean = false) {
    val p = LocalPaleta.current
    val colores = remember(marca, p) { coloresRespaldo(marca, p) }
    val inicial = remember(nombre) { inicialDe(nombre) }
    val estilo = MaterialTheme.typography.displaySmall
    val medidor = rememberTextMeasurer()
    // Se dibuja (no se compone) para poder usarse dentro de renglones que miden su alto propio.
    Box(
        modifier.clipToBounds().drawWithCache {
            val fondo = Brush.linearGradient(colores, start = Offset.Zero, end = Offset(size.width, size.height))
            val alto = if (discreto) minOf(size.height * 0.6f, 150.dp.toPx()) else minOf(size.minDimension * 0.5f, 120.dp.toPx())
            val letra = if (inicial.isEmpty() || alto < 1f) null else {
                medidor.measure(inicial, estilo.copy(fontSize = alto.toSp(), lineHeight = (alto * 1.2f).toSp(), letterSpacing = 0.sp))
            }
            onDrawBehind {
                drawRect(fondo)
                if (letra != null) {
                    val donde = if (discreto) {
                        Offset(size.width - letra.size.width - 20.dp.toPx(), 4.dp.toPx())
                    } else {
                        Offset((size.width - letra.size.width) / 2f, (size.height - letra.size.height) / 2f)
                    }
                    drawText(letra, color = Color.White, topLeft = donde, alpha = if (discreto) 0.3f else 0.95f)
                }
            }
        },
    )
}

/** La primera letra o cifra del nombre, en mayúscula. */
internal fun inicialDe(nombre: String?): String = nombre?.firstOrNull { it.isLetterOrDigit() }?.uppercase().orEmpty()

/** Del color vivo de la marca a su tono hondo; la letra blanca se lee (≥ 4.5:1) en los dos. Una marca de grises se queda en el hondo. */
private fun coloresRespaldo(marca: Marca?, p: Paleta): List<Color> {
    val vivo = if (marca != null) TemaCliente.colorAccion(marca) else "#%06x".format(p.acento.toArgb() and 0xFFFFFF).takeIf { Contraste.saturacion(it) >= 0.28 }
    val hondo = if (marca != null && Contraste.valido(marca.primario)) deHex(TemaCliente.profundo(marca.primario)) else p.profundo
    return listOf(vivo?.let { deHex(Contraste.asegurar(it, "#ffffff", 4.5)) } ?: hondo, hondo)
}

private fun deHex(hex: String): Color = Color(0xFF000000 or hex.removePrefix("#").toLong(16))
