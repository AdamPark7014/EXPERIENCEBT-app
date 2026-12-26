package mx.experiencebt.boletos.ui.fila

import androidx.lifecycle.compose.collectAsStateWithLifecycle
import android.app.Activity
import android.view.WindowManager
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import kotlinx.coroutines.delay
import mx.experiencebt.boletos.ui.components.IconosSistema
import mx.experiencebt.boletos.data.EstadoFila
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.PasoFila
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.IconoCirculo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import java.text.NumberFormat
import java.time.Duration
import java.time.Instant
import java.util.Locale

/**
 * Fila virtual a pantalla completa (ronda 8 §4.2), sin barra inferior: esperando (personas delante, tiempo estimado,
 * barra de avance), «Es tu turno» con la cuenta regresiva del pase, y «Tu turno venció». La pantalla se queda
 * encendida mientras espera; al volver a primer plano pregunta de inmediato.
 */
@Composable
fun PantallaFila(modelo: AppModelo, alUsarTurno: () -> Unit) {
    IconosSistema()
    val estado by modelo.fila.collectAsStateWithLifecycle()
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    DisposableEffect(Unit) {
        val w = (ctx as? Activity)?.window
        w?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose { w?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { modelo.filaPrimerPlano() }

    Box(Modifier.fillMaxSize().background(p.fondo).statusBarsPadding().navigationBarsPadding()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = Medidas.xs), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = modelo::salirFila, modifier = Modifier.semantics { contentDescription = "Salir de la fila. Guardamos tu lugar." }) {
                    Icon(Icons.Outlined.Close, null, tint = p.texto)
                }
            }
            Column(
                Modifier.align(Alignment.CenterHorizontally).widthIn(max = 480.dp).fillMaxWidth()
                    .padding(horizontal = Medidas.margen).padding(bottom = Medidas.xl),
            ) {
                when (val fila = estado) {
                    PasoFila.Fuera -> Unit
                    PasoFila.Entrando -> Entrando()
                    is PasoFila.Esperando -> Esperando(fila.e)
                    is PasoFila.Turno -> Turno(fila.a, alUsar = {
                        modelo.usarTurno()
                        alUsarTurno()
                    }, alVencer = modelo::turnoVencido)
                    PasoFila.Vencida -> Mensaje(
                        Icons.Outlined.Schedule, "Tu turno venció",
                        "El tiempo para apartar terminó. Vuelve a formarte para intentarlo de nuevo.",
                        primario = "Volver a formarme", alPrimario = modelo::volverAFormarse, alCerrar = modelo::salirFila,
                    )
                    is PasoFila.Error -> Mensaje(
                        Icons.Outlined.WifiOff, "No pudimos formarte en la fila", fila.mensaje,
                        primario = "Reintentar", alPrimario = modelo::entrarFila, alCerrar = modelo::salirFila,
                    )
                }
            }
        }
    }
}

@Composable
private fun Titulo(texto: String, modifier: Modifier = Modifier) {
    TopeLetra(1.3f) {
        Text(
            texto, style = MaterialTheme.typography.displaySmall, color = LocalPaleta.current.texto,
            modifier = modifier.semantics { heading() },
        )
    }
}

@Composable
private fun Entrando() {
    val p = LocalPaleta.current
    Column(Modifier.fillMaxWidth().padding(top = Medidas.xxl), horizontalAlignment = Alignment.CenterHorizontally) {
        CircularProgressIndicator(Modifier.size(40.dp), color = p.texto, strokeWidth = 3.dp)
        Spacer(Modifier.height(Medidas.l))
        Text("Entrando a la fila…", style = MaterialTheme.typography.bodyLarge, color = p.apagado, textAlign = TextAlign.Center)
    }
}

private val formatoPersonas: NumberFormat = NumberFormat.getIntegerInstance(Locale.forLanguageTag("es-MX"))

/** Texto para el lector de pantalla: se actualiza como mucho cada 30 s (no en cada sondeo). */
private fun anuncio(e: EstadoFila.Esperando): String =
    "${formatoPersonas.format(e.delante)} personas delante de ti. Tiempo estimado: ${EstadoFila.textoEspera(e.etaSegundos)}."

@Composable
private fun Esperando(e: EstadoFila.Esperando) {
    val p = LocalPaleta.current
    var anunciado by remember { mutableStateOf(anuncio(e)) }
    var anunciadoEn by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(e) {
        val ahora = System.currentTimeMillis()
        if (ahora - anunciadoEn >= 30_000L) {
            anunciado = anuncio(e)
            anunciadoEn = ahora
        }
    }

    Etiqueta("Fila virtual")
    Spacer(Modifier.height(Medidas.s))
    Titulo("Estás en la fila")
    Spacer(Modifier.height(Medidas.xl))
    Column(
        Modifier.fillMaxWidth().clearAndSetSemantics {
            contentDescription = anunciado
            liveRegion = LiveRegionMode.Polite
        },
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconoCirculo(Icons.Outlined.Groups, lado = 48.dp)
            Spacer(Modifier.size(Medidas.m))
            Text(formatoPersonas.format(e.delante), style = Dato.grande.copy(fontSize = 44.sp, lineHeight = 48.sp), color = p.texto)
        }
        Spacer(Modifier.height(Medidas.xs))
        Text(
            if (e.delante == 1L) "persona delante de ti" else "personas delante de ti",
            style = MaterialTheme.typography.bodyLarge, color = p.texto,
        )
        Spacer(Modifier.height(Medidas.l))
        Box(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(p.superficie2)) {
            Box(Modifier.fillMaxWidth(e.avance.coerceAtLeast(0.02f)).height(6.dp).clip(CircleShape).background(p.texto))
        }
        Spacer(Modifier.height(Medidas.m))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Tiempo estimado", style = MaterialTheme.typography.bodyMedium, color = p.apagado, modifier = Modifier.weight(1f))
            Text(EstadoFila.textoEspera(e.etaSegundos), style = Dato.normal, color = p.texto)
        }
    }
    Spacer(Modifier.height(Medidas.xl))
    Text(
        "No cierres la app: te pasamos solo cuando sea tu turno. No hace falta recargar.",
        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
    )
}

@Composable
private fun Turno(a: EstadoFila.Admitida, alUsar: () -> Unit, alVencer: () -> Unit) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    var ahora by remember { mutableStateOf(Instant.now()) }
    LaunchedEffect(Unit) { Hapticos.exito(vista) }
    LaunchedEffect(a.expira) {
        while (true) {
            ahora = Instant.now()
            if (a.expira != null && !a.expira.isAfter(ahora)) {
                alVencer()
                break
            }
            delay(1_000)
        }
    }
    val quedan = a.expira?.let { Duration.between(ahora, it).seconds } ?: 0L

    Column(Modifier.fillMaxWidth().padding(top = Medidas.xl), horizontalAlignment = Alignment.CenterHorizontally) {
        IconoCirculo(Icons.Outlined.CheckCircle, lado = 72.dp, tinta = p.exito)
        Spacer(Modifier.height(Medidas.xl))
        // «Es tu turno» se anuncia de inmediato.
        Titulo("Es tu turno", Modifier.semantics { liveRegion = LiveRegionMode.Assertive })
        Spacer(Modifier.height(Medidas.m))
        if (a.expira != null) {
            Text(
                "Tienes ${EstadoFila.reloj(quedan)} para apartar",
                style = Dato.medio, color = p.texto, textAlign = TextAlign.Center,
                // La cuenta regresiva no se lee cada segundo: solo al llegar con el foco.
                modifier = Modifier.clearAndSetSemantics { contentDescription = "Tienes unos minutos para apartar tus boletos" },
            )
            Spacer(Modifier.height(Medidas.s))
        }
        Text(
            "Elige la cantidad y escribe tus datos. Tu lugar está apartado mientras corre el tiempo.",
            style = MaterialTheme.typography.bodyMedium, color = p.apagado, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(Medidas.xl))
        BotonPrimario("Elegir mis boletos", onClick = alUsar, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp))
    }
}

@Composable
private fun Mensaje(
    icono: androidx.compose.ui.graphics.vector.ImageVector,
    titulo: String,
    texto: String,
    primario: String,
    alPrimario: () -> Unit,
    alCerrar: () -> Unit,
) {
    val p = LocalPaleta.current
    Column(Modifier.fillMaxWidth().padding(top = Medidas.xl), horizontalAlignment = Alignment.CenterHorizontally) {
        IconoCirculo(icono, lado = 72.dp)
        Spacer(Modifier.height(Medidas.xl))
        Titulo(titulo, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        Spacer(Modifier.height(Medidas.s))
        Text(texto, style = MaterialTheme.typography.bodyLarge, color = p.apagado, textAlign = TextAlign.Center)
        Spacer(Modifier.height(Medidas.xl))
        BotonPrimario(primario, onClick = alPrimario, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(Medidas.s))
        BotonTexto("Cerrar", onClick = alCerrar, modifier = Modifier.fillMaxWidth())
    }
}
