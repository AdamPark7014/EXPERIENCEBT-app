package mx.experiencebt.mobile

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.fragment.app.FragmentActivity
import mx.experiencebt.mobile.nav.PendingDeepLink
import mx.experiencebt.mobile.ui.App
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
        // La app siempre es oscura: hora, señal y batería van en claro aunque el teléfono esté en tema claro.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        PendingDeepLink.ingest(intent)
        setContent {
            EbtTheme {
                ConAncho { App() }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        PendingDeepLink.ingest(intent)
    }
}
