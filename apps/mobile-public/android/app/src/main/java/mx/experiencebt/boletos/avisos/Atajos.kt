package mx.experiencebt.boletos.avisos

import android.content.Context
import android.content.Intent
import androidx.annotation.DrawableRes
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import mx.experiencebt.boletos.MainActivity
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.data.OrdenGuardada

/**
 * Atajos del ícono (dejarlo presionado): el QR del próximo evento por su nombre, Mis boletos y buscar o comprar. En la
 * puerta nadie quiere buscar su boleto dentro de la app.
 */
object Atajos {
    const val ABRIR_ORDEN = "orden"
    const val ABRIR_BUSCAR = "buscar"
    const val EXTRA_ORDEN = "orden"

    data class Atajo(val id: String, val corto: String, val largo: String, val abrir: String, val orden: String? = null)

    /** El boleto que sigue: el del evento más próximo con su QR ya guardado. */
    fun siguiente(ordenes: List<OrdenGuardada>, ahora: Long): OrdenGuardada? =
        ordenes.filter { it.pagada && it.qrListo && !it.pasada(ahora) }.minByOrNull { it.iniciaEn?.toEpochMilli() ?: Long.MAX_VALUE }

    /** Los que tocan hoy, en orden. Sin un boleto que ya abra su QR, el primero no sale. */
    fun de(ordenes: List<OrdenGuardada>, variosEventos: Boolean, ahora: Long): List<Atajo> = buildList {
        siguiente(ordenes, ahora)?.let { o ->
            val cuando = if (o.variosDias) o.fechas else o.iniciaEn?.let { o.reloj.corta(it) }.orEmpty()
            add(Atajo("boleto", o.titulo, listOf(o.titulo, cuando).filter { it.isNotBlank() }.joinToString(" · "), ABRIR_ORDEN, o.publicId))
        }
        add(Atajo("cartera", "Mis boletos", "Mis boletos", "cartera"))
        add(if (variosEventos) Atajo("buscar", "Buscar eventos", "Buscar eventos", ABRIR_BUSCAR) else Atajo("comprar", "Comprar", "Comprar boletos", "comprar"))
    }

    fun poner(ctx: Context, atajos: List<Atajo>) {
        val lista = atajos.mapIndexed { i, a ->
            ShortcutInfoCompat.Builder(ctx, a.id)
                .setShortLabel(a.corto)
                .setLongLabel(a.largo)
                .setIcon(IconCompat.createWithResource(ctx, icono(a.id)))
                .setRank(i)
                .setIntent(
                    Intent(ctx, MainActivity::class.java).setAction(Intent.ACTION_VIEW)
                        .putExtra(AvisosApertura.EXTRA_ABRIR, a.abrir).putExtra(EXTRA_ORDEN, a.orden),
                )
                .build()
        }
        // Algunos lanzadores no los admiten o los limitan: la app sigue igual sin ellos.
        runCatching { ShortcutManagerCompat.setDynamicShortcuts(ctx, lista) }
    }

    @DrawableRes
    private fun icono(id: String): Int = when (id) {
        "boleto" -> R.drawable.atajo_qr
        "buscar" -> R.drawable.atajo_buscar
        else -> R.drawable.atajo_boletos
    }
}
