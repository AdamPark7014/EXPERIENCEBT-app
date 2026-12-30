package mx.experiencebt.boletos

import android.app.Application
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.avisos.Atajos
import mx.experiencebt.boletos.avisos.AvisosApertura
import mx.experiencebt.boletos.avisos.AvisosPush
import mx.experiencebt.boletos.data.Cartera
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.ui.PasoFila
import mx.experiencebt.boletos.ui.AppBoletos
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Pestana
import mx.experiencebt.boletos.ui.home.LocalAdelantar
import mx.experiencebt.boletos.ui.plataforma.AppPlataforma
import mx.experiencebt.boletos.ui.theme.Apariencia
import mx.experiencebt.boletos.ui.theme.TemaBoletos
import mx.experiencebt.mobile.EquipoVista

class BoletosApp : Application()

class MainActivity : ComponentActivity() {
    private val modelo: AppModelo by viewModels()
    private var cuentaPorAbrir by mutableStateOf(false)
    private var ordenPorAbrir by mutableStateOf<String?>(null)
    private var pestanaPorAbrir by mutableStateOf<Pestana?>(null)
    private var buscarPorAbrir by mutableStateOf(false)
    private var eventoPorAbrir by mutableStateOf<Pair<String, String>?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        if (BuildConfig.DEMO && intent?.getBooleanExtra("vacio", false) == true) mx.experiencebt.boletos.ui.Demo.vacio = true
        // Antes de crear el modelo: la pantalla de muestra decide qué datos de muestra se preparan.
        if (BuildConfig.DEMO) mx.experiencebt.boletos.ui.Demo.pantalla = intent?.getStringExtra("pantalla")
        // `-e cliente cartelera|marca`: cliente de muestra de la ronda 9 (cartelera de varios eventos o marca propia).
        if (BuildConfig.DEMO) mx.experiencebt.boletos.ui.Demo.busca = intent?.getStringExtra("busca").orEmpty()
        if (BuildConfig.DEMO) mx.experiencebt.boletos.ui.Demo.cliente = intent?.getStringExtra("cliente")
        mx.experiencebt.boletos.data.Api.version = BuildConfig.VERSION_NAME
        super.onCreate(savedInstanceState)
        // El teléfono va en vertical; una tableta gira como la tenga cada quien. Se decide aquí y con la medida del equipo, no
        // en el manifiesto: ahí la tableta acostada abría la app en una franja de teléfono y desde adentro parecía un teléfono.
        val deTelefono = android.content.res.Resources.getSystem().configuration.smallestScreenWidthDp < 600
        requestedOrientation = if (deTelefono) android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_FULL_USER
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
                mx.experiencebt.boletos.ui.components.barrasDelTema(window, oscuro)
            }
            TemaBoletos(apariencia, modelo.acento) { mx.experiencebt.boletos.ui.components.ConAncho {
                val pantalla = if (BuildConfig.DEMO) mx.experiencebt.boletos.ui.Demo.pantalla else null
                if (BuildConfig.DEMO && pantalla == "widget") {
                    val o = mx.experiencebt.boletos.avisos.Atajos.siguiente(modelo.cartera.ordenes.value, System.currentTimeMillis())
                    val e = modelo.cartelera.value.eventos.firstOrNull { !it.imagen.isNullOrBlank() }
                    val conMarca = o?.copy(titulo = e?.titulo ?: o.titulo, marca = mx.experiencebt.boletos.ui.theme.Marca("#7a1f5c", "#2b0f3a", "#ff7a45"))
                    mx.experiencebt.boletos.widget.MuestraWidget(conMarca, e?.imagen)
                    return@ConAncho
                }
                val listo = { ordenPorAbrir = null; pestanaPorAbrir = null; eventoPorAbrir = null; cuentaPorAbrir = false; buscarPorAbrir = false }
                val sesion by modelo.cuenta.collectAsStateWithLifecycle()
                val comoPublico by modelo.comoPublico.collectAsStateWithLifecycle()
                val trabajo = sesion?.takeIf { modelo.marketplace && !comoPublico && it.puesto.trabaja }
                if (trabajo != null) {
                    // Una cuenta del equipo abre directo los módulos de su puesto; sus boletos quedan a un toque.
                    key(trabajo.correo, trabajo.puesto) {
                        EquipoVista(
                            correo = trabajo.correo, rol = trabajo.puesto.clave, oscuro = oscuro, renovar = modelo::accesoEquipo,
                            verPublico = { modelo.verComoPublico(true) }, salir = modelo::salirCuenta,
                        )
                    }
                } else CompositionLocalProvider(LocalAdelantar provides remember(modelo) { { e -> modelo.adelantar(e.host, e.slug) } }) {
                    if (modelo.marketplace) {
                        AppPlataforma(modelo, ordenPorAbrir, pestanaPorAbrir, pantalla, eventoPorAbrir, cuentaPorAbrir, buscarPorAbrir, listo)
                    } else {
                        AppBoletos(
                            modelo, ordenPorAbrir, pestanaPorAbrir, pantallaDemo = pantalla, abrirEventoEnlace = eventoPorAbrir,
                            abrirCuenta = cuentaPorAbrir, alAbrirOrden = listo,
                        )
                    }
                }
            } }
        }
    }

    override fun onResume() {
        super.onResume()
        // Marca, ficha y cartelera del cliente: se refrescan si la copia tiene más de 30 min (ronda 9 §4.1).
        modelo.primerPlano()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        manejar(intent)
    }

    /** Lo que abre un enlace o un aviso es de comprador, aunque la cuenta sea del equipo. */
    private fun manejar(intent: Intent?) {
        abrirDe(intent)
        val demo = BuildConfig.DEMO && mx.experiencebt.boletos.ui.Demo.pantalla != null
        if (!demo && (ordenPorAbrir != null || pestanaPorAbrir != null || eventoPorAbrir != null || buscarPorAbrir)) modelo.verComoPublico(true)
    }

    /** Enlace del correo de compra: guarda el boleto y lo abre. El aviso de apertura abre Comprar. */
    private fun abrirDe(intent: Intent?) {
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
        // Avisos: los locales traen `abrir`; los push tocados en segundo plano traen los datos de FCM (`tipo`).
        when (intent?.getStringExtra(AvisosApertura.EXTRA_ABRIR) ?: intent?.getStringExtra("tipo")) {
            // Con la fila a la vista basta volver a la app; si se cerró, se abre el evento y «Pagar» retoma el lugar.
            AvisosApertura.DESTINO_FILA -> if (modelo.fila.value == PasoFila.Fuera) eventoPorAbrir = AvisosApertura.eventoDe(intent)
            "comprar", "venta" -> {
                val evento = intent?.getStringExtra(AvisosApertura.EXTRA_EVENTO) ?: AvisosPush.de(intent?.getStringExtra("host"), intent?.getStringExtra("slug"))
                val (host, slug) = evento?.split('|', limit = 2)?.takeIf { it.size == 2 } ?: listOf("", "")
                if (Catalogo.permitido(host) && slug.isNotBlank()) eventoPorAbrir = host to slug else pestanaPorAbrir = Pestana.Boletos
            }
            "cartera", "boleto" -> pestanaPorAbrir = Pestana.Cartera
            // Atajos del ícono. Un boleto que ya se quitó deja a la vista los demás.
            Atajos.ABRIR_ORDEN -> {
                val orden = intent?.getStringExtra(Atajos.EXTRA_ORDEN)?.let(modelo.cartera::buscar)
                if (orden != null) ordenPorAbrir = orden.publicId else pestanaPorAbrir = Pestana.Cartera
            }
            Atajos.ABRIR_BUSCAR -> buscarPorAbrir = true
        }
        val datos = intent?.dataString ?: return
        // Regreso de «Continuar con Google».
        if (modelo.terminarAcceso(datos)) {
            cuentaPorAbrir = true
            return
        }
        // `https://{host}/events/{slug}`: abre el detalle del evento (ronda 9 §1.9).
        Cartera.leerEnlaceEvento(datos)?.let {
            mx.experiencebt.boletos.data.Origen(this).anotar(it.first, datos)
            eventoPorAbrir = it
            return
        }
        val leido = Cartera.leerEnlace(datos) ?: return
        if (modelo.agregarDesdeEnlace(datos)) ordenPorAbrir = leido.second
    }
}
