package mx.experiencebt.boletos.ui.tickets

import android.annotation.SuppressLint
import android.graphics.Color as ColorAndroid
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.withTimeoutOrNull
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.ui.components.Imagenes
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs

/** Mando de la escena para los botones de la app. */
class ControlRecinto {
    enum class Estado { CARGANDO, LISTO, FALLA }

    var estado by mutableStateOf(Estado.CARGANDO)
        internal set
    internal var vista: WebView? = null

    /** Sienta la cámara en la zona de [ofertaId] o en una butaca; null regresa a la sala. */
    fun ver(ofertaId: String?, asiento: String? = null) =
        js("ver(${ofertaId?.let(JSONObject::quote)},${asiento?.let(JSONObject::quote)})")

    fun girar(sentido: Int) = js("girar($sentido)")
    fun acercar(factor: Double) = js("acercar($factor)")
    fun inicio() = js("inicio()")

    internal fun js(llamada: String) {
        vista?.evaluateJavascript("window.recinto&&window.recinto.$llamada", null)
    }
}

/**
 * El recinto en 3D: la misma escena de la tienda, empaquetada en la app (`recinto/recinto.html`, sin red). Solo dibuja
 * y avisa qué zona se tocó; precios, lugares y pago son nativos. Si el equipo no puede con el 3D, `FALLA` y queda el
 * plano. Decorativo para el lector de pantalla: la lista de zonas es la vía principal.
 */
@SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
@Composable
fun Recinto3D(
    mapa: JSONObject,
    ofertas: List<Oferta>,
    acento: String,
    nombre: String?,
    cartel: String?,
    control: ControlRecinto,
    alZona: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val tocar by rememberUpdatedState(alZona)
    var puente by remember { mutableStateOf(false) }
    // La escena solo se rehace si cambia lo que se dibuja: qué zonas hay y cuáles se agotaron.
    val llave = ofertas.joinToString("|") { "${it.id}:${it.disponible && it.restantes > 0}" }

    val ctx = LocalContext.current
    LaunchedEffect(puente, mapa, llave, acento, nombre, cartel) {
        if (!puente) return@LaunchedEffect
        // La escena no tiene red: el arte del evento va dentro. Sin él, la pantalla lleva el nombre.
        val arte = cartel?.let { withTimeoutOrNull(4_000) { Imagenes.comoDatos(ctx, it) } }
        val entrada = JSONObject().put("mapa", mapa).put("acento", acento).put("nombre", nombre ?: JSONObject.NULL)
            .put("cartel", arte ?: JSONObject.NULL).put(
            "ofertas",
            JSONArray().apply {
                ofertas.forEach { o ->
                    put(
                        JSONObject().put("id", o.id).put("zone", o.zona).put("name", o.nombre).put("basePrice", o.precio)
                            .put("remainingQuantity", o.restantes).put("isAvailable", o.disponible),
                    )
                }
            },
        )
        control.js("cargar($entrada)")
    }

    val dueno = LocalLifecycleOwner.current
    DisposableEffect(dueno) {
        val o = LifecycleEventObserver { _, e ->
            if (e == Lifecycle.Event.ON_PAUSE) control.vista?.onPause()
            if (e == Lifecycle.Event.ON_RESUME) control.vista?.onResume()
        }
        dueno.lifecycle.addObserver(o)
        onDispose { dueno.lifecycle.removeObserver(o) }
    }

    AndroidView(
        modifier = modifier.clearAndSetSemantics { },
        factory = { ctx ->
            val principal = Handler(Looper.getMainLooper())
            WebView(ctx).apply {
                // Sin esto la vista «se ajusta al contenido» y la página mide 0 de alto: la escena nunca se dibuja.
                layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                setBackgroundColor(ColorAndroid.rgb(11, 11, 12))
                isVerticalScrollBarEnabled = false
                isHorizontalScrollBarEnabled = false
                overScrollMode = WebView.OVER_SCROLL_NEVER
                settings.javaScriptEnabled = true
                settings.blockNetworkLoads = true
                settings.allowContentAccess = false
                settings.allowFileAccess = false
                // La letra del sistema no debe agrandar la escena.
                settings.textZoom = 100
                addJavascriptInterface(
                    object {
                        @JavascriptInterface
                        fun aviso(texto: String) {
                            val a = runCatching { JSONObject(texto) }.getOrNull() ?: return
                            principal.post {
                                when (a.optString("t")) {
                                    "puente" -> puente = true
                                    "listo" -> control.estado = ControlRecinto.Estado.LISTO
                                    "zona" -> tocar(a.optString("oferta"))
                                    "error" -> {
                                        Log.w("Recinto", a.optString("motivo"))
                                        control.estado = ControlRecinto.Estado.FALLA
                                    }
                                }
                            }
                        }
                    },
                    "RecintoApp",
                )
                webChromeClient = object : WebChromeClient() {
                    override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                        if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.w("Recinto", m.message())
                        return true
                    }
                }
                webViewClient = object : WebViewClient() {
                    // La escena no navega a ningún lado.
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                    // Sin memoria para el 3D: queda el plano; la app no se cae.
                    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                        control.vista = null
                        control.estado = ControlRecinto.Estado.FALLA
                        return true
                    }
                }
                // Un dedo hacia arriba o abajo desplaza la pantalla; de lado, o con dos dedos, mueve la escena.
                var x0 = 0f
                var y0 = 0f
                setOnTouchListener { v, e ->
                    when (e.actionMasked) {
                        MotionEvent.ACTION_DOWN -> {
                            x0 = e.x
                            y0 = e.y
                        }
                        MotionEvent.ACTION_POINTER_DOWN -> v.parent?.requestDisallowInterceptTouchEvent(true)
                        MotionEvent.ACTION_MOVE -> if (e.pointerCount > 1 || abs(e.x - x0) > abs(e.y - y0)) {
                            v.parent?.requestDisallowInterceptTouchEvent(true)
                        }
                    }
                    false
                }
                control.vista = this
                control.estado = ControlRecinto.Estado.CARGANDO
                loadUrl("file:///android_asset/recinto.html")
            }
        },
        onRelease = { v ->
            if (control.vista === v) control.vista = null
            v.destroy()
        },
    )
}
