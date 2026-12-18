package mx.experiencebt.boletos.ui.util

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.CalendarContract
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import java.time.Instant

/** Salidas al sistema: mapas, calendario, pestaña segura de pago y compartir. */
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

    fun compartir(ctx: Context, texto: String) {
        val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto)
        ctx.startActivity(Intent.createChooser(i, null))
    }
}
