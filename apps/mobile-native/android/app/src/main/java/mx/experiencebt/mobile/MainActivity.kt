package mx.experiencebt.mobile

import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.fragment.app.FragmentActivity
import mx.experiencebt.mobile.nav.PendingDeepLink
import mx.experiencebt.mobile.ui.App
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtTheme
import mx.experiencebt.mobile.ui.components.ConAncho

/**
 * `FragmentActivity` y no `ComponentActivity`: `BiometricPrompt` lo exige.
 * `singleTask` en el manifest hace que un deep link con la app abierta llegue
 * por `onNewIntent` en vez de abrir una segunda instancia.
 */
class MainActivity : FragmentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        EbtColors.oscuro = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
        enableEdgeToEdge(barras(), barras())
        PendingDeepLink.ingest(intent)
        setContent {
            EbtTheme {
                ConAncho { App() }
            }
        }
    }

    /** Hora, senal y bateria en el tono contrario al fondo. */
    private fun barras() =
        if (EbtColors.oscuro) SystemBarStyle.dark(Color.TRANSPARENT) else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        PendingDeepLink.ingest(intent)
    }
}
