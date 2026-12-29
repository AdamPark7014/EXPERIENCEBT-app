package mx.experiencebt.boletos.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Shader
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import androidx.compose.ui.graphics.asAndroidBitmap
import mx.experiencebt.boletos.MainActivity
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.avisos.Atajos
import mx.experiencebt.boletos.avisos.AvisosApertura
import mx.experiencebt.boletos.data.Cartera
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.TuDia
import mx.experiencebt.boletos.data.cliente.Encuadre
import mx.experiencebt.boletos.ui.components.Imagenes
import mx.experiencebt.boletos.ui.theme.TemaCliente
import java.io.File
import java.time.Instant

/** Lo que enseña el widget. Función pura: sale de la orden y de la hora. */
data class CaraWidget(val orden: String, val cuenta: String, val titulo: String, val cuando: String, val lugar: String) {
    companion object {
        fun de(o: OrdenGuardada, ahora: Instant): CaraWidget {
            val pase = o.pases?.pases?.singleOrNull()
            return CaraWidget(
                orden = o.publicId,
                cuenta = TuDia.cuenta(o.iniciaEn, o.termina?.let(Instant::ofEpochMilli) ?: o.detalle?.eventoTermina, ahora, o.reloj) ?: "Tu boleto",
                titulo = o.titulo,
                cuando = if (o.variosDias) o.fechas else o.iniciaEn?.let { o.reloj.corta(it) }.orEmpty(),
                lugar = pase?.lugar ?: if (o.accesos == 1) "1 boleto" else "${o.accesos} boletos",
            )
        }
    }
}

/**
 * «Tu próximo boleto» en la pantalla de inicio: el evento que sigue, con su foto y los colores de su cliente, cuánto falta
 * y su QR a un toque. Funciona sin señal: lee la cartera guardada y una copia chica de la foto.
 */
class WidgetBoleto : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, gestor: AppWidgetManager, ids: IntArray) = pintar(ctx, gestor, ids)

    override fun onAppWidgetOptionsChanged(ctx: Context, gestor: AppWidgetManager, id: Int, opciones: Bundle) = pintar(ctx, gestor, intArrayOf(id))

    companion object {
        private const val LADO_FOTO = 640

        private fun carpeta(ctx: Context) = File(ctx.noBackupFilesDir, "widget").apply { mkdirs() }
        private fun prefs(ctx: Context) = ctx.getSharedPreferences("widget", Context.MODE_PRIVATE)

        /** Vuelve a pintar los que haya puestos. [imagen]: la foto del evento de esa orden, si se conoce. */
        suspend fun actualizar(ctx: Context, siguiente: OrdenGuardada?, imagen: String?) {
            guardarFoto(ctx, siguiente, imagen)
            val gestor = AppWidgetManager.getInstance(ctx) ?: return
            val ids = runCatching { gestor.getAppWidgetIds(ComponentName(ctx, WidgetBoleto::class.java)) }.getOrNull() ?: return
            if (ids.isNotEmpty()) pintar(ctx, gestor, ids)
        }

        /** Una copia chica de la foto del evento que sigue. Un cartel con letras no sirve de fondo: se queda el color. */
        suspend fun guardarFoto(ctx: Context, o: OrdenGuardada?, imagen: String?) {
            val e = imagen?.takeIf { it.isNotBlank() }?.let { Encuadre.leer(it) }?.takeIf { !it.cartel } ?: return
            val clave = "${o?.publicId ?: return}|${e.src}|${e.x},${e.y}"
            val archivo = File(carpeta(ctx), "foto.jpg")
            if (prefs(ctx).getString("clave", null) == clave && archivo.exists()) return
            val mapa = if (e.src.startsWith("res:")) {
                Imagenes.recurso(ctx, e.src.removePrefix("res:")).takeIf { it != 0 }?.let { BitmapFactory.decodeResource(ctx.resources, it) }
            } else {
                Imagenes.cargar(ctx, e.src, LADO_FOTO)?.asAndroidBitmap()
            } ?: return
            runCatching {
                archivo.outputStream().use { mapa.compress(Bitmap.CompressFormat.JPEG, 82, it) }
                prefs(ctx).edit().putString("clave", clave).putString("orden", o.publicId).putInt("x", e.x).putInt("y", e.y).apply()
            }
        }

        private fun pintar(ctx: Context, gestor: AppWidgetManager, ids: IntArray) {
            val o = Atajos.siguiente(Cartera(ctx).ordenes.value, System.currentTimeMillis())
            ids.forEach { id ->
                val m = gestor.getAppWidgetOptions(id)
                val ancho = m.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250).coerceAtLeast(110)
                val alto = m.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 130).coerceAtLeast(80)
                runCatching { gestor.updateAppWidget(id, vista(ctx, o, ancho, alto)) }
            }
        }

        /** El widget de [ancho] × [alto] dp. */
        fun vista(ctx: Context, o: OrdenGuardada?, ancho: Int, alto: Int): RemoteViews {
            val v = RemoteViews(ctx.packageName, R.layout.widget_boleto)
            val angosto = ancho < 230
            val bajo = alto < 120
            val abrir = Intent(ctx, MainActivity::class.java).setAction(Intent.ACTION_VIEW)
            if (o == null) {
                v.setImageViewBitmap(R.id.widget_foto, fondo(null, 0xFF14171C.toInt(), 0xFF1D4ED8.toInt(), ancho, alto))
                v.setTextViewText(R.id.widget_cuenta, "ExperienceBT")
                v.setTextViewText(R.id.widget_titulo, "Tu próximo boleto")
                v.setTextViewText(R.id.widget_cuando, if (angosto) "Aparece aquí" else "Al comprar, aparece aquí con su QR")
                v.setViewVisibility(R.id.widget_lugar, View.GONE)
                v.setViewVisibility(R.id.widget_abrir, View.GONE)
                v.setContentDescription(R.id.widget_todo, "ExperienceBT. Tu próximo boleto aparecerá aquí.")
                abrir.putExtra(AvisosApertura.EXTRA_ABRIR, "cartera")
            } else {
                val c = CaraWidget.de(o, Instant.now())
                val profundo = color(o.marca?.let { TemaCliente.profundo(it.primario) }) ?: 0xFF15181D.toInt()
                val vivo = color(o.marca?.let { it.acento ?: it.primario }) ?: 0xFF1D4ED8.toInt()
                v.setImageViewBitmap(R.id.widget_foto, fondo(foto(ctx, o), profundo, vivo, ancho, alto))
                v.setTextViewText(R.id.widget_cuenta, c.cuenta)
                v.setTextViewText(R.id.widget_titulo, c.titulo)
                v.setTextViewText(R.id.widget_cuando, if (bajo && !angosto) listOf(c.cuenta, c.cuando).filter { it.isNotBlank() }.joinToString(" · ") else c.cuando)
                v.setTextViewText(R.id.widget_lugar, c.lugar)
                v.setViewVisibility(R.id.widget_lugar, if (bajo || angosto) View.GONE else View.VISIBLE)
                v.setViewVisibility(R.id.widget_abrir, if (angosto) View.GONE else View.VISIBLE)
                v.setContentDescription(R.id.widget_todo, "${c.titulo}. ${c.cuenta}. ${c.cuando}. ${c.lugar}. Abrir el código QR.")
                abrir.putExtra(AvisosApertura.EXTRA_ABRIR, Atajos.ABRIR_ORDEN).putExtra(Atajos.EXTRA_ORDEN, c.orden)
            }
            // De un renglón de alto solo caben dos líneas: el título y, junto a la fecha, cuánto falta.
            v.setViewVisibility(R.id.widget_cuenta, if (bajo) View.GONE else View.VISIBLE)
            v.setInt(R.id.widget_titulo, "setMaxLines", if (bajo) 1 else 2)
            v.setInt(R.id.widget_cuando, "setMaxLines", if (bajo) 1 else 2)
            // La caja no crece con la letra del teléfono: pasado de 1.3 el título se quedaba sin lugar.
            val letra = ctx.resources.configuration.fontScale.let { minOf(it, 1.3f) / it }
            fun medida(id: Int, sp: Float) = v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, sp * letra)
            medida(R.id.widget_titulo, if (angosto) 17f else 20f)
            medida(R.id.widget_cuenta, 13f)
            medida(R.id.widget_cuando, 14f)
            medida(R.id.widget_lugar, 13f)
            v.setOnClickPendingIntent(
                R.id.widget_todo, PendingIntent.getActivity(ctx, 7_001, abrir, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE),
            )
            return v
        }

        private fun color(hex: String?): Int? = hex?.removePrefix("#")?.toLongOrNull(16)?.let { (0xFF000000 or it).toInt() }

        private class Foto(val mapa: Bitmap, val x: Int, val y: Int)

        private fun foto(ctx: Context, o: OrdenGuardada): Foto? {
            val p = prefs(ctx)
            if (p.getString("orden", null) != o.publicId) return null
            val mapa = BitmapFactory.decodeFile(File(carpeta(ctx), "foto.jpg").path) ?: return null
            return Foto(mapa, p.getInt("x", 50), p.getInt("y", 50))
        }

        /** Foto bajo el degradado del cliente, como la tarjeta de Inicio. Chico: un widget no puede mandar imágenes grandes. */
        private fun fondo(f: Foto?, profundo: Int, vivo: Int, ancho: Int, alto: Int): Bitmap {
            val k = minOf(2f, 800f / ancho, 800f / alto)
            val w = (ancho * k).toInt().coerceAtLeast(1)
            val h = (alto * k).toInt().coerceAtLeast(1)
            val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val lienzo = Canvas(b)
            lienzo.drawColor(profundo)
            if (f != null) {
                val s = maxOf(w / f.mapa.width.toFloat(), h / f.mapa.height.toFloat())
                val fw = (f.mapa.width * s).toInt().coerceAtLeast(w)
                val fh = (f.mapa.height * s).toInt().coerceAtLeast(h)
                val x = Encuadre.corte(f.x, fw, w)
                val y = Encuadre.corte(f.y, fh, h)
                lienzo.drawBitmap(f.mapa, null, Rect(-x, -y, fw - x, fh - y), Paint(Paint.FILTER_BITMAP_FLAG))
            }
            fun con(c: Int, alfa: Float) = (c and 0x00FFFFFF) or ((alfa * 255).toInt() shl 24)
            val velo = Paint().apply {
                shader = LinearGradient(
                    0f, 0f, w.toFloat(), h.toFloat(), intArrayOf(con(profundo, 0.94f), con(profundo, 0.74f), con(vivo, 0.72f)), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP,
                )
            }
            lienzo.drawRect(0f, 0f, w.toFloat(), h.toFloat(), velo)
            return b
        }

        /** Se puede ofrecer desde la app (el lanzador lo admite y todavía no está puesto). */
        fun sePuedePoner(ctx: Context): Boolean {
            val gestor = AppWidgetManager.getInstance(ctx) ?: return false
            return gestor.isRequestPinAppWidgetSupported && gestor.getAppWidgetIds(ComponentName(ctx, WidgetBoleto::class.java)).isEmpty()
        }

        fun pedirPoner(ctx: Context) {
            runCatching { AppWidgetManager.getInstance(ctx)?.requestPinAppWidget(ComponentName(ctx, WidgetBoleto::class.java), null, null) }
        }
    }
}
