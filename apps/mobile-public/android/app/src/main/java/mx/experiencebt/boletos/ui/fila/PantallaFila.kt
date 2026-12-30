package mx.experiencebt.boletos.ui.fila

import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.components.QueEvento
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import android.Manifest
import android.app.Activity
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import mx.experiencebt.boletos.avisos.AvisosApertura
import mx.experiencebt.boletos.ui.components.BotonTonal
import android.view.WindowManager
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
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
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.theme.AcentoApp
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.theme.TemaPaleta
import mx.experiencebt.boletos.ui.theme.paletaPara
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
fun PantallaFila(modelo: AppModelo, acento: AcentoApp = modelo.acento, alUsarTurno: () -> Unit) {
    // La foto manda: esta pantalla es oscura en los dos temas, como el boleto.
    TemaPaleta(paletaPara(oscuro = true, acento = acento)) { Fila(modelo, alUsarTurno) }
}

private val VeloFila = Brush.verticalGradient(
    0f to Color.Black.copy(alpha = 0.45f), 0.25f to Color.Black.copy(alpha = 0.2f), 0.55f to Color.Black.copy(alpha = 0.8f), 0.75f to Color.Black,
)

@Composable
private fun Fila(modelo: AppModelo, alUsarTurno: () -> Unit) {
    IconosSistema(todoOscuro = true)
    val estado by modelo.fila.collectAsStateWithLifecycle()
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    DisposableEffect(Unit) {
        val w = (ctx as? Activity)?.window
        w?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose { w?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { modelo.filaPrimerPlano() }
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { modelo.filaSegundoPlano() }

    val carga by modelo.carga.collectAsStateWithLifecycle()
    val columna = Modifier.widthIn(max = 480.dp).fillMaxWidth().padding(horizontal = Medidas.margen)

    val evento = (carga as? Carga.Listo)?.evento
    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(p.profundo, Color.Black)))) {
        ImagenCliente(evento?.extra?.banner ?: evento?.extra?.imagen ?: modelo.catalogo.portada, null, Modifier.fillMaxWidth().fillMaxHeight(0.72f), respaldo = {})
        Box(Modifier.fillMaxSize().background(VeloFila))
    }
    Column(
        Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(Modifier.fillMaxWidth().padding(horizontal = Medidas.l, vertical = Medidas.s)) {
            BotonRedondo(Icons.Outlined.Close, "Salir de la fila. Guardamos tu lugar.", onClick = modelo::salirFila, vidrio = true)
        }
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).then(columna).padding(top = Medidas.xxl, bottom = Medidas.xl),
            verticalArrangement = Arrangement.Bottom,
        ) {
            QueEvento(evento, modelo.catalogo, conFoto = false)
            Spacer(Modifier.height(Medidas.xl))
            when (val fila = estado) {
                PasoFila.Fuera -> Unit
                PasoFila.Entrando -> Entrando()
                is PasoFila.Esperando -> Esperando(fila.e)
                is PasoFila.Turno -> Turno(fila.a, alVencer = modelo::turnoVencido)
                PasoFila.Vencida -> Mensaje("Tu turno venció", "El tiempo para apartar terminó. Vuelve a formarte para intentarlo de nuevo.")
                is PasoFila.Error -> Mensaje("No pudimos formarte en la fila", fila.mensaje)
            }
        }
        // La acción, siempre abajo y al alcance del pulgar.
        val accion: Pair<String, () -> Unit>? = when (estado) {
            is PasoFila.Turno -> "Elegir mis boletos" to { modelo.usarTurno(); alUsarTurno() }
            PasoFila.Vencida -> "Volver a formarme" to modelo::volverAFormarse
            is PasoFila.Error -> "Reintentar" to modelo::entrarFila
            else -> null
        }
        if (accion != null) {
            BotonPrimario(accion.first, onClick = accion.second, modifier = columna.padding(vertical = Medidas.m))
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

    Titulo("Estás en la fila")
    Spacer(Modifier.height(Medidas.l))
    Column(
        Modifier.fillMaxWidth().clearAndSetSemantics {
            contentDescription = anunciado
            liveRegion = LiveRegionMode.Polite
        },
    ) {
        TopeLetra(1.3f) {
            Text(formatoPersonas.format(e.delante), style = Dato.grande.copy(fontSize = 64.sp, lineHeight = 68.sp), color = p.texto, maxLines = 1)
        }
        Text(
            if (e.delante == 1L) "persona delante de ti" else "personas delante de ti",
            style = MaterialTheme.typography.bodyLarge, color = p.apagado,
        )
        Spacer(Modifier.height(Medidas.xl))
        Box(Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).background(p.superficie2)) {
            Box(Modifier.fillMaxWidth(e.avance.coerceAtLeast(0.02f)).height(8.dp).clip(CircleShape).background(p.texto))
        }
        Spacer(Modifier.height(Medidas.m))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Tiempo estimado", style = MaterialTheme.typography.bodyMedium, color = p.apagado, modifier = Modifier.weight(1f))
            Text(EstadoFila.textoEspera(e.etaSegundos), style = Dato.normal, color = p.texto)
        }
    }
    Spacer(Modifier.height(Medidas.xl))
    val ctx = LocalContext.current
    var avisa by remember { mutableStateOf(AvisosApertura.permitidas(ctx)) }
    val permiso = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { avisa = AvisosApertura.permitidas(ctx) }
    Text(
        if (avisa) "Te pasamos solo cuando sea tu turno. Si sales de la app, te avisamos cuando se acerque."
        else "No cierres la app: te pasamos solo cuando sea tu turno. No hace falta recargar.",
        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
    )
    if (!avisa && Build.VERSION.SDK_INT >= 33) {
        Spacer(Modifier.height(Medidas.m))
        BotonTonal("Avisarme si salgo de la app", { permiso.launch(Manifest.permission.POST_NOTIFICATIONS) })
    }
}

@Composable
private fun Turno(a: EstadoFila.Admitida, alVencer: () -> Unit) {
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

    // «Es tu turno» se anuncia de inmediato.
    Titulo("Es tu turno", Modifier.semantics { liveRegion = LiveRegionMode.Assertive })
    if (a.expira != null) {
        Spacer(Modifier.height(Medidas.l))
        // La cuenta regresiva no se lee cada segundo: solo al llegar con el foco.
        Column(Modifier.clearAndSetSemantics { contentDescription = "Tienes unos minutos para apartar tus boletos" }) {
            TopeLetra(1.3f) {
                Text(EstadoFila.reloj(quedan), style = Dato.grande.copy(fontSize = 64.sp, lineHeight = 68.sp), color = p.texto, maxLines = 1)
            }
            Text("para apartar tus boletos", style = MaterialTheme.typography.bodyLarge, color = p.apagado)
        }
    }
    Spacer(Modifier.height(Medidas.xl))
    Text(
        "Elige la cantidad y escribe tus datos. Tu lugar está apartado mientras corre el tiempo.",
        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
    )
}

/** El turno venció o no se pudo entrar a la fila: qué pasó; la acción va abajo. */
@Composable
private fun Mensaje(titulo: String, texto: String) {
    Titulo(titulo, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
    Spacer(Modifier.height(Medidas.s))
    Text(texto, style = MaterialTheme.typography.bodyLarge, color = LocalPaleta.current.apagado)
}
