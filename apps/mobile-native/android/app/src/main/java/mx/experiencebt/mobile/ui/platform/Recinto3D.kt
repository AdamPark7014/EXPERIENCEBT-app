package mx.experiencebt.mobile.ui.platform

import android.annotation.SuppressLint
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.delay
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.theme.EbtColors
import org.json.JSONArray
import org.json.JSONObject

/** Lo que se le pasa a la escena 3D: el mapa tal como llego y una zona por color. */
class EscenaRecinto private constructor(val zonas: List<Zona>, /** `cargar({…})`, listo para la pagina. */ val llamada: String) {

    data class Zona(val id: String, val nombre: String)

    companion object {
        // Una zona partida en tramos repite su clave con «~2», «~3»…
        private val TRAMO = Regex("~\\d+$")

        fun de(mapa: JSONObject, nombre: String): EscenaRecinto? {
            val zonas = mapa.optJSONArray("sections").objetos().mapNotNull { s ->
                val slug = s.texto("slug") ?: return@mapNotNull null
                val clave = slug.replace(TRAMO, "")
                Zona(clave, s.texto("name") ?: clave)
            }.distinctBy { it.id }
            if (zonas.isEmpty()) return null
            val entrada = JSONObject().put("mapa", mapa).put("nombre", nombre).put(
                "ofertas",
                JSONArray(
                    zonas.map { z ->
                        JSONObject().put("id", z.id).put("zone", z.id).put("name", z.nombre).put("basePrice", "0").put("remainingQuantity", 1)
                    },
                ),
            )
            mapa.optJSONObject("venue")?.optJSONObject("plantilla")?.optJSONArray("colores")?.optString(0)
                ?.takeIf { it.isNotBlank() }?.let { entrada.put("acento", it) }
            return EscenaRecinto(zonas, "cargar($entrada)")
        }
    }
}

/** Mando de la escena para los botones de la pantalla. */
class MandoRecinto {
    enum class Estado { Cargando, Listo, Falla }

    var estado by mutableStateOf(Estado.Cargando)
    internal var vista: WebView? = null

    /** La vista desde una zona; null regresa al recinto completo. */
    fun ver(zona: String?) = js("ver(${zona?.let(JSONObject::quote)})")
    fun girar(sentido: Int) = js("girar($sentido)")
    fun acercar(factor: Double) = js("acercar($factor)")

    internal fun js(llamada: String) {
        vista?.evaluateJavascript("window.recinto&&window.recinto.$llamada;0", null)
    }
}

private const val ESPERA_MAX_MS = 45_000L

/**
 * El recinto en 3D: `recinto.html`, el mismo archivo que usa la compra. Viaja en
 * la app, no baja nada y no navega a ningun lado.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun Recinto3DVista(escena: EscenaRecinto, mando: MandoRecinto, onZona: (String) -> Unit, modifier: Modifier = Modifier) {
    val alTocar by rememberUpdatedState(onZona)
    val dueno = LocalLifecycleOwner.current

    // Si la escena no avisa, queda el plano en lugar de una espera sin fin. En segundo plano el dibujo se pausa: no cuenta.
    LaunchedEffect(mando, mando.estado) {
        var esperado = 0L
        while (mando.estado == MandoRecinto.Estado.Cargando) {
            delay(500)
            if (dueno.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) esperado += 500
            if (esperado >= ESPERA_MAX_MS) mando.estado = MandoRecinto.Estado.Falla
        }
    }
    DisposableEffect(dueno) {
        val o = LifecycleEventObserver { _, e ->
            if (e == Lifecycle.Event.ON_PAUSE) mando.vista?.onPause()
            if (e == Lifecycle.Event.ON_RESUME) mando.vista?.onResume()
        }
        dueno.lifecycle.addObserver(o)
        onDispose { dueno.lifecycle.removeObserver(o) }
    }

    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            val principal = Handler(Looper.getMainLooper())
            WebView(ctx).apply {
                // Sin esto la pagina mide 0 de alto y la escena nunca se dibuja.
                layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                setBackgroundColor(android.graphics.Color.rgb(11, 11, 12))
                isVerticalScrollBarEnabled = false
                isHorizontalScrollBarEnabled = false
                overScrollMode = WebView.OVER_SCROLL_NEVER
                settings.javaScriptEnabled = true
                settings.blockNetworkLoads = true
                settings.allowContentAccess = false
                settings.allowFileAccess = false
                settings.textZoom = 100
                addJavascriptInterface(
                    object {
                        @JavascriptInterface
                        fun aviso(texto: String) {
                            val a = runCatching { JSONObject(texto) }.getOrNull() ?: return
                            principal.post {
                                when (a.optString("t")) {
                                    "puente" -> mando.js(escena.llamada)
                                    "listo" -> if (mando.estado == MandoRecinto.Estado.Cargando) mando.estado = MandoRecinto.Estado.Listo
                                    "zona" -> a.optString("oferta").takeIf { it.isNotBlank() }?.let { alTocar(it); mando.ver(it) }
                                    "error" -> {
                                        Log.w("Recinto", a.optString("motivo"))
                                        mando.estado = MandoRecinto.Estado.Falla
                                    }
                                }
                            }
                        }
                    },
                    "RecintoApp",
                )
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                    // Sin memoria para el 3D: queda el plano; la app no se cae.
                    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                        mando.estado = MandoRecinto.Estado.Falla
                        return true
                    }
                }
                mando.vista = this
                mando.estado = MandoRecinto.Estado.Cargando
                loadUrl("file:///android_asset/recinto.html")
            }
        },
        onRelease = { v ->
            if (mando.vista === v) mando.vista = null
            v.destroy()
        },
    )
}

// ------------------------------------------------------------------- plano

/** El plano de siempre, visto desde arriba. */
class PlanoRecinto private constructor(val secciones: List<Seccion>, val escenario: Rect?, val marco: Rect?) {

    class Seccion(val color: String, val contorno: List<Offset>, val lugares: List<Offset>)

    companion object {
        fun de(mapa: JSONObject): PlanoRecinto {
            val secciones = mapa.optJSONArray("sections").objetos().map { s ->
                val puntos = s.optJSONObject("shape")?.optJSONArray("points")
                Seccion(
                    color = s.texto("color").orEmpty(),
                    contorno = (0 until (puntos?.length() ?: 0)).mapNotNull { i -> puntos?.optJSONArray(i)?.let { punto(it.optDouble(0), it.optDouble(1)) } },
                    lugares = s.optJSONArray("seats").objetos().mapNotNull { punto(it.optDouble("x"), it.optDouble("y")) },
                )
            }
            val escenario = mapa.optJSONObject("venue")?.optJSONObject("stage")?.let { st ->
                val o = punto(st.optDouble("x"), st.optDouble("y")) ?: return@let null
                val w = st.optDouble("width").takeIf { it.isFinite() }?.toFloat() ?: return@let null
                val h = st.optDouble("depth").takeIf { it.isFinite() }?.toFloat() ?: (w * 0.2f)
                Rect(o, Size(w, h))
            }
            val puntos = secciones.flatMap { it.contorno + it.lugares } + listOfNotNull(escenario?.topLeft, escenario?.bottomRight)
            val marco = if (puntos.isEmpty()) null else Rect(puntos.minOf { it.x }, puntos.minOf { it.y }, puntos.maxOf { it.x }, puntos.maxOf { it.y })
            return PlanoRecinto(secciones, escenario, marco?.takeIf { it.width > 0 && it.height > 0 })
        }

        private fun punto(x: Double, y: Double): Offset? = if (x.isFinite() && y.isFinite()) Offset(x.toFloat(), y.toFloat()) else null

        fun color(hex: String): Color =
            hex.removePrefix("#").takeIf { it.length == 6 }?.toLongOrNull(16)?.let { Color(0xFF000000 or it) } ?: EbtColors.Muted
    }
}

@Composable
fun PlanoRecintoVista(plano: PlanoRecinto, modifier: Modifier = Modifier) {
    val m = plano.marco
    if (m == null) {
        EbtEmpty("Este recinto no tiene plano", "Súbelo desde el panel y aquí aparece.", modifier = modifier)
        return
    }
    Canvas(modifier) {
        val k = minOf(size.width / m.width, size.height / m.height)
        val dx = (size.width - m.width * k) / 2 - m.left * k
        val dy = (size.height - m.height * k) / 2 - m.top * k
        fun p(o: Offset) = Offset(o.x * k + dx, o.y * k + dy)
        plano.escenario?.let {
            drawRoundRect(EbtColors.Muted.copy(alpha = 0.45f), p(it.topLeft), Size(it.width * k, it.height * k), CornerRadius(4.dp.toPx()))
        }
        val lado = (18f * k).coerceIn(1.4.dp.toPx(), 7.dp.toPx())
        plano.secciones.forEach { s ->
            val tinta = PlanoRecinto.color(s.color)
            if (s.contorno.size > 2) {
                val ruta = Path()
                s.contorno.map(::p).forEachIndexed { i, o -> if (i == 0) ruta.moveTo(o.x, o.y) else ruta.lineTo(o.x, o.y) }
                ruta.close()
                drawPath(ruta, tinta.copy(alpha = if (s.lugares.isEmpty()) 0.85f else 0.18f))
            }
            s.lugares.forEach { drawCircle(tinta, lado / 2, p(it)) }
        }
    }
}

internal fun JSONArray?.objetos(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull(::optJSONObject)

internal fun JSONObject.texto(clave: String): String? = if (isNull(clave)) null else optString(clave).trim().ifBlank { null }
