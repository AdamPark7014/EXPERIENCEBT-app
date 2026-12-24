package mx.experiencebt.boletos.ui.util

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.CalendarContract
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import java.time.Instant

/** Salidas al sistema: mapas, calendario, pestaña segura de pago, compartir, correo, WhatsApp y portapapeles. */
object Acciones {
    fun abrirMapa(ctx: Context, consulta: String) {
        val geo = Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(consulta)))
        try {
            ctx.startActivity(geo)
        } catch (_: ActivityNotFoundException) {
            abrirWeb(ctx, "https://maps.google.com/?q=" + Uri.encode(consulta))
        }
    }

    fun agendar(ctx: Context, titulo: String, cuando: Instant, enlace: String) {
        val i = Intent(Intent.ACTION_INSERT)
            .setData(CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.Events.TITLE, titulo)
            .putExtra(CalendarContract.Events.DESCRIPTION, "Compra tus boletos en la app de ExperienceBT o en $enlace")
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, cuando.toEpochMilli())
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, cuando.toEpochMilli() + 30 * 60_000)
        try {
            ctx.startActivity(i)
        } catch (_: ActivityNotFoundException) {
            abrirWeb(ctx, enlace)
        }
    }

    /** Pestaña del sistema (Custom Tabs): el cobro (CentumPay u otra pasarela) nunca va en un WebView. */
    fun abrirWeb(ctx: Context, url: String) {
        val tab = CustomTabsIntent.Builder()
            .setShowTitle(true)
            .setDefaultColorSchemeParams(CustomTabColorSchemeParams.Builder().setToolbarColor(0xFF0B0D10.toInt()).build())
            .build()
        try {
            tab.launchUrl(ctx, Uri.parse(url))
        } catch (_: ActivityNotFoundException) {
            ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        }
    }

    private const val APP_EQUIPO = "mx.experiencebt.mobile"

    /** La app del equipo está instalada en este teléfono. */
    fun hayAppEquipo(ctx: Context): Boolean = ctx.packageManager.getLaunchIntentForPackage(APP_EQUIPO) != null

    fun abrirAppEquipo(ctx: Context): Boolean {
        val i = ctx.packageManager.getLaunchIntentForPackage(APP_EQUIPO) ?: return false
        ctx.startActivity(i)
        return true
    }

    fun compartir(ctx: Context, texto: String) {
        val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto)
        ctx.startActivity(Intent.createChooser(i, null))
    }

    /** WhatsApp de soporte con el mensaje inicial (wa.me abre la app o la web). */
    fun whatsapp(ctx: Context, numero: String, texto: String) {
        val i = Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$numero?text=" + Uri.encode(texto)))
        try {
            ctx.startActivity(i)
        } catch (_: ActivityNotFoundException) {
            abrirWeb(ctx, "https://wa.me/$numero")
        }
    }

    /** Correo de soporte con asunto y cuerpo ya escritos. Devuelve false si no hay app de correo. */
    fun escribirCorreo(ctx: Context, para: String, asunto: String, cuerpo: String): Boolean {
        val i = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:"))
            .putExtra(Intent.EXTRA_EMAIL, arrayOf(para))
            .putExtra(Intent.EXTRA_SUBJECT, asunto)
            .putExtra(Intent.EXTRA_TEXT, cuerpo)
        return try {
            ctx.startActivity(i)
            true
        } catch (_: ActivityNotFoundException) {
            false
        }
    }

    /** «Abrir mi correo»: la bandeja de la app de correo del teléfono. Devuelve false si no hay ninguna. */
    fun abrirCorreo(ctx: Context): Boolean {
        val i = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_EMAIL)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            ctx.startActivity(i)
            true
        } catch (_: ActivityNotFoundException) {
            false
        }
    }

    /** Copia un dato (folio) al portapapeles. */
    fun copiar(ctx: Context, etiqueta: String, texto: String) {
        val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText(etiqueta, texto))
    }
}
