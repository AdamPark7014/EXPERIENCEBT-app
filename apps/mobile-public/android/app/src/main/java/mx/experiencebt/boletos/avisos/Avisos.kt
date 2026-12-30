package mx.experiencebt.boletos.avisos

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import mx.experiencebt.boletos.MainActivity
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.data.Apertura
import mx.experiencebt.boletos.data.AvisoApertura
import mx.experiencebt.boletos.data.AvisosEvento
import mx.experiencebt.boletos.data.Cartera
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.data.OrdenGuardada
import java.time.Instant

/**
 * «Avisarme cuando abra» con notificaciones locales (no hay push en la API): T−24 h, T−10 min y T. Se programan con
 * `AlarmManager.setWindow` (ventana de 1 min, sin pedir `SCHEDULE_EXACT_ALARM`) y se reprograman al reiniciar el
 * teléfono y al actualizar la app ([ReceptorArranque]).
 */
object AvisosApertura {
    private const val PREFS = "avisos"
    private const val CANAL = "apertura"
    private const val CANAL_EVENTOS = "eventos"
    const val EXTRA_ABRIR = "abrir"

    /** `host|slug` del evento del aviso: tocarlo abre ese evento. */
    const val EXTRA_EVENTO = "evento"
    private const val GUARDADO = "guardado:"

    fun activo(ctx: Context): Boolean = prefs(ctx).getBoolean("activo", false)

    fun apertura(ctx: Context): Instant? =
        prefs(ctx).getLong("apertura", 0L).takeIf { it > 0 }?.let(Instant::ofEpochMilli)

    /** El teléfono deja mostrar notificaciones (permiso en Android 13+ y canal sin apagar). */
    fun permitidas(ctx: Context): Boolean {
        val permiso = Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        return permiso && NotificationManagerCompat.from(ctx).areNotificationsEnabled()
    }

    fun activar(ctx: Context, apertura: Instant, evento: String) {
        prefs(ctx).edit().putBoolean("activo", true).putLong("apertura", apertura.toEpochMilli()).putString("evento", evento).apply()
        programar(ctx)
    }

    fun desactivar(ctx: Context) {
        prefs(ctx).edit().putBoolean("activo", false).apply()
        cancelar(ctx)
    }

    /**
     * En cada carga del evento: si la hora de apertura cambió se reprograma; si la venta ya abrió se cancela todo.
     * Devuelve si los avisos siguen activos.
     */
    fun sincronizar(ctx: Context, apertura: Instant?, puedeComprar: Boolean): Boolean {
        if (!activo(ctx)) return false
        if (puedeComprar) {
            desactivar(ctx)
            return false
        }
        if (apertura != null && apertura != apertura(ctx)) {
            prefs(ctx).edit().putLong("apertura", apertura.toEpochMilli()).apply()
            programar(ctx)
        }
        return true
    }

    /** Programa los avisos que aún no pasan (y cancela los demás). */
    fun programar(ctx: Context) {
        cancelar(ctx)
        if (!activo(ctx)) return
        val apertura = apertura(ctx) ?: return
        val evento = prefs(ctx).getString("evento", null) ?: return
        val alarmas = ctx.getSystemService(AlarmManager::class.java) ?: return
        Apertura.avisos(apertura, evento, Instant.now()).forEach { a ->
            val pi = pendiente(ctx, a.id, a.titulo, a.texto)
            alarmas.setWindow(AlarmManager.RTC_WAKEUP, a.cuando.toEpochMilli(), 60_000L, pi)
        }
    }

    /**
     * Ronda 9 §2.6: un evento guardado que aún no vende avisa una vez, al abrir la venta: «{evento} ya está a la
     * venta». Sin permiso de notificaciones no se muestra nada (el corazón igual guarda). Con [completo] (app
     * ExperienceBT, donde no hay un evento principal) avisa también un día y 10 minutos antes.
     */
    fun programarGuardado(ctx: Context, llave: String, evento: String, cuando: Instant, completo: Boolean) {
        cancelarGuardado(ctx, llave)
        if (!cuando.isAfter(Instant.now())) return
        // Se guarda para volver a programarlo al reiniciar el teléfono.
        prefs(ctx).edit().putString(GUARDADO + llave, "${cuando.toEpochMilli()}|$completo|$evento").apply()
        ponerGuardado(ctx, llave, evento, cuando, completo)
    }

    private fun ponerGuardado(ctx: Context, llave: String, evento: String, cuando: Instant, completo: Boolean) {
        val alarmas = ctx.getSystemService(AlarmManager::class.java) ?: return
        val lista = if (completo) {
            // Cada aviso se lee solo en la pantalla bloqueada: lleva el nombre del evento en el título.
            Apertura.avisos(cuando, evento, Instant.now()).map { if (it.id == 1) it else it.copy(titulo = "$evento: ${it.titulo.replaceFirstChar(Char::lowercase)}") }
        } else {
            listOf(AvisoApertura(3, cuando, "$evento ya está a la venta", "Abre la app para elegir tus boletos."))
        }
        lista.forEach { a ->
            alarmas.setWindow(
                AlarmManager.RTC_WAKEUP, a.cuando.toEpochMilli(), 60_000L, pendiente(ctx, idGuardado(llave, a.id), a.titulo, a.texto, evento = llave),
            )
        }
    }

    fun cancelarGuardado(ctx: Context, llave: String) {
        prefs(ctx).edit().remove(GUARDADO + llave).apply()
        val alarmas = ctx.getSystemService(AlarmManager::class.java) ?: return
        (1..3).forEach { alarmas.cancel(pendiente(ctx, idGuardado(llave, it), "", "")) }
    }

    /** Al reiniciar el teléfono: los eventos guardados que aún no abren vuelven a tener sus avisos. */
    fun reprogramarGuardados(ctx: Context) {
        prefs(ctx).all.forEach { (k, v) ->
            if (!k.startsWith(GUARDADO)) return@forEach
            val partes = (v as? String)?.split('|', limit = 3)?.takeIf { it.size == 3 }
            val cuando = partes?.get(0)?.toLongOrNull()?.let(Instant::ofEpochMilli)
            if (partes == null || cuando == null || !cuando.isAfter(Instant.now())) {
                prefs(ctx).edit().remove(k).apply()
            } else {
                ponerGuardado(ctx, k.removePrefix(GUARDADO), partes[2], cuando, partes[1] == "true")
            }
        }
    }

    /** Ids lejos de los de la apertura (1–3) y de los eventos con boleto (desde 2,000,000): tres por evento guardado. */
    private fun idGuardado(llave: String, aviso: Int): Int = 10_000 + ((llave.hashCode() and 0x3FFFFFFF) % 160_000) * 3 + aviso

    // --- Turno en la fila virtual ---

    private const val ID_TURNO = 5
    const val DESTINO_FILA = "fila"

    /** `host|slug` del aviso, si es de una tienda permitida. */
    fun eventoDe(i: Intent?): Pair<String, String>? =
        i?.getStringExtra(EXTRA_EVENTO)?.split('|', limit = 2)?.takeIf { it.size == 2 && Catalogo.permitido(it[0]) && it[1].isNotBlank() }?.let { it[0] to it[1] }

    /** Avisa antes de lo estimado: la fila puede ir más rápido, y un turno perdido vuelve al final. */
    fun programarTurno(ctx: Context, evento: String, etaSegundos: Long) {
        val alarmas = ctx.getSystemService(AlarmManager::class.java) ?: return
        val pi = pendiente(ctx, ID_TURNO, "Tu turno se acerca", "Abre la app para no perder tu lugar en la fila.", DESTINO_FILA, evento)
        alarmas.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + esperaTurno(etaSegundos) * 1000, pi)
    }

    internal fun esperaTurno(etaSegundos: Long): Long = (etaSegundos * 3 / 4).coerceAtLeast(15)

    fun cancelarTurno(ctx: Context) {
        ctx.getSystemService(AlarmManager::class.java)?.cancel(pendiente(ctx, ID_TURNO, "", ""))
        NotificationManagerCompat.from(ctx).cancel(ID_TURNO)
    }

    /** El turno llegó con la app atrás pero viva: se dice en el momento. */
    fun avisarTurno(ctx: Context, evento: String, titulo: String, texto: String) {
        cancelarTurno(ctx)
        mostrar(ctx, ID_TURNO, titulo, texto, DESTINO_FILA, evento)
    }

    private fun cancelar(ctx: Context) {
        val alarmas = ctx.getSystemService(AlarmManager::class.java) ?: return
        (1..3).forEach { id -> alarmas.cancel(pendiente(ctx, id, "", "")) }
    }

    // --- Avisos de los eventos con boleto (interruptor «Avisos» de Tu cuenta) ---

    fun eventosActivos(ctx: Context): Boolean = prefs(ctx).getBoolean("eventos", false) && permitidas(ctx)

    /** Enciende o apaga los avisos de los eventos con boleto y los (re)programa. */
    fun activarEventos(ctx: Context, si: Boolean, ordenes: List<OrdenGuardada>) {
        prefs(ctx).edit().putBoolean("eventos", si).apply()
        programarEventos(ctx, ordenes)
    }

    /** Vuelve a programar según las compras de hoy; un boleto quitado o reembolsado deja de avisar. */
    fun programarEventos(ctx: Context, ordenes: List<OrdenGuardada>) {
        val alarmas = ctx.getSystemService(AlarmManager::class.java) ?: return
        prefs(ctx).getStringSet("eventosIds", emptySet()).orEmpty().mapNotNull { it.toIntOrNull() }
            .forEach { alarmas.cancel(pendiente(ctx, it, "", "", "cartera")) }
        val lista = if (prefs(ctx).getBoolean("eventos", false)) AvisosEvento.de(ordenes, Instant.now()) else emptyList()
        lista.forEach { a ->
            alarmas.setWindow(AlarmManager.RTC_WAKEUP, a.cuando.toEpochMilli(), 60_000L, pendiente(ctx, a.id, a.titulo, a.texto, "cartera"))
        }
        prefs(ctx).edit().putStringSet("eventosIds", lista.map { it.id.toString() }.toSet()).apply()
    }

    private fun pendiente(ctx: Context, id: Int, titulo: String, texto: String, abrir: String = "comprar", evento: String? = null): PendingIntent {
        val i = Intent(ctx, ReceptorAviso::class.java)
            .setAction("mx.experiencebt.boletos.AVISO_$id")
            .putExtra("id", id)
            .putExtra("titulo", titulo)
            .putExtra("texto", texto)
            .putExtra(EXTRA_ABRIR, abrir)
            .putExtra(EXTRA_EVENTO, evento)
        return PendingIntent.getBroadcast(ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    internal fun mostrar(ctx: Context, id: Int, titulo: String, texto: String, destino: String = "comprar", evento: String? = null) {
        // Tras el último aviso ya no queda nada programado: el botón vuelve a «Avisarme».
        if (id == 3) prefs(ctx).edit().putBoolean("activo", false).apply()
        if (!permitidas(ctx) || titulo.isBlank()) return
        val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
        val deEvento = destino == "cartera"
        val canal = if (deEvento) CANAL_EVENTOS else CANAL
        nm.createNotificationChannel(
            if (deEvento) {
                NotificationChannel(canal, "Tus eventos", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Te avisa un día antes y dos horas antes de los eventos con boleto."
                }
            } else {
                NotificationChannel(canal, "Apertura de la venta", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Te avisa un día antes, 10 minutos antes y cuando abre la venta."
                }
            },
        )
        // Tocar el aviso abre Comprar, o Mis boletos si es de un evento con boleto.
        val abrir = Intent(ctx, MainActivity::class.java)
            .putExtra(EXTRA_ABRIR, destino)
            .putExtra(EXTRA_EVENTO, evento)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val tocar = PendingIntent.getActivity(ctx, 100 + id, abrir, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(ctx, canal)
            .setSmallIcon(R.drawable.ic_aviso)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_EVENT)
            .setAutoCancel(true)
            .setContentIntent(tocar)
            .build()
        // Revisión explícita junto a notify() (Android 13+): el permiso pudo retirarse desde Ajustes.
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        try {
            NotificationManagerCompat.from(ctx).notify(id, n)
        } catch (_: SecurityException) {
            // Permiso retirado entre la revisión y el aviso: no hay nada que mostrar.
        }
    }

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}

/** Recibe la alarma de un aviso (solo de esta app: no exportado). */
class ReceptorAviso : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        AvisosApertura.mostrar(
            context,
            intent.getIntExtra("id", 0),
            intent.getStringExtra("titulo").orEmpty(),
            intent.getStringExtra("texto").orEmpty(),
            intent.getStringExtra(AvisosApertura.EXTRA_ABRIR) ?: "comprar",
            intent.getStringExtra(AvisosApertura.EXTRA_EVENTO),
        )
    }
}

/** Al reiniciar el teléfono o actualizar la app, las alarmas se pierden: se vuelven a programar. */
class ReceptorArranque : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> {
                AvisosApertura.programar(context)
                AvisosApertura.reprogramarGuardados(context)
                AvisosApertura.programarEventos(context, Cartera(context).ordenes.value)
            }
        }
    }
}
