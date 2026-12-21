package mx.experiencebt.mobile.ui.web

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.statusTone

/**
 * Pagina publica del evento.
 *
 * Se abre en Chrome Custom Tabs con la barra en el negro de la marca, NO en un
 * WebView: la tienda usa la sesion y las cookies del navegador del usuario, y un
 * WebView propio obligaria a mantener un segundo motor con sus fugas de memoria
 * y sus problemas de pagos.
 */
@Composable
fun PublicPageScreen(
    eventTitle: String,
    eventStatus: String,
    publicUrl: String,
    onBack: () -> Unit,
    onHome: (() -> Unit)? = null,
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val online by NetworkMonitor.isOnline.collectAsState()
    var error by remember { mutableStateOf<String?>(null) }

    val url = remember(publicUrl) {
        val trimmed = publicUrl.trim()
        when {
            trimmed.isBlank() -> ""
            trimmed.startsWith("http://") || trimmed.startsWith("https://") -> trimmed
            else -> "https://$trimmed"
        }
    }

    EbtModuleScaffold(
        title = "Página pública",
        context = eventTitle,
        showBack = true,
        onBack = onBack,
        onHome = onHome,
        topExtra = {
            if (!online) {
                EbtSyncBar("Sin conexión · la vista previa no cargará", EbtTone.Warning)
            }
        },
    ) { padding ->
        if (url.isEmpty()) {
            EbtEmpty(
                "Sin página pública",
                "Este evento no tiene una URL pública en tu perfil. Vuelve a entrar para refrescarlo o revisa el dominio del cliente en la consola web.",
                "Volver",
                onAction = onBack,
                modifier = Modifier.padding(padding),
            )
            return@EbtModuleScaffold
        }

        EbtScreen {
            Column(
                Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState())
                    .padding(EbtDimens.Gutter),
                verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
            ) {
                EbtCard {
                    EbtSectionHeader(
                        eventTitle,
                        "Así se ve el evento para quien compra",
                        trailing = { EbtChip(eventStatusLabel(eventStatus), statusTone(eventStatus)) },
                    )
                    Spacer(Modifier.height(EbtDimens.Gap))
                    Text(
                        "Enlace",
                        style = MaterialTheme.typography.labelMedium,
                        color = EbtColors.Muted,
                    )
                    Text(
                        url,
                        style = MaterialTheme.typography.bodyMedium,
                        color = EbtColors.Silver,
                    )
                    Spacer(Modifier.height(EbtDimens.Gap))
                    EbtPrimaryButton(
                        "Abrir vista previa",
                        {
                            error = openInCustomTab(context, url)
                        },
                        Modifier.fillMaxWidth(),
                        enabled = online,
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtSecondaryButton(
                        "Copiar enlace",
                        {
                            clipboard.setText(AnnotatedString(url))
                            Toast.makeText(context, "Enlace copiado", Toast.LENGTH_SHORT).show()
                        },
                        Modifier.fillMaxWidth(),
                    )
                }

                if (!online) {
                    EbtCard(padding = 14.dp) {
                        Text(
                            "Sin conexión no se puede abrir la tienda. El enlace se puede copiar y abrir después.",
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Muted,
                        )
                    }
                }

                val message = error
                if (message != null) {
                    EbtCard(padding = 14.dp) {
                        Text(
                            message,
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Danger,
                        )
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        EbtSecondaryButton("Reintentar", { error = openInCustomTab(context, url) })
                    }
                }

                EbtCard(padding = 14.dp) {
                    Text(
                        "La vista previa se abre en el navegador del teléfono con la barra de ExperienceBT. Se ve exactamente lo que ve el comprador, incluidos precios y disponibilidad en vivo.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                }
            }
        }
    }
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
