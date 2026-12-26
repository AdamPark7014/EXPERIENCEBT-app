package mx.experiencebt.mobile.ui.access

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.WindowManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import mx.experiencebt.mobile.core.model.ScanVerdict

/**
 * Aviso fisico del veredicto. En una puerta de noche, con ruido, el operador no
 * lee: siente y oye. Por eso cada caso vibra distinto y suena distinto.
 *
 * Vibra con el motor, no con el toque de la vista: ese lo apagan los ajustes de
 * «vibrar al tocar» y un rechazo tiene que sentirse aunque nadie mire.
 */
class ScanFeedback(context: Context) {

    private val motor: Vibrator? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) context.getSystemService(VibratorManager::class.java)?.defaultVibrator
        else @Suppress("DEPRECATION") context.getSystemService(Vibrator::class.java)

    var soundEnabled: Boolean = true

    private var tone: ToneGenerator? = null

    private fun tone(): ToneGenerator? {
        tone?.let { return it }
        // En algunos equipos el constructor lanza si el motor de audio esta ocupado.
        val created = runCatching { ToneGenerator(AudioManager.STREAM_MUSIC, TONE_VOLUME) }.getOrNull()
        tone = created
        return created
    }

    fun play(verdict: ScanVerdict) {
        haptic(verdict)
        if (soundEnabled) beep(verdict)
    }

    private fun haptic(verdict: ScanVerdict) {
        // Pausa, golpe, pausa, golpe…
        val ritmo = when (verdict) {
            ScanVerdict.ADMITTED -> longArrayOf(0, 60)
            ScanVerdict.EXITED -> longArrayOf(0, 40, 70, 40)
            ScanVerdict.OFFLINE_QUEUED -> longArrayOf(0, 140)
            else -> longArrayOf(0, 180, 80, 180, 80, 340)
        }
        runCatching {
            @Suppress("DEPRECATION")
            motor?.vibrate(
                VibrationEffect.createWaveform(ritmo, -1),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build(),
            )
        }
    }

    private fun beep(verdict: ScanVerdict) {
        val generator = tone() ?: return
        val (type, duration) = when (verdict) {
            ScanVerdict.ADMITTED -> ToneGenerator.TONE_PROP_ACK to 160
            ScanVerdict.EXITED -> ToneGenerator.TONE_PROP_BEEP to 140
            ScanVerdict.OFFLINE_QUEUED -> ToneGenerator.TONE_PROP_PROMPT to 200
            // Tres tonos que suben: no se parece a ningun otro aviso.
            else -> ToneGenerator.TONE_SUP_ERROR to 900
        }
        runCatching { generator.startTone(type, duration) }
    }

    fun release() {
        runCatching { tone?.release() }
        tone = null
    }

    private companion object {
        const val TONE_VOLUME = 100
    }
}

@Composable
fun rememberScanFeedback(soundEnabled: Boolean): ScanFeedback {
    val context = LocalContext.current
    val feedback = remember(context) { ScanFeedback(context) }
    feedback.soundEnabled = soundEnabled
    DisposableEffect(feedback) {
        onDispose { feedback.release() }
    }
    return feedback
}

/**
 * La pantalla no se apaga mientras el escaner esta montado: una fila de gente
 * esperando a que el operador despierte el telefono es tiempo perdido en puerta.
 * Se libera al salir de la pestana.
 */
@Composable
fun KeepScreenOn() {
    val context = LocalContext.current
    DisposableEffect(context) {
        val window = context.findActivity()?.window
        window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose { window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    }
}

tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}
