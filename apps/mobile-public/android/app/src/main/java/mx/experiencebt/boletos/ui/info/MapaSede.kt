package mx.experiencebt.boletos.ui.info

import android.annotation.SuppressLint
import android.net.Uri
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.viewinterop.AndroidView
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.ui.theme.LocalPaleta

/**
 * Mapa de la sede: el de Google (inserto sin llave) cuando hay señal; sin ella, un dibujo con el pin. No se arrastra:
 * tocarlo abre Mapas. En las capturas con sedes inventadas se queda el dibujo.
 */
@Composable
internal fun MapaSede(consulta: String, sede: String, abrir: () -> Unit, modifier: Modifier = Modifier) {
    val oscuro = LocalPaleta.current.oscuro
    var listo by remember(consulta, oscuro) { mutableStateOf(false) }
    var falla by remember(consulta, oscuro) { mutableStateOf(false) }
    val real = consulta.isNotBlank() && !(BuildConfig.DEMO && Demo.cliente != null)
    val velo by animateFloatAsState(if (listo && !falla) 1f else 0f, tween(250), label = "mapa")
    Box(modifier.clipToBounds()) {
        DibujoMapa(oscuro, LocalPaleta.current.acento, Modifier.fillMaxSize())
        if (real && !falla) {
            key(consulta, oscuro) { MapaGoogle(consulta, oscuro, { listo = true }, { falla = true }, Modifier.fillMaxSize().alpha(velo)) }
        }
        Box(
            Modifier.fillMaxSize().clickable(role = Role.Button, onClickLabel = "Abrir en Mapas", onClick = abrir)
                .semantics { contentDescription = "Mapa de $sede" },
        )
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun MapaGoogle(consulta: String, oscuro: Boolean, alListo: () -> Unit, alFallar: () -> Unit, modifier: Modifier) {
    AndroidView(
        modifier = modifier.clearAndSetSemantics { },
        factory = { ctx ->
            WebView(ctx).apply {
                layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                isVerticalScrollBarEnabled = false
                isHorizontalScrollBarEnabled = false
                settings.javaScriptEnabled = true
                settings.allowContentAccess = false
                settings.allowFileAccess = false
                settings.textZoom = 100
                var error = false
                webViewClient = object : WebViewClient() {
                    // El inserto no navega: el toque lo atiende la app.
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.isForMainFrame

                    override fun onReceivedError(view: WebView, request: WebResourceRequest, e: WebResourceError) {
                        if (request.url.path.orEmpty().startsWith("/maps")) {
                            error = true
                            alFallar()
                        }
                    }

                    // El inserto dibuja sus calles un momento después de cargar.
                    override fun onPageFinished(view: WebView, url: String) {
                        view.postDelayed({ if (!error) alListo() }, 700)
                    }

                    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                        error = true
                        alFallar()
                        return true
                    }
                }
                // Google no tiene inserto oscuro: se invierte la luz y se regresa el tono.
                val filtro = if (oscuro) "filter:invert(.92) hue-rotate(180deg) saturate(.7)" else ""
                val fondo = if (oscuro) "#1b1e25" else "#e9ecf1"
                loadDataWithBaseURL(
                    "https://www.google.com/",
                    "<!doctype html><meta name=viewport content=\"width=device-width,initial-scale=1\">" +
                        "<style>html,body{margin:0;height:100%;overflow:hidden;background:$fondo}iframe{border:0;width:100%;height:100%;$filtro}</style>" +
                        "<iframe src=\"https://www.google.com/maps?q=${Uri.encode(consulta)}&z=15&hl=es&output=embed\"></iframe>",
                    "text/html", "utf-8", null,
                )
            }
        },
        onRelease = { it.destroy() },
    )
}

/** Calles, parque y pin: un dibujo, no la zona real. */
@Composable
private fun DibujoMapa(oscuro: Boolean, pin: Color, modifier: Modifier) {
    val suelo = if (oscuro) Color(0xFF1B1E25) else Color(0xFFE9ECF1)
    val calle = if (oscuro) Color(0xFF2C313B) else Color.White
    val parque = if (oscuro) Color(0xFF223B2A) else Color(0xFFCFE9D5)
    Canvas(modifier) {
        drawRect(suelo)
        val k = maxOf(size.width / 358f, size.height / 190f)
        withTransform({
            translate((size.width - 358f * k) / 2, (size.height - 190f * k) / 2)
            scale(k, k, Offset.Zero)
        }) {
            val calles = Path().apply {
                moveTo(0f, 40f); quadraticTo(90f, 10f, 150f, 60f); quadraticTo(210f, 110f, 358f, 70f)
                moveTo(-10f, 150f); quadraticTo(120f, 100f, 200f, 140f); quadraticTo(280f, 180f, 370f, 120f)
                moveTo(90f, -10f); quadraticTo(70f, 90f, 120f, 200f)
                moveTo(250f, -10f); quadraticTo(220f, 80f, 280f, 200f)
            }
            drawPath(calles, calle, style = Stroke(9f))
            drawPath(
                Path().apply {
                    moveTo(150f, 70f); quadraticTo(200f, 50f, 240f, 80f); quadraticTo(280f, 110f, 250f, 140f)
                    quadraticTo(190f, 160f, 150f, 130f); quadraticTo(110f, 100f, 150f, 70f); close()
                },
                parque,
            )
            drawPath(
                Path().apply {
                    moveTo(190f, 105f); cubicTo(176f, 90f, 170f, 81f, 170f, 72f)
                    arcTo(Rect(170f, 52f, 210f, 92f), 180f, 180f, false)
                    cubicTo(210f, 81f, 204f, 90f, 190f, 105f); close()
                },
                pin,
            )
            drawCircle(Color.White, 7f, Offset(190f, 72f))
        }
    }
}
