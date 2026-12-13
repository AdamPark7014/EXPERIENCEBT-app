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
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.outlined.Map
import mx.experiencebt.boletos.ui.components.oscurecer
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.QrCode2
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.ui.home.PantallaInicio
import mx.experiencebt.boletos.ui.info.PantallaInfo
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.tickets.PantallaBoletos
import mx.experiencebt.boletos.ui.wallet.PantallaBoleto
import mx.experiencebt.boletos.ui.wallet.PantallaCartera

/** Cada sección tiene su color: su pestaña, la raya de su título y sus acentos (canon ARTA/NEXARA). */
enum class Pestana(val titulo: String, val icono: ImageVector, val iconoActivo: ImageVector, val color: androidx.compose.ui.graphics.Color) {
    Inicio("Inicio", Icons.Outlined.Explore, Icons.Filled.Explore, androidx.compose.ui.graphics.Color(0xFFFF3EA5)),
    Boletos("Comprar", Icons.Outlined.ConfirmationNumber, Icons.Filled.ConfirmationNumber, androidx.compose.ui.graphics.Color(0xFFFFB000)),
    Cartera("Mis boletos", Icons.Outlined.QrCode2, Icons.Filled.QrCode2, androidx.compose.ui.graphics.Color(0xFF2ED3B7)),
    Info("Info", Icons.Outlined.Map, Icons.Filled.Map, androidx.compose.ui.graphics.Color(0xFF7F8CFF)),
}

@Composable
fun AppBoletos(modelo: AppModelo, abrirOrden: String?, abrirPestana: Pestana? = null, alAbrirOrden: () -> Unit) {
    val p = LocalPaleta.current
    var pestana by rememberSaveable { mutableStateOf(Pestana.Inicio) }
    var boletoAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val aviso by modelo.aviso.collectAsStateWithLifecycle()
    val avisos = remember { SnackbarHostState() }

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
                mx.experiencebt.boletos.ui.components.TopeLetra(1.3f) {
                    NavigationBar(containerColor = p.superficie, tonalElevation = 0.dp) {
                        Pestana.entries.forEach { t ->
                            val activa = t == pestana
                            val listos = ordenes.count { it.pagada }
                            NavigationBarItem(
                                selected = activa,
                                onClick = { pestana = t },
                                icon = {
                                    if (t == Pestana.Cartera && listos > 0) {
                                        BadgedBox(badge = { Badge(containerColor = androidx.compose.ui.graphics.Color(0xFFE5383B), contentColor = androidx.compose.ui.graphics.Color.White) { Text("$listos") } }) {
                                            Icon(if (activa) t.iconoActivo else t.icono, contentDescription = null)
                                        }
                                    } else {
                                        Icon(if (activa) t.iconoActivo else t.icono, contentDescription = null)
                                    }
                                },
                                label = { Text(t.titulo, style = MaterialTheme.typography.labelMedium) },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = if (p.oscuro) t.color else oscurecer(t.color, 0.55f),
                                    selectedTextColor = if (p.oscuro) t.color else oscurecer(t.color, 0.55f),
                                    indicatorColor = t.color.copy(alpha = if (p.oscuro) 0.2f else 0.16f),
                                    unselectedIconColor = p.apagado,
                                    unselectedTextColor = p.apagado,
                                ),
                            )
                        }
                    }
                }
            },
        ) { relleno ->
            Box(Modifier.fillMaxSize().padding(relleno).consumeWindowInsets(relleno)) {
                // En tableta el contenido va centrado con ancho de lectura, no estirado a toda la pantalla.
                AnimatedContent(
                    modifier = Modifier.align(androidx.compose.ui.Alignment.TopCenter).widthIn(max = 640.dp).fillMaxSize(),
                    targetState = pestana,
                    transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(120)) },
                    label = "pestanas",
                ) { actual ->
                    when (actual) {
                        Pestana.Inicio -> PantallaInicio(modelo, irABoletos = { pestana = Pestana.Boletos }, irAInfo = { pestana = Pestana.Info })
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

        AnimatedContent(
            targetState = boletoAbierto?.let { id -> ordenes.firstOrNull { it.publicId == id } },
            transitionSpec = {
                (slideInVertically(tween(260)) { it / 6 } + fadeIn(tween(200))) togetherWith
                    (slideOutVertically(tween(200)) { it / 6 } + fadeOut(tween(160)))
            },
            label = "boleto",
        ) { orden ->
            if (orden != null) PantallaBoleto(orden, cerrar = { boletoAbierto = null }, quitar = {
                modelo.cartera.quitar(orden.publicId)
                boletoAbierto = null
                modelo.avisar("Boleto quitado de este teléfono")
            })
        }
    }
}
