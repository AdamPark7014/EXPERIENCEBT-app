package mx.experiencebt.boletos

import android.app.Application
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.Cartera
import mx.experiencebt.boletos.ui.AppBoletos
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.theme.Apariencia
import mx.experiencebt.boletos.ui.theme.TemaBoletos

class BoletosApp : Application()

class MainActivity : ComponentActivity() {
    private val modelo: AppModelo by viewModels()
    private var ordenPorAbrir by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        manejar(intent)
        setContent {
            val apariencia by modelo.apariencia.collectAsStateWithLifecycle()
            val oscuro = apariencia == Apariencia.Oscuro ||
                (apariencia == Apariencia.Sistema && (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES)
            LaunchedEffect(oscuro) {
                val barra = if (oscuro) {
                    SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                } else {
                    SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)
                }
                enableEdgeToEdge(statusBarStyle = barra, navigationBarStyle = barra)
            }
            TemaBoletos(apariencia) {
                AppBoletos(modelo, ordenPorAbrir) { ordenPorAbrir = null }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        manejar(intent)
    }

    /** Enlace del correo de compra: guarda el boleto y lo abre. */
    private fun manejar(intent: Intent?) {
        val datos = intent?.dataString ?: return
        val leido = Cartera.leerEnlace(datos) ?: return
        if (modelo.agregarDesdeEnlace(datos)) ordenPorAbrir = leido.second
    }
}
