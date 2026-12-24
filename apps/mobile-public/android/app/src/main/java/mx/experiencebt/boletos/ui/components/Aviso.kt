package mx.experiencebt.boletos.ui.components

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.avisos.AvisosApertura
import mx.experiencebt.boletos.data.Apertura
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones

/**
 * «Avisarme cuando abra» (ronda 8 §4.7). Sin activar: [primario] decide si es el primario de la pantalla o un tonal.
 * Activo: tonal «Te avisaremos · 15 ene, 10:00» con campana llena; tocarlo pregunta «¿Dejar de avisarte?».
 * El permiso de notificaciones (Android 13+) se pide solo al tocar y tras explicar para qué; si se niega, aviso y
 * calendario como respaldo. [compacto] acorta el texto para la barra de Comprar.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ControlAviso(modelo: AppModelo, primario: Boolean, modifier: Modifier = Modifier, compacto: Boolean = false) {
    val ctx = LocalContext.current
    val activo by modelo.avisoActivo.collectAsStateWithLifecycle()
    var explicar by rememberSaveable { mutableStateOf(false) }
    var confirmarQuitar by rememberSaveable { mutableStateOf(false) }
    val agendar: () -> Unit = { agendarApertura(ctx, modelo) }
    val activar: () -> Unit = {
        modelo.activarAviso()
        modelo.avisar("Listo: te avisaremos cuando abra la venta")
    }
    val permiso = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { dado ->
        explicar = false
        if (dado && AvisosApertura.permitidas(ctx)) {
            activar()
        } else {
            modelo.avisar("Activa las notificaciones en Ajustes para avisarte")
            agendar()
        }
    }

    if (activo) {
        val cuando = Apertura.textoCorto(modelo.aperturaAviso())
        BotonTonal(
            if (compacto) "Te avisaremos" else "Te avisaremos · $cuando",
            onClick = { confirmarQuitar = true }, icono = Icons.Filled.Notifications, modifier = modifier,
        )
    } else {
        val texto = if (compacto) "Avisarme" else "Avisarme cuando abra"
        val alTocar: () -> Unit = {
            if (AvisosApertura.permitidas(ctx)) {
                activar()
            } else {
                explicar = true
            }
        }
        if (primario) {
            BotonPrimario(texto, onClick = alTocar, icono = Icons.Outlined.NotificationsNone, modifier = modifier)
        } else {
            BotonTonal(texto, onClick = alTocar, icono = Icons.Outlined.NotificationsNone, modifier = modifier)
        }
    }

    if (explicar) {
        HojaSimple(onCerrar = { explicar = false }) {
            IconoCirculo(Icons.Outlined.NotificationsActive, lado = 64.dp)
            Spacer(Modifier.height(Medidas.l))
            TituloHoja("Te avisamos cuando abra")
            Spacer(Modifier.height(Medidas.s))
            TextoHoja("Un día antes, 10 minutos antes y en el momento en que abra la venta. Solo eso: nada de publicidad.")
            Spacer(Modifier.height(Medidas.xl))
            BotonPrimario("Activar avisos", onClick = {
                if (Build.VERSION.SDK_INT >= 33 && !AvisosApertura.permitidas(ctx)) {
                    permiso.launch(Manifest.permission.POST_NOTIFICATIONS)
                } else if (AvisosApertura.permitidas(ctx)) {
                    explicar = false
                    activar()
                } else {
                    // Android 12 o menos con las notificaciones apagadas para la app: no hay diálogo que pedir.
                    explicar = false
                    modelo.avisar("Activa las notificaciones en Ajustes para avisarte")
                    agendar()
                }
            }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(Medidas.s))
            BotonTexto("Ahora no", onClick = { explicar = false }, modifier = Modifier.fillMaxWidth())
        }
    }

    if (confirmarQuitar) {
        HojaSimple(onCerrar = { confirmarQuitar = false }) {
            TituloHoja("¿Dejar de avisarte?")
            Spacer(Modifier.height(Medidas.s))
            TextoHoja("Ya no recibirás los avisos de la apertura de la venta.")
            Spacer(Modifier.height(Medidas.xl))
            BotonTonal("Dejar de avisarme", onClick = {
                confirmarQuitar = false
                modelo.desactivarAviso()
                modelo.avisar("Ya no te avisaremos")
            }, colorTexto = LocalPaleta.current.error, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(Medidas.s))
            BotonTexto("Seguir avisándome", onClick = { confirmarQuitar = false }, modifier = Modifier.fillMaxWidth())
        }
    }
}

/** «Agregar al calendario»: la opción secundaria de siempre, como botón de texto. */
@Composable
fun BotonCalendario(modelo: AppModelo, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    BotonTexto("Agregar al calendario", onClick = { agendarApertura(ctx, modelo) }, icono = Icons.Outlined.CalendarMonth, modifier = modifier)
}

private fun agendarApertura(ctx: android.content.Context, modelo: AppModelo) {
    val c = modelo.catalogo
    Acciones.agendar(ctx, "Abre la venta: ${c.nombre} ${c.edicion}", modelo.aperturaAviso(), if (modelo.marketplace) "${c.web}/events/${c.slug}" else c.web + "/boletos")
}

/** Hoja inferior centrada, con el relleno y el borde inferior del canon. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HojaSimple(onCerrar: () -> Unit, contenido: @Composable () -> Unit) {
    val p = LocalPaleta.current
    // Abre completa: a la mitad cortaba el botón del final.
    ModalBottomSheet(
        onDismissRequest = onCerrar, containerColor = p.superficie,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
    ) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().padding(bottom = Medidas.l),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) { contenido() }
    }
}

@Composable
fun TituloHoja(texto: String) {
    Text(texto, style = MaterialTheme.typography.headlineSmall, color = LocalPaleta.current.texto, textAlign = TextAlign.Center)
}

@Composable
fun TextoHoja(texto: String) {
    Text(texto, style = MaterialTheme.typography.bodyLarge, color = LocalPaleta.current.apagado, textAlign = TextAlign.Center)
}
