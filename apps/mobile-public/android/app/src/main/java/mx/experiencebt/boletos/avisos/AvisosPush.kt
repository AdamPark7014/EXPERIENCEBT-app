package mx.experiencebt.boletos.avisos

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.suspendCancellableCoroutine
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.MainActivity
import mx.experiencebt.boletos.R
import kotlin.coroutines.resume

/**
 * Avisos push (ola 3): «{evento} ya está a la venta» de lo guardado y «Hoy es {evento}» de lo comprado. Los manda la
 * API (`POST /devices` con la lista completa del teléfono). Firebase se arranca a mano con los datos de la build
 * (`FCM_*`, secretos de CI, nunca en el repo): sin ellos la app sigue con los avisos locales y nada más.
 */
object AvisosPush {
    const val CANAL = "avisos"
    private const val PREFS = "avisos-push"

    val configurado: Boolean
        get() = BuildConfig.FCM_APP_ID.isNotBlank() && BuildConfig.FCM_API_KEY.isNotBlank() && BuildConfig.FCM_PROJECT_ID.isNotBlank()

    fun iniciar(ctx: Context): Boolean {
        if (!configurado) return false
        crearCanal(ctx)
        if (FirebaseApp.getApps(ctx).isEmpty()) {
            val opciones = FirebaseOptions.Builder()
                .setApplicationId(BuildConfig.FCM_APP_ID)
                .setApiKey(BuildConfig.FCM_API_KEY)
                .setProjectId(BuildConfig.FCM_PROJECT_ID)
                .setGcmSenderId(BuildConfig.FCM_SENDER_ID)
                .build()
            runCatching { FirebaseApp.initializeApp(ctx.applicationContext, opciones) }.onFailure { return false }
        }
        return true
    }

    /** Token FCM del teléfono, o null si Firebase no está o no respondió. */
    suspend fun token(ctx: Context): String? {
        if (!iniciar(ctx)) return null
        return suspendCancellableCoroutine { cont ->
            runCatching {
                FirebaseMessaging.getInstance().token.addOnCompleteListener { t ->
                    cont.resume(if (t.isSuccessful) t.result?.takeIf { it.length >= 20 } else null)
                }
            }.onFailure { cont.resume(null) }
        }
    }

    /** Firma de lo último que se registró: si no cambió, no se vuelve a mandar (salvo cada 7 días). */
    fun yaRegistrado(ctx: Context, firma: String, ahora: Long): Boolean {
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        return p.getString("firma", null) == firma && ahora - p.getLong("en", 0L) < 7L * 24 * 3600 * 1000
    }

    fun marcarRegistrado(ctx: Context, firma: String, ahora: Long) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("firma", firma).putLong("en", ahora).apply()
    }

    fun olvidarRegistro(ctx: Context) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
    }

    /** `host|slug` de los datos de un aviso de venta. */
    fun de(host: String?, slug: String?): String? = if (host.isNullOrBlank() || slug.isNullOrBlank()) null else "$host|$slug"

    internal fun crearCanal(ctx: Context) {
        ctx.getSystemService(NotificationManager::class.java)?.createNotificationChannel(
            NotificationChannel(CANAL, "Avisos de tus eventos", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "Cuando abre la venta de lo que guardaste y el día de tu evento."
            },
        )
    }

    internal fun mostrar(ctx: Context, titulo: String, texto: String, tipo: String?, evento: String? = null) {
        if (titulo.isBlank()) return
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        crearCanal(ctx)
        val abrir = Intent(ctx, MainActivity::class.java)
            .putExtra(AvisosApertura.EXTRA_ABRIR, if (tipo == "boleto") "cartera" else "comprar")
            .putExtra(AvisosApertura.EXTRA_EVENTO, evento)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val id = 500_000 + ((titulo + texto).hashCode() and 0xFFFF)
        val tocar = PendingIntent.getActivity(ctx, id, abrir, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(ctx, CANAL)
            .setSmallIcon(R.drawable.ic_aviso)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_EVENT)
            .setAutoCancel(true)
            .setContentIntent(tocar)
            .build()
        try {
            NotificationManagerCompat.from(ctx).notify(id, n)
        } catch (_: SecurityException) {
            // Permiso retirado entre la revisión y el aviso.
        }
    }
}

/** Recibe los avisos con la app abierta (en segundo plano los pinta el sistema en el canal «avisos»). */
class ServicioAvisos : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        // El token cambió: la próxima vez que abra la app se registra de nuevo.
        AvisosPush.olvidarRegistro(applicationContext)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val n = message.notification
        AvisosPush.mostrar(applicationContext, n?.title.orEmpty(), n?.body.orEmpty(), message.data["tipo"], AvisosPush.de(message.data["host"], message.data["slug"]))
    }
}
