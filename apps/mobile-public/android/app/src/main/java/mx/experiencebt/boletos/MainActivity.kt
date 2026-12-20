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
import mx.experiencebt.boletos.avisos.AvisosApertura
import mx.experiencebt.boletos.data.Cartera
import mx.experiencebt.boletos.ui.AppBoletos
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Pestana
import mx.experiencebt.boletos.ui.theme.Apariencia
import mx.experiencebt.boletos.ui.theme.TemaBoletos

class BoletosApp : Application()

class MainActivity : ComponentActivity() {
    private val modelo: AppModelo by viewModels()
    private var ordenPorAbrir by mutableStateOf<String?>(null)
    private var pestanaPorAbrir by mutableStateOf<Pestana?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        if (BuildConfig.DEMO && intent?.getBooleanExtra("vacio", false) == true) mx.experiencebt.boletos.ui.Demo.vacio = true
        // Antes de crear el modelo: la pantalla de muestra decide qué datos de muestra se preparan.
        if (BuildConfig.DEMO) mx.experiencebt.boletos.ui.Demo.pantalla = intent?.getStringExtra("pantalla")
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
                AppBoletos(
                    modelo, ordenPorAbrir, pestanaPorAbrir,
                    pantallaDemo = if (BuildConfig.DEMO) mx.experiencebt.boletos.ui.Demo.pantalla else null,
                ) { ordenPorAbrir = null; pestanaPorAbrir = null }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        manejar(intent)
    }

    /** Enlace del correo de compra: guarda el boleto y lo abre. El aviso de apertura abre Comprar. */
    private fun manejar(intent: Intent?) {
        // Capturas del capataz en CI (solo la variante DEMO): `-e pestana comprar|cartera|info`, `--ez boleto true` y `-e apariencia claro|oscuro`.
        if (BuildConfig.DEMO && intent != null) {
            pestanaPorAbrir = when (intent.getStringExtra("pestana")) {
                "comprar" -> Pestana.Boletos
                "cartera" -> Pestana.Cartera
                "info" -> Pestana.Info
                else -> null
            }
            if (intent.getBooleanExtra("boleto", false)) ordenPorAbrir = mx.experiencebt.boletos.ui.Demo.ORDEN
            // `-e pantalla orden-fallida|orden-reembolsada`: abre esa orden de muestra (las demás pantallas las abre la app).
            mx.experiencebt.boletos.ui.Demo.ordenPorAbrir?.let { ordenPorAbrir = it }
            when (intent.getStringExtra("apariencia")) {
                "oscuro" -> modelo.cambiarApariencia(Apariencia.Oscuro)
                "claro" -> modelo.cambiarApariencia(Apariencia.Claro)
            }
        }
        if (intent?.getStringExtra(AvisosApertura.EXTRA_ABRIR) == "comprar") pestanaPorAbrir = Pestana.Boletos
        val datos = intent?.dataString ?: return
        val leido = Cartera.leerEnlace(datos) ?: return
        if (modelo.agregarDesdeEnlace(datos)) ordenPorAbrir = leido.second
    }
}
