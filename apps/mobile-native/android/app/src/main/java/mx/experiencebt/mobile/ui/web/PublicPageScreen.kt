package mx.experiencebt.mobile.ui.web

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.viewinterop.AndroidView
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone

private enum class EstadoPagina { Cargando, Lista, Falla }

/**
 * Pagina publica del evento, a la vista. Lo que sale de ella (el pago del banco, un
 * mapa) se abre en el navegador, con su candado y su direccion.
 */
@Composable
fun PublicPageScreen(eventTitle: String, publicUrl: String, onBack: () -> Unit) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val online by NetworkMonitor.isOnline.collectAsState()
    var estado by remember { mutableStateOf(EstadoPagina.Cargando) }
    var vista by remember { mutableStateOf<WebView?>(null) }

    val url = remember(publicUrl) {
        val trimmed = publicUrl.trim()
        when {
            trimmed.isBlank() -> ""
            trimmed.startsWith("http://") || trimmed.startsWith("https://") -> trimmed
            else -> "https://$trimmed"
        }
    }

    // Atras recorre la pagina antes de salir del modulo.
    BackHandler { if (vista?.canGoBack() == true) vista?.goBack() else onBack() }

    EbtModuleScaffold(
        title = "Página pública",
        context = eventTitle,
        showBack = true,
        onBack = onBack,
        topExtra = {
            if (!online) EbtSyncBar("Sin conexión · la página no cargará", EbtTone.Warning)
        },
    ) { padding ->
        if (url.isEmpty()) {
            EbtEmpty(
                "Sin página pública",
                "Este evento todavía no tiene su página abierta.",
                "Volver",
                onAction = onBack,
                modifier = Modifier.padding(padding),
            )
            return@EbtModuleScaffold
        }
        Column(Modifier.fillMaxSize().padding(padding)) {
            Box(Modifier.fillMaxWidth().weight(1f).clipToBounds(), contentAlignment = Alignment.Center) {
                Pagina(url, Modifier.fillMaxSize(), onVista = { vista = it }, onEstado = { estado = it })
                when (estado) {
                    EstadoPagina.Cargando -> CircularProgressIndicator(color = EbtColors.Silver)
                    EstadoPagina.Falla -> Box(Modifier.fillMaxSize().background(EbtColors.Ink)) {
                        EbtError("No se pudo abrir la página. Revisa tu conexión.", onRetry = { estado = EstadoPagina.Cargando; vista?.loadUrl(url) })
                    }
                    EstadoPagina.Lista -> Unit
                }
            }
            EbtDivider()
            Row(
                Modifier.fillMaxWidth().background(EbtColors.InkSoft).padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.Gap),
                horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
            ) {
                EbtSecondaryButton("Copiar enlace", {
                    clipboard.setText(AnnotatedString(url))
                    Toast.makeText(context, "Enlace copiado", Toast.LENGTH_SHORT).show()
                }, Modifier.weight(1f))
                EbtPrimaryButton("Compartir", {
                    val envio = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "$eventTitle\n$url")
                    context.startActivity(Intent.createChooser(envio, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                }, Modifier.weight(1f))
            }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun Pagina(url: String, modifier: Modifier, onVista: (WebView?) -> Unit, onEstado: (EstadoPagina) -> Unit) {
    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            WebView(ctx).apply {
                layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                webViewClient = object : WebViewClient() {
                    private var fallo = false

                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                        val destino = request.url
                        if (!request.isForMainFrame || destino.host == Uri.parse(url).host) return false
                        if (destino.scheme == "https" || destino.scheme == "http") {
                            openInCustomTab(ctx, destino.toString())?.let { Toast.makeText(ctx, it, Toast.LENGTH_LONG).show() }
                        }
                        return true
                    }

                    override fun onPageStarted(view: WebView, pagina: String?, icono: Bitmap?) { fallo = false }

                    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                        if (request.isForMainFrame) { fallo = true; onEstado(EstadoPagina.Falla) }
                    }

                    override fun onPageFinished(view: WebView, pagina: String?) {
                        if (!fallo) onEstado(EstadoPagina.Lista)
                    }

                    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                        onVista(null)
                        onEstado(EstadoPagina.Falla)
                        return true
                    }
                }
                onVista(this)
                loadUrl(url)
            }
        },
        onRelease = { onVista(null); it.destroy() },
    )
}

/** Devuelve null si se abrio; si no, el mensaje que la pantalla debe mostrar. */
private fun openInCustomTab(context: Context, url: String): String? {
    val params = CustomTabColorSchemeParams.Builder()
        .setToolbarColor(EbtColors.Ink.toArgb())
        .setNavigationBarColor(EbtColors.Ink.toArgb())
        .build()
    val intent = CustomTabsIntent.Builder()
        .setDefaultColorSchemeParams(params)
        .setShowTitle(true)
        .build()
    val host = context.findActivity()
    if (host == null) intent.intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return try {
        intent.launchUrl(host ?: context, Uri.parse(url))
        null
    } catch (e: ActivityNotFoundException) {
        "No hay ningún navegador instalado para abrir la página. Copia el enlace y ábrelo en otro dispositivo."
    }
}

private fun Context.findActivity(): Activity? {
    var current: Context = this
    while (current is ContextWrapper) {
        if (current is Activity) return current
        current = current.baseContext
    }
    return null
}
