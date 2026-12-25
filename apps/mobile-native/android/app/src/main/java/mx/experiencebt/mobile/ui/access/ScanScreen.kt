package mx.experiencebt.mobile.ui.access

import androidx.compose.foundation.layout.PaddingValues
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.ui.util.formatInt
import androidx.compose.ui.graphics.Color
import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.FlashlightOff
import androidx.compose.material.icons.outlined.FlashlightOn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import kotlinx.coroutines.delay
import mx.experiencebt.mobile.core.model.ScanVerdict
import mx.experiencebt.mobile.core.scan.DIRECTION_ENTRY
import mx.experiencebt.mobile.core.scan.DIRECTION_EXIT
import mx.experiencebt.mobile.core.scan.ZoneOption
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSelectedButton
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.theme.fg
import mx.experiencebt.mobile.ui.components.LocalAncho
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import mx.experiencebt.mobile.ui.event.Kpi
import mx.experiencebt.mobile.ui.event.KpiGrid

private const val FLASH_MS = 1_200L

/**
 * La pantalla que se mira toda la noche: camara, veredicto y nada mas.
 *
 * Reglas de la puerta que se ven aqui:
 *  - Si el venue tiene aforo por zona, no se escanea hasta elegir zona. El
 *    servidor rechazaria todo y el operador no sabria por que.
 *  - El resultado tapa la pantalla ~1.2 s con color, vibra y suena. No hay que
 *    leer para saber si pasa o no pasa.
 *  - Sin red no se bloquea nada: se guarda con su clave y se avisa en ambar.
 */
@Composable
fun ScanScreen(
    vm: AccessViewModel,
    onOpenSettings: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val state by vm.state.collectAsState()
    val context = LocalContext.current
    val feedback = rememberScanFeedback(state.sound)

    var cameraError by remember { mutableStateOf<String?>(null) }
    var manualOpen by remember { mutableStateOf(false) }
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

    val flash = state.flash
    LaunchedEffect(flash?.id) {
        if (flash != null) {
            feedback.play(flash.verdict)
            delay(FLASH_MS)
            vm.dismissFlash()
        }
    }

    val error = state.error
    val camError = cameraError

    val doble = LocalAncho.current.doble
    val visor = @Composable { hueco: Modifier ->
            Box(hueco) {
                when {
                    state.loading -> EbtLoading("Preparando la puerta…")
                    state.forbidden -> EbtForbidden("el control de acceso de este evento")
                    error != null -> EbtError(error, onRetry = vm::reload)
                    !granted -> CameraPermissionBlock(
                        onAllow = { permissionLauncher.launch(Manifest.permission.CAMERA) },
                        onSettings = { context.openAppSettings() },
                    )
                    state.needsZone -> ZonePicker(
                        zones = state.zones,
                        selected = state.zoneId,
                        onPick = { zoneId -> vm.setZone(zoneId) },
                        title = "Elige la zona de esta puerta",
                        body = "Así contamos a la gente que entra por cada puerta.",
                    )
                    camError != null -> EbtError(camError, onRetry = { cameraError = null })
                    else -> {
                        KeepScreenOn()
                        QrCamera(
                            active = state.canScan && !state.submitting && state.flash == null,
                            torch = state.torch,
                            onCode = vm::onCode,
                            onError = { message -> cameraError = message },
                            modifier = Modifier.fillMaxSize(),
                        )
                        ScanReticle()
                        if (state.submitting) {
                            LinearProgressIndicator(
                                modifier = Modifier.fillMaxWidth().align(Alignment.TopCenter),
                                color = EbtColors.Silver,
                                trackColor = EbtColors.Border,
                            )
                        }
                        if (state.zonesOffline) {
                            OfflineZonesNote(
                                modifier = Modifier.align(Alignment.BottomCenter).padding(EbtDimens.Gutter),
                                onRetry = vm::reload,
                            )
                        }
                    }
                }
            }
    }
    val mandos = @Composable {
        ScanControls(
            isExit = state.isExit,
            torch = state.torch,
            enabled = state.canScan,
            onDirection = vm::setDirection,
            onTorch = vm::toggleTorch,
            onManual = { manualOpen = true },
        )
    }

    EbtScreen(modifier) {
        if (doble) {
            // Tableta acostada: la camara a todo lo alto y los mandos a la derecha, donde cae el pulgar.
            Row(Modifier.fillMaxSize()) {
                visor(Modifier.weight(1f).fillMaxHeight())
                Column(Modifier.width(360.dp).fillMaxHeight().background(EbtColors.InkSoft).verticalScroll(rememberScrollState())) {
                    ScanContextBar(state = state, onOpenSettings = onOpenSettings)
                    EbtDivider()
                    mandos()
                    EbtDivider()
                    KpiGrid(
                        listOf(
                            Kpi("Admitidos", state.counters.admitted.toString(), tone = EbtTone.Success),
                            Kpi("Denegados", state.counters.denied.toString(), tone = EbtTone.Danger),
                            Kpi("Duplicados", state.counters.duplicates.toString()),
                            Kpi("En cola", state.counters.queued.toString(), tone = EbtTone.Warning),
                        ),
                        Modifier.padding(EbtDimens.Gutter),
                    )
                }
            }
        } else Column(Modifier.fillMaxSize()) {
            ScanContextBar(state = state, onOpenSettings = onOpenSettings)
            EbtDivider()
            visor(Modifier.weight(1f).fillMaxWidth())
            // Sin zona no se puede escanear: primero la eleccion, despues los mandos.
            if (!state.needsZone) {
                EbtDivider()
                mandos()
                CounterStrip(state)
            }
        }

        if (flash != null) {
            FlashOverlay(flash = flash, onDismiss = vm::dismissFlash)
        }
    }

    if (manualOpen) {
        ManualCaptureDialog(
            onDismiss = { manualOpen = false },
            onSubmit = { code ->
                manualOpen = false
                vm.submitManual(code)
            },
        )
    }
}

// --------------------------------------------------------------- piezas

@Composable
private fun ScanContextBar(state: AccessUiState, onOpenSettings: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(onClick = onOpenSettings)
            .padding(horizontal = EbtDimens.Gutter, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                state.zoneName ?: if (state.zoneRequired) "Sin zona elegida" else "Todo el recinto",
                style = MaterialTheme.typography.bodyLarge,
                color = EbtColors.Paper,
            )
            Text(
                state.station.ifBlank { "Sin estación · toca para nombrarla" },
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Muted,
            )
        }
        EbtChip(
            text = directionLabel(state.direction),
            tone = if (state.isExit) EbtTone.Info else EbtTone.Success,
        )
    }
}

@Composable
private fun ScanControls(
    isExit: Boolean,
    torch: Boolean,
    enabled: Boolean,
    onDirection: (String) -> Unit,
    onTorch: () -> Unit,
    onManual: () -> Unit,
) {
    Column(Modifier.fillMaxWidth().padding(EbtDimens.Gutter)) {
        Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall), modifier = Modifier.fillMaxWidth()) {
            if (isExit) {
                EbtSecondaryButton("Entrada", onClick = { onDirection(DIRECTION_ENTRY) }, modifier = Modifier.weight(1f))
                EbtSelectedButton("Salida", onClick = { onDirection(DIRECTION_EXIT) }, modifier = Modifier.weight(1f))
            } else {
                EbtSelectedButton("Entrada", onClick = { onDirection(DIRECTION_ENTRY) }, modifier = Modifier.weight(1f))
                EbtSecondaryButton("Salida", onClick = { onDirection(DIRECTION_EXIT) }, modifier = Modifier.weight(1f))
            }
        }
        Spacer(Modifier.height(EbtDimens.GapSmall))
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            EbtSecondaryButton(
                "Capturar código",
                onClick = onManual,
                modifier = Modifier.weight(1f),
                enabled = enabled,
            )
            Spacer(Modifier.width(EbtDimens.GapSmall))
            IconButton(onClick = onTorch) {
                Icon(
                    if (torch) Icons.Outlined.FlashlightOn else Icons.Outlined.FlashlightOff,
                    contentDescription = if (torch) "Apagar linterna" else "Encender linterna",
                    tint = if (torch) EbtColors.Silver else EbtColors.Muted,
                )
            }
        }
    }
}

@Composable
private fun CounterStrip(state: AccessUiState) {
    Row(
        Modifier
            .fillMaxWidth()
            .background(EbtColors.InkSoft)
            .padding(horizontal = EbtDimens.Gutter, vertical = 10.dp),
    ) {
        Counter("Admitidos", state.counters.admitted, EbtTone.Success, Modifier.weight(1f))
        Counter("Denegados", state.counters.denied, EbtTone.Danger, Modifier.weight(1f))
        Counter("Duplicados", state.counters.duplicates, EbtTone.Neutral, Modifier.weight(1f))
        Counter("En cola", state.counters.queued, EbtTone.Warning, Modifier.weight(1f))
    }
}

@Composable
private fun Counter(label: String, value: Int, tone: EbtTone, modifier: Modifier = Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value.toString(), style = MaterialTheme.typography.titleMedium, color = tone.fg())
        Text(label, style = MaterialTheme.typography.labelSmall, color = EbtColors.Faint)
    }
}

/** Marco de puntería: dice donde poner el codigo sin tapar la imagen. */
@Composable
private fun ScanReticle() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Box(
            Modifier
                .size(232.dp)
                .border(2.dp, Color.White, RoundedCornerShape(EbtDimens.Radius)),
        )
    }
}

@Composable
private fun OfflineZonesNote(onRetry: () -> Unit, modifier: Modifier = Modifier) {
    EbtCard(modifier = modifier, padding = 12.dp) {
        Text("Sin red al abrir la puerta", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
        Text(
            "No se pudo leer la lista de zonas. Puedes seguir escaneando: cada lectura se guarda y se envía sola.",
            style = MaterialTheme.typography.bodySmall,
            color = EbtColors.Muted,
        )
        Spacer(Modifier.height(EbtDimens.GapSmall))
        EbtSecondaryButton("Reintentar", onClick = onRetry)
    }
}

@Composable
private fun CameraPermissionBlock(onAllow: () -> Unit, onSettings: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(EbtDimens.Gutter),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        EbtCard {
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

/** Selector de zona. Se usa como bloqueo en Escanear y como ajuste en Ajustes. */
@Composable
fun ZonePicker(
    zones: List<ZoneOption>,
    selected: String?,
    onPick: (String) -> Unit,
    title: String,
    body: String,
    modifier: Modifier = Modifier,
) {
    Column(modifier.fillMaxSize()) {
        Column(Modifier.padding(EbtDimens.Gutter)) {
            Text(title, style = MaterialTheme.typography.headlineSmall, color = EbtColors.Paper)
            Spacer(Modifier.height(4.dp))
            Text(body, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
        }
        if (zones.isEmpty()) {
            Text(
                "Este recinto no tiene zonas configuradas.",
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Muted,
                modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
            )
        } else {
            LazyColumn(
                Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(start = EbtDimens.Gutter, end = EbtDimens.Gutter, bottom = EbtDimens.Gutter),
                verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
            ) {
                items(zones, key = { it.id }) { zone ->
                    EbtCard(padding = 0.dp) {
                        EbtRow(
                            title = zone.name,
                            subtitle = zone.capacity?.let { "${formatInt(it)} lugares" } ?: "Sin límite de lugares",
                            art = R.drawable.mod_llegar,
                            trailing = if (zone.id == selected) ({ EbtChip("Elegida", EbtTone.Success) }) else null,
                            onClick = { onPick(zone.id) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ManualCaptureDialog(onDismiss: () -> Unit, onSubmit: (String) -> Unit) {
    var code by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Capturar código", color = EbtColors.Paper) },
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

/**
 * Veredicto a pantalla completa. Color primero, letra despues: a dos metros y
 * de noche lo unico que se distingue es el color.
 */
@Composable
private fun FlashOverlay(flash: ScanFlash, onDismiss: () -> Unit) {
    val tone = flash.verdict.tone()
    Column(
        Modifier
            .fillMaxSize()
            .background(tone.fg())
            .clickable(onClick = onDismiss)
            .padding(28.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            flash.verdict.title(),
            style = MaterialTheme.typography.displaySmall,
            color = EbtColors.Ink,
            fontWeight = FontWeight.Bold,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            directionLabel(flash.direction),
            style = MaterialTheme.typography.titleMedium,
            color = EbtColors.Ink,
        )
        val ticket = flash.ticket
        if (ticket != null) {
            Spacer(Modifier.height(EbtDimens.Gap))
            ticket.code?.let {
                Text(it, style = MaterialTheme.typography.titleLarge, color = EbtColors.Ink, textAlign = TextAlign.Center)
            }
            val seat = listOfNotNull(
                ticket.section?.let { "Sección $it" },
                ticket.row?.let { "Fila $it" },
                ticket.seatNumber?.let { "Asiento $it" },
            ).joinToString(" · ")
            if (seat.isNotBlank()) {
                Text(seat, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Ink, textAlign = TextAlign.Center)
            }
        }
        Spacer(Modifier.height(EbtDimens.Gap))
        Text(
            flash.message,
            style = MaterialTheme.typography.bodyMedium,
            color = EbtColors.Ink,
            textAlign = TextAlign.Center,
        )
        if (flash.verdict == ScanVerdict.OFFLINE_QUEUED) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(
                "Todavía no está validado: se confirma al volver la red.",
                style = MaterialTheme.typography.labelMedium,
                color = EbtColors.Ink,
                textAlign = TextAlign.Center,
            )
        }
    }
}

// --------------------------------------------------------------- utilidades

private fun Context.hasCameraPermission(): Boolean =
    ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

private fun Context.openAppSettings() {
    val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { startActivity(intent) }
}
