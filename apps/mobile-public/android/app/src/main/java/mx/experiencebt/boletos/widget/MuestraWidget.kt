package mx.experiencebt.boletos.widget

import android.view.View
import android.widget.FrameLayout
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import mx.experiencebt.boletos.data.OrdenGuardada

/** Solo capturas (`-e pantalla widget`): el widget en sus tamaños, pintado como lo pinta el lanzador. */
@Composable
internal fun MuestraWidget(orden: OrdenGuardada?, imagen: String?) {
    val ctx = LocalContext.current
    var listo by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) { WidgetBoleto.guardarFoto(ctx, orden, imagen); listo = 1 }
    Column(Modifier.fillMaxSize().background(Color(0xFF7C8AA5)).padding(20.dp, 60.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        if (listo == 1) listOf(Triple(orden, 330, 160), Triple(orden, 160, 160), Triple(orden, 330, 90), Triple(null, 330, 130)).forEach { (o, ancho, alto) ->
            AndroidView({ c ->
                FrameLayout(c).also { marco ->
                    val v: View = WidgetBoleto.vista(c, o, ancho, alto).apply(c, marco)
                    marco.addView(v)
                }
            }, Modifier.size(ancho.dp, alto.dp))
        }
    }
}
