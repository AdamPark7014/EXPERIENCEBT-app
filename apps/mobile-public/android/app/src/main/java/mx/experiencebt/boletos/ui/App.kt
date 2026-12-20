package mx.experiencebt.boletos.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.home.PantallaInicio
import mx.experiencebt.boletos.ui.info.PantallaInfo
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.tickets.PantallaBoletos
import mx.experiencebt.boletos.ui.wallet.PantallaBoleto
import mx.experiencebt.boletos.ui.wallet.PantallaCartera

/**
 * Etiqueta de la barra inferior: crece con la letra del sistema hasta 1.3× (como Material e iOS) pero solo hasta
 * donde quepa entera en su casilla. Con 1.3× fijo, «Mis boletos» se cortaba en «Mis boleto:» en un Pixel 6 (411 dp)
 * y en teléfonos de 360 dp; aquí se mide y, si no cabe, baja la escala en pasos de 0.05 (piso 0.85).
 */
@Composable
private fun EtiquetaBarra(texto: String) {
    val d = LocalDensity.current
    val estilo = MaterialTheme.typography.labelMedium
    val medidor = rememberTextMeasurer()
    BoxWithConstraints {
        val ancho = constraints.maxWidth
        val escala = remember(texto, ancho, d.density, d.fontScale, estilo) {
            var e = minOf(d.fontScale, 1.3f)
            if (ancho != Constraints.Infinity) {
                while (e > 0.85f) {
                    val medido = medidor.measure(
                        texto, estilo, maxLines = 1, softWrap = false, density = Density(d.density, e),
                    ).size.width
                    if (medido <= ancho) break
                    e -= 0.05f
                }
            }
            e.coerceAtLeast(0.85f)
        }
        CompositionLocalProvider(LocalDensity provides Density(d.density, escala)) {
            Text(texto, style = estilo, maxLines = 1, softWrap = false)
        }
    }
}

/** Pestañas de la barra inferior: monocromas (ya no un color por sección). */
enum class Pestana(val titulo: String, val icono: ImageVector, val iconoActivo: ImageVector) {
    Inicio("Inicio", Icons.Outlined.Explore, Icons.Filled.Explore),
    Boletos("Comprar", Icons.Outlined.ConfirmationNumber, Icons.Filled.ConfirmationNumber),
    Cartera("Mis boletos", Icons.Outlined.QrCode2, Icons.Filled.QrCode2),
    Info("Info", Icons.Outlined.Map, Icons.Filled.Map),
}

@Composable
fun AppBoletos(modelo: AppModelo, abrirOrden: String?, abrirPestana: Pestana? = null, alAbrirOrden: () -> Unit) {
    val p = LocalPaleta.current
    var pestana by rememberSaveable { mutableStateOf(Pestana.Inicio) }
    var boletoAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val aviso by modelo.aviso.collectAsStateWithLifecycle()
    val avisos = remember { SnackbarHostState() }
    // Punto rosa solo con un boleto pagado que el comprador aún no ha visto; nada de insignia numérica.
    val hayNuevo = ordenes.any { it.pagada && !it.vista }

    LaunchedEffect(abrirPestana) {
        if (abrirPestana != null) pestana = abrirPestana
    }
    LaunchedEffect(abrirOrden) {
        if (abrirOrden != null) {
            pestana = Pestana.Cartera
            boletoAbierto = abrirOrden
            alAbrirOrden()
        }
    }
    // Abrir «Mis boletos» apaga el punto.
    LaunchedEffect(pestana, hayNuevo) {
        if (pestana == Pestana.Cartera && hayNuevo) modelo.marcarVistas()
    }
    LaunchedEffect(aviso) {
        aviso?.let {
            avisos.showSnackbar(it)
            modelo.avisar(null)
        }
    }

    BackHandler(enabled = boletoAbierto != null) { boletoAbierto = null }
    BackHandler(enabled = boletoAbierto == null && pestana != Pestana.Inicio) { pestana = Pestana.Inicio }

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        Scaffold(
            containerColor = p.fondo,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            snackbarHost = { SnackbarHost(avisos) },
            bottomBar = {
                TopeLetra(1.3f) {
                    Column {
                        Box(Modifier.fillMaxWidth().height(1.dp).background(p.linea))
                        NavigationBar(containerColor = p.superficie, tonalElevation = 0.dp) {
                            Pestana.entries.forEach { t ->
                                val activa = t == pestana
                                val punto = t == Pestana.Cartera && hayNuevo && !activa
                                NavigationBarItem(
                                    selected = activa,
                                    onClick = { pestana = t },
                                    icon = {
                                        if (punto) {
                                            BadgedBox(badge = { Badge(containerColor = p.acento) }) {
                                                Icon(
                                                    if (activa) t.iconoActivo else t.icono, null,
                                                    modifier = Modifier.semantics { contentDescription = "Boleto nuevo" },
                                                )
                                            }
                                        } else {
                                            Icon(if (activa) t.iconoActivo else t.icono, contentDescription = null)
                                        }
                                    },
                                    label = { EtiquetaBarra(t.titulo) },
                                    colors = NavigationBarItemDefaults.colors(
                                        selectedIconColor = p.texto,
                                        selectedTextColor = p.texto,
                                        indicatorColor = p.superficie2,
                                        unselectedIconColor = p.apagado,
                                        unselectedTextColor = p.apagado,
                                    ),
                                )
                            }
                        }
                    }
                }
            },
        ) { relleno ->
            Box(Modifier.fillMaxSize().padding(relleno).consumeWindowInsets(relleno)) {
                // En tableta el contenido va centrado con ancho de lectura, no estirado a toda la pantalla.
                AnimatedContent(
                    modifier = Modifier.align(Alignment.TopCenter).widthIn(max = 640.dp).fillMaxSize(),
                    targetState = pestana,
                    transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(120)) },
                    label = "pestanas",
                ) { actual ->
                    when (actual) {
                        Pestana.Inicio -> PantallaInicio(
                            modelo,
                            irABoletos = { pestana = Pestana.Boletos },
                            irAInfo = { pestana = Pestana.Info },
                            abrirBoleto = {
                                pestana = Pestana.Cartera
                                boletoAbierto = it
                            },
                        )
                        Pestana.Boletos -> PantallaBoletos(modelo, verBoleto = {
                            pestana = Pestana.Cartera
                            boletoAbierto = it
                        })
                        Pestana.Cartera -> PantallaCartera(modelo, abrir = { boletoAbierto = it }, irABoletos = { pestana = Pestana.Boletos }, irAInfo = { pestana = Pestana.Info })
                        Pestana.Info -> PantallaInfo(modelo)
                    }
                }
            }
        }

        // Velo bajo la barra de estado: el contenido que sube no choca con los íconos del sistema.
        Box(Modifier.fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars).background(p.fondo))

        // El estado animado es solo el id: la orden se lee en vivo, así refrescar los pases no reinicia la pantalla.
        AnimatedContent(
            targetState = boletoAbierto?.takeIf { id -> ordenes.any { it.publicId == id } },
            transitionSpec = {
                (slideInVertically(tween(240)) { it / 6 } + fadeIn(tween(200))) togetherWith
                    (slideOutVertically(tween(200)) { it / 6 } + fadeOut(tween(160)))
            },
            label = "boleto",
        ) { id ->
            val orden = id?.let { abierto -> ordenes.firstOrNull { it.publicId == abierto } }
            if (orden != null) PantallaBoleto(modelo, orden, cerrar = { boletoAbierto = null }, quitar = {
                modelo.cartera.quitar(orden.publicId)
                boletoAbierto = null
                modelo.avisar("Boleto quitado de este teléfono")
            })
        }
    }
}
