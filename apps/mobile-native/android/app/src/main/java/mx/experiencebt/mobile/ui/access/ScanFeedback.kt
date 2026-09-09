package mx.experiencebt.mobile.ui.access

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import mx.experiencebt.mobile.core.model.ScanVerdict

/**
 * Aviso fisico del veredicto. En una puerta de noche, con ruido, el operador no
 * lee: siente y oye. Por eso cada caso vibra distinto y suena distinto.
 *
 * Sin permiso VIBRATE: se usa la retroalimentacion haptica de la vista, que
 * respeta los ajustes del sistema y no necesita permiso.
 */
class ScanFeedback(private val view: View) {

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
        val modern = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
        when (verdict) {
            ScanVerdict.ADMITTED ->
                view.performHapticFeedback(if (modern) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY)
            ScanVerdict.EXITED ->
                view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
            ScanVerdict.OFFLINE_QUEUED -> {
                view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                view.postDelayed({ view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }, PULSE_GAP_MS)
            }
            else -> {
                val reject = if (modern) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS
                view.performHapticFeedback(reject)
                view.postDelayed({ view.performHapticFeedback(reject) }, PULSE_GAP_MS)
            }
        }
    }

    private fun beep(verdict: ScanVerdict) {
        val generator = tone() ?: return
        val (type, duration) = when (verdict) {
            ScanVerdict.ADMITTED -> ToneGenerator.TONE_PROP_ACK to 160
            ScanVerdict.EXITED -> ToneGenerator.TONE_PROP_BEEP to 140
            ScanVerdict.OFFLINE_QUEUED -> ToneGenerator.TONE_PROP_PROMPT to 200
            else -> ToneGenerator.TONE_PROP_NACK to 350
        }
        runCatching { generator.startTone(type, duration) }
    }

    fun release() {
        runCatching { tone?.release() }
        tone = null
    }

    private companion object {
        const val TONE_VOLUME = 90
        const val PULSE_GAP_MS = 130L
    }
}

@Composable
fun rememberScanFeedback(soundEnabled: Boolean): ScanFeedback {
    val view = LocalView.current
    val feedback = remember(view) { ScanFeedback(view) }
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
