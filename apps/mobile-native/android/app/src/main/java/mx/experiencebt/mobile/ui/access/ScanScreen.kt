package mx.experiencebt.mobile.ui.access

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBackIos
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.FlashlightOff
import androidx.compose.material.icons.outlined.FlashlightOn
import androidx.compose.material.icons.outlined.Keyboard
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import kotlinx.coroutines.delay
import mx.experiencebt.mobile.core.model.ScanVerdict
import mx.experiencebt.mobile.core.offline.SyncStatusBus
import mx.experiencebt.mobile.core.scan.AforoSnapshot
import mx.experiencebt.mobile.core.scan.DIRECTION_ENTRY
import mx.experiencebt.mobile.core.scan.DIRECTION_EXIT
import mx.experiencebt.mobile.core.scan.ScanQueueSync
import mx.experiencebt.mobile.ui.components.EbtBarraDeEstadoClara
import mx.experiencebt.mobile.ui.components.EbtBotonRedondo
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtIconos
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSegmentos
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.components.LocalAncho
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.components.lineaAbajo
import mx.experiencebt.mobile.ui.event.Kpi
import mx.experiencebt.mobile.ui.event.KpiGrid
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatPercent

val SENTIDOS = listOf(DIRECTION_ENTRY to "Entrada", DIRECTION_EXIT to "Salida")

/** Sobre la camara: oscuro de dia y de noche, porque lo de atras es una foto. */
private val Placa = Color(0xE6101216)
private val BotonEnPlaca = Color(0xFF2B2F36)
private val VeloCamara = Brush.verticalGradient(0f to Color(0x99000000), 0.2f to Color(0x33000000), 1f to Color(0x33000000))
private val TextoSuave = Color(0xFFC3C8D0)

/**
 * La puerta: camara a pantalla completa que no deja de leer.
 *
 *  - El veredicto es un marco y una tarjeta encima de la camara; el siguiente boleto lo reemplaza sin esperar.
 *  - Entrada va en blanco y Salida en azul, en la pastilla, el marco y la instruccion: no se confunden de reojo.
 *  - Sin red no se bloquea nada: se guarda con su clave y se avisa en ambar.
 */
@Composable
fun ScanScreen(
    vm: AccessViewModel,
    aforo: AforoViewModel,
    onBack: () -> Unit,
    onOpenActivity: () -> Unit,
    modifier: Modifier = Modifier,
    /** Se entro a teclear un codigo, no a leerlo. */
    teclear: Boolean = false,
) {
    val state by vm.state.collectAsState()
    val enVivo by aforo.state.collectAsState()
    val context = LocalContext.current
    val feedback = rememberScanFeedback(state.sound)
    val grande = LocalAncho.current.grande
    val doble = LocalAncho.current.doble

    var cameraError by remember { mutableStateOf<String?>(null) }
    var tecleando by remember { mutableStateOf(teclear) }
    var hoja by remember { mutableStateOf(false) }
    var granted by remember { mutableStateOf(context.hasCameraPermission()) }
    var asked by rememberSaveable { mutableStateOf(false) }

    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { result ->
        granted = result
    }
    LaunchedEffect(Unit) {
        if (!granted && !asked) {
            asked = true
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }
    // Si lo concedio a mano en Ajustes del sistema, al volver ya se puede escanear.
    LifecycleResumeEffect(Unit) {
        granted = context.hasCameraPermission()
        onPauseOrDispose { }
    }
    LaunchedEffect(state.preguntaZona) { if (state.preguntaZona) hoja = true }

    val flash = state.flash
    // Volver de otra pestana no repite el aviso del ultimo boleto.
    var avisado by rememberSaveable { mutableLongStateOf(0L) }
    LaunchedEffect(flash?.id) {
        if (flash != null && flash.id != avisado) {
            avisado = flash.id
            feedback.play(flash.verdict)
        }
    }

    val error = state.error?.takeIf { state.zoneId == null }
    val camError = cameraError
    val conCamara = granted && !state.forbidden && error == null && camError == null

    val visor = @Composable { hueco: Modifier ->
        Box(hueco.background(if (conCamara) Color.Black else EbtColors.Ink)) {
            if (conCamara) {
                KeepScreenOn()
                QrCamera(
                    active = !hoja && !tecleando,
                    torch = state.torch,
                    onCode = vm::onCode,
                    onError = { message -> cameraError = message },
                    modifier = Modifier.fillMaxSize(),
                )
                if (!grande) EbtBarraDeEstadoClara()
                // Hora, bateria y mira se leen tambien con una pared blanca enfrente.
                Box(Modifier.fillMaxSize().background(VeloCamara))
                flash?.let { VeloDeVeredicto(it.verdict) }
            }
            Column(Modifier.fillMaxSize().then(if (grande) Modifier else Modifier.statusBarsPadding().navigationBarsPadding())) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (!grande) EbtBotonRedondo(Icons.AutoMirrored.Outlined.ArrowBackIos, "Volver", onBack)
                    Box(Modifier.weight(1f).padding(horizontal = 8.dp), contentAlignment = Alignment.Center) {
                        if (!state.forbidden) PastillaPuerta(state, onClick = { hoja = !hoja })
                    }
                    if (conCamara) {
                        EbtBotonRedondo(
                            if (state.torch) Icons.Outlined.FlashlightOn else Icons.Outlined.FlashlightOff,
                            if (state.torch) "Apagar linterna" else "Encender linterna",
                            vm::toggleTorch,
                            encendido = state.torch,
                        )
                    } else {
                        Spacer(Modifier.width(48.dp))
                    }
                }
                if (!grande) AvisoDeRed()
                Box(Modifier.weight(1f).fillMaxWidth()) {
                    when {
                        state.forbidden -> EbtForbidden("el control de acceso de este evento")
                        !granted -> CameraPermissionBlock(
                            onAllow = { permissionLauncher.launch(Manifest.permission.CAMERA) },
                            onSettings = { context.openAppSettings() },
                        )
                        error != null -> EbtError(error, onRetry = vm::reload)
                        camError != null -> EbtError(camError, onRetry = { cameraError = null })
                        else -> {
                            if (!hoja) Mira(state, flash)
                            if (flash != null) {
                                Veredicto(flash, Modifier.align(Alignment.BottomCenter).padding(EbtDimens.Gap).columna(560.dp), onClick = { vm.quitar(flash.id) })
                            }
                        }
                    }
                    if (hoja) HojaPuerta(
                        state = state,
                        onZone = { vm.setZone(it); hoja = false },
                        onDirection = vm::setDirection,
                        onReload = vm::reload,
                        onClose = { hoja = false },
                        modifier = Modifier.align(Alignment.BottomCenter),
                    )
                }
                if (!doble && !state.forbidden) {
                    BarraPuerta(state, enVivo.data, onKeyboard = { tecleando = true }, onOpenActivity = onOpenActivity)
                }
            }
        }
    }

    EbtScreen(modifier) {
        if (doble) {
            // Tableta acostada: la camara a todo lo alto y los mandos a la derecha, donde cae el pulgar.
            Row(Modifier.fillMaxSize()) {
                visor(Modifier.weight(1f).fillMaxHeight())
                Column(
                    Modifier.width(360.dp).fillMaxHeight().background(EbtColors.InkSoft).verticalScroll(rememberScrollState()).padding(EbtDimens.Gutter),
                ) {
                    EbtSegmentos(SENTIDOS, state.direction, vm::setDirection)
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtSecondaryButton("Teclear código", { tecleando = true }, Modifier.fillMaxWidth(), enabled = state.canScan, icon = Icons.Outlined.Keyboard)
                    val (dentro, detalle) = aforoDePuerta(state, enVivo.data)
                    Text(dentro, style = MaterialTheme.typography.headlineMedium, color = EbtColors.Paper, modifier = Modifier.padding(top = 24.dp))
                    Text(detalle, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
                    Spacer(Modifier.height(EbtDimens.Gutter))
                    EbtDivider()
                    KpiGrid(
                        listOf(
                            Kpi("Admitidos", state.counters.admitted.toString(), tone = EbtTone.Success),
                            Kpi("Denegados", state.counters.denied.toString(), tone = EbtTone.Danger),
                            Kpi("Duplicados", state.counters.duplicates.toString()),
                            Kpi("En cola", state.counters.queued.toString(), tone = EbtTone.Warning),
                        ),
                        Modifier.padding(top = EbtDimens.Gap),
                    )
                }
            }
        } else {
            visor(Modifier.fillMaxSize())
        }
    }

    BackHandler(enabled = hoja) { hoja = false }

    if (tecleando) {
        ManualCaptureDialog(
            onDismiss = { tecleando = false },
            onSubmit = { code ->
                tecleando = false
                vm.submitManual(code)
            },
        )
    }
}

// --------------------------------------------------------------- piezas

private fun nombreDePuerta(state: AccessUiState): String =
    state.zoneName ?: state.station.takeIf { it.isNotBlank() } ?: if (state.needsZone) "Elige zona" else "Todo el recinto"

@Composable
private fun PastillaPuerta(state: AccessUiState, onClick: () -> Unit) {
    val nombre = nombreDePuerta(state)
    val sentido = directionLabel(state.direction)
    Row(
        Modifier.heightIn(min = EbtDimens.Touch).clip(CircleShape)
            .background(if (state.isExit) EbtColors.Sale else Placa)
            .clickable(role = Role.Button, onClickLabel = "Cambiar zona o sentido", onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = "$nombre · $sentido" }
            .padding(start = 16.dp, end = 12.dp, top = 8.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (!state.isExit) Box(Modifier.padding(end = 8.dp).size(9.dp).background(Color(0xFF34D399), CircleShape))
        Text(nombre, style = MaterialTheme.typography.titleSmall, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
        Text(" · $sentido", style = MaterialTheme.typography.titleSmall, color = Color.White, maxLines = 1)
        Icon(Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = Color.White, modifier = Modifier.padding(start = 4.dp).size(20.dp))
    }
}

/** Solo cuando hay algo por enviar o no hay red. */
@Composable
private fun AvisoDeRed() {
    val status by SyncStatusBus.status.collectAsState()
    if (!status.pideAtencion()) return
    Box(Modifier.fillMaxWidth().padding(horizontal = 12.dp), contentAlignment = Alignment.Center) {
        Text(
            syncBarText(status).first,
            style = MaterialTheme.typography.labelMedium, color = Color.White, textAlign = TextAlign.Center,
            modifier = Modifier.clip(CircleShape).background(EbtColors.Espera).clickable { ScanQueueSync.requestSync() }.padding(horizontal = 14.dp, vertical = 8.dp),
        )
    }
}

/** Orilla de color en toda la pantalla: se ve a dos metros y no tapa la camara. */
@Composable
private fun VeloDeVeredicto(verdict: ScanVerdict) {
    val color = verdict.relleno()
    val pasa = verdict == ScanVerdict.ADMITTED || verdict == ScanVerdict.EXITED
    Box(Modifier.fillMaxSize().background(color.copy(alpha = if (pasa) 0.18f else 0.42f)).border(10.dp, color))
}

/** Esquinas de punteria: dicen donde poner el codigo y toman el color del veredicto. */
@Composable
private fun Mira(state: AccessUiState, flash: ScanFlash?) {
    BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        val lado = minOf(maxWidth * 0.66f, maxHeight - 96.dp, 320.dp).coerceAtLeast(120.dp)
        val color = flash?.let { if (it.verdict == ScanVerdict.ADMITTED) Color(0xFF34D399) else Color.White } ?: if (state.isExit) Color(0xFF8AB0FF) else Color.White
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Canvas(Modifier.size(lado)) {
                val trazo = 5.dp.toPx()
                val brazo = size.width * 0.22f
                val radio = 22.dp.toPx()
                val w = size.width - trazo
                val o = trazo / 2
                // Primero un borde oscuro y encima el color: la mira se ve sobre papel blanco.
                for ((tinta, grueso) in listOf(Color(0x80000000) to trazo + 4.dp.toPx(), color to trazo)) for ((x, y, angulo) in listOf(Triple(0f, 0f, 180f), Triple(1f, 0f, 270f), Triple(1f, 1f, 0f), Triple(0f, 1f, 90f))) {
                    val px = o + x * w
                    val py = o + y * w
                    val dx = if (x == 0f) 1f else -1f
                    val dy = if (y == 0f) 1f else -1f
                    drawArc(tinta, angulo, 90f, false, Offset(if (x == 0f) px else px - 2 * radio, if (y == 0f) py else py - 2 * radio), Size(2 * radio, 2 * radio), style = Stroke(grueso, cap = StrokeCap.Round))
                    drawLine(tinta, Offset(px + dx * radio, py), Offset(px + dx * (radio + brazo), py), grueso, StrokeCap.Round)
                    drawLine(tinta, Offset(px, py + dy * radio), Offset(px, py + dy * (radio + brazo)), grueso, StrokeCap.Round)
                }
            }
            // Una respuesta normal llega antes de que esto se vea; con red lenta dice que ya se leyo.
            var tarda by remember { mutableStateOf(false) }
            LaunchedEffect(state.submitting) {
                tarda = false
                if (state.submitting) {
                    delay(400)
                    tarda = true
                }
            }
            if (flash == null) {
                Text(
                    when {
                        tarda -> "Validando…"
                        state.needsZone -> "Elige la zona para empezar."
                        !state.canScan -> "Preparando la puerta…"
                        state.isExit -> "Salida: apunta al código de quien se va."
                        else -> "Apunta al código. Se lee solo."
                    },
                    style = MaterialTheme.typography.titleSmall, color = Color.White, textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 20.dp).clip(CircleShape).background(if (state.isExit) EbtColors.Sale else Placa).padding(horizontal = 14.dp, vertical = 8.dp),
                )
            }
        }
    }
}

@Composable
private fun Veredicto(flash: ScanFlash, modifier: Modifier, onClick: () -> Unit) {
    val ticket = flash.ticket
    val lugar = listOfNotNull(
        ticket?.section?.takeIf { it.isNotBlank() },
        ticket?.row?.takeIf { it.isNotBlank() }?.let { "fila $it" },
        ticket?.seatNumber?.takeIf { it.isNotBlank() }?.let { "lugar $it" },
    ).joinToString(" · ")
    val pasa = flash.verdict == ScanVerdict.ADMITTED || flash.verdict == ScanVerdict.EXITED
    // La marca acompaña al color: quien no distingue verde de rojo tambien lo sabe.
    val marca = when {
        pasa -> Icons.Outlined.Check
        flash.verdict == ScanVerdict.OFFLINE_QUEUED -> null
        else -> Icons.Outlined.Close
    }
    Row(
        modifier.clip(RoundedCornerShape(EbtDimens.Radius)).background(flash.verdict.relleno()).clickable(onClick = onClick)
            .semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Assertive }
            .padding(horizontal = 18.dp, vertical = 18.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        marca?.let {
            Box(Modifier.size(48.dp).background(Color.White, CircleShape), contentAlignment = Alignment.Center) {
                Icon(it, contentDescription = null, tint = flash.verdict.relleno(), modifier = Modifier.size(32.dp))
            }
            Spacer(Modifier.width(14.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(flash.verdict.title(), style = MaterialTheme.typography.displaySmall, color = Color.White)
            if (lugar.isNotBlank()) Text(lugar, style = MaterialTheme.typography.titleLarge, color = Color.White, modifier = Modifier.padding(top = 2.dp))
            // Con lugar y luz verde sobra la frase; en un rechazo es el motivo.
            if (!pasa) Text(flash.message, style = MaterialTheme.typography.bodyLarge, color = Color.White, modifier = Modifier.padding(top = 4.dp))
            ticket?.code?.takeIf { it.isNotBlank() }?.let {
                Text(it, style = MaterialTheme.typography.bodyMedium, color = Color.White, modifier = Modifier.padding(top = 4.dp))
            }
        }
    }
}

/** Cuantos hay dentro: de la zona elegida si la hay, del recinto si no. Sin ese permiso, lo que lleva este telefono. */
internal fun aforoDePuerta(state: AccessUiState, vivo: AforoSnapshot?): Pair<String, String> {
    val zona = vivo?.zones?.firstOrNull { it.id != null && it.id == state.zoneId }
    val dentro = zona?.inside ?: vivo?.insideNow
        ?: return "${formatInt(state.counters.admitted)} admitidos" to "${formatInt(state.counters.denied)} denegados en este turno"
    val lugares = (if (zona?.inside != null) zona.capacity else vivo?.zones?.mapNotNull { it.capacity }?.sum())?.takeIf { it > 0 }
    return "${formatInt(dentro)} dentro" to (lugares?.let { "${formatPercent(dentro.toDouble() / it)} de ${formatInt(it)}" } ?: "Sin límite de lugares")
}

@Composable
private fun BarraPuerta(state: AccessUiState, vivo: AforoSnapshot?, onKeyboard: () -> Unit, onOpenActivity: () -> Unit) {
    val (dentro, detalle) = aforoDePuerta(state, vivo)
    Row(
        Modifier.padding(horizontal = 12.dp).padding(bottom = 12.dp).fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Placa)
            .padding(start = 18.dp, end = 10.dp, top = 12.dp, bottom = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
            Text(dentro, style = MaterialTheme.typography.titleLarge, color = Color.White)
            Text(detalle, style = MaterialTheme.typography.bodySmall, color = TextoSuave)
        }
        EbtBotonRedondo(Icons.Outlined.Keyboard, "Teclear código", { if (state.canScan) onKeyboard() }, fondo = BotonEnPlaca)
        Spacer(Modifier.width(6.dp))
        EbtBotonRedondo(EbtIconos.Historial, "Actividad", onOpenActivity, fondo = BotonEnPlaca)
    }
}

/** Zona y sentido, sobre la camara. Mientras esta abierta no se lee. */
@Composable
private fun HojaPuerta(
    state: AccessUiState,
    onZone: (String?) -> Unit,
    onDirection: (String) -> Unit,
    onReload: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier.padding(12.dp).columna(560.dp).clip(RoundedCornerShape(24.dp)).background(EbtColors.Surface)
            .verticalScroll(rememberScrollState()).padding(20.dp),
    ) {
        Text(
            "¿Qué cuentas aquí?",
            style = MaterialTheme.typography.headlineSmall, color = EbtColors.Paper, modifier = Modifier.semantics { heading() },
        )
        Spacer(Modifier.height(EbtDimens.Gap))
        EbtSegmentos(SENTIDOS, state.direction, onDirection)
        Spacer(Modifier.height(EbtDimens.GapSmall))
        if (!state.zoneRequired) FilaZona("Todo el recinto", null, state.zoneId == null && state.zonaElegida) { onZone(null) }
        state.zones.forEach { zona ->
            FilaZona(zona.name, zona.capacity?.let { "${formatInt(it)} lugares" }, zona.id == state.zoneId) { onZone(zona.id) }
        }
        if (state.zonesOffline || state.error != null) {
            Text(
                "No se pudo leer la lista de zonas. Puedes seguir: cada lectura se guarda y se envía sola.",
                style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, modifier = Modifier.padding(top = EbtDimens.GapSmall),
            )
            EbtTextButton("Reintentar", onReload)
        }
        Spacer(Modifier.height(EbtDimens.Gap))
        EbtSecondaryButton(if (state.needsZone) "Ahora no" else "Listo", onClose, Modifier.fillMaxWidth())
    }
}

@Composable
private fun FilaZona(nombre: String, detalle: String?, elegida: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().selectable(selected = elegida, role = Role.RadioButton, onClick = onClick).lineaAbajo().heightIn(min = 56.dp).padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(nombre, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
            if (detalle != null) Text(detalle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
        }
        if (elegida) Icon(Icons.Outlined.Check, contentDescription = null, tint = EbtColors.Paper)
    }
}

@Composable
private fun CameraPermissionBlock(onAllow: () -> Unit, onSettings: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(EbtDimens.Gutter),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(Modifier.columna(420.dp)) {
            Text("La cámara es la puerta", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
            Spacer(Modifier.height(6.dp))
            Text(
                "ExperienceBT usa la cámara solo para leer el código del boleto en esta pantalla. " +
                    "No graba ni guarda imágenes.",
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Muted,
            )
            Spacer(Modifier.height(EbtDimens.Gap))
            EbtPrimaryButton("Permitir cámara", onClick = onAllow, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(EbtDimens.GapSmall))
            EbtSecondaryButton("Abrir ajustes de la app", onClick = onSettings, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(
                "Si ya la negaste antes, Android no vuelve a preguntar: se activa desde Ajustes › Permisos.",
                style = MaterialTheme.typography.labelSmall,
                color = EbtColors.Faint,
            )
        }
    }
}

@Composable
private fun ManualCaptureDialog(onDismiss: () -> Unit, onSubmit: (String) -> Unit) {
    var code by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Teclear código", color = EbtColors.Paper) },
        text = {
            Column {
                Text(
                    "Para boletos impresos o QR que no lee la cámara. Escribe el código tal cual aparece.",
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Muted,
                )
                Spacer(Modifier.height(EbtDimens.Gap))
                EbtTextField(
                    value = code,
                    onValueChange = { code = it },
                    label = "Código del boleto",
                    imeAction = ImeAction.Done,
                    onImeAction = { if (code.isNotBlank()) onSubmit(code) },
                )
            }
        },
        confirmButton = {
            EbtPrimaryButton("Validar", onClick = { if (code.isNotBlank()) onSubmit(code) }, enabled = code.isNotBlank())
        },
        dismissButton = { EbtTextButton("Cancelar", onClick = onDismiss) },
        containerColor = EbtColors.Surface,
        titleContentColor = EbtColors.Paper,
        textContentColor = EbtColors.Muted,
    )
}

// --------------------------------------------------------------- utilidades

private fun Context.hasCameraPermission(): Boolean =
    ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

private fun Context.openAppSettings() {
    val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { startActivity(intent) }
}
