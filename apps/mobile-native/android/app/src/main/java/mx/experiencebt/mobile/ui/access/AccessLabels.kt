package mx.experiencebt.mobile.ui.access

import mx.experiencebt.mobile.core.model.ScanVerdict
import mx.experiencebt.mobile.core.offline.SyncState
import mx.experiencebt.mobile.core.offline.SyncStatus
import mx.experiencebt.mobile.core.scan.DIRECTION_EXIT
import androidx.compose.ui.graphics.Color
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtTone

/** Titulo de la tarjeta del veredicto. */
fun ScanVerdict.title(): String = when (this) {
    ScanVerdict.ADMITTED -> "Adelante"
    ScanVerdict.EXITED -> "Salida registrada"
    ScanVerdict.ALREADY_INSIDE -> "Ya está dentro"
    ScanVerdict.NOT_INSIDE -> "No está dentro"
    ScanVerdict.ZONE_FULL -> "Zona llena"
    ScanVerdict.ZONE_REQUIRED -> "Falta elegir la zona"
    ScanVerdict.TOO_EARLY -> "Aún no abren las puertas"
    ScanVerdict.INVALID -> "QR inválido"
    ScanVerdict.NOT_FOUND -> "No existe"
    ScanVerdict.ALREADY_LEFT -> "Ya salió"
    ScanVerdict.DENIED -> "Boleto rechazado"
    ScanVerdict.OFFLINE_QUEUED -> "Guardado sin validar"
    ScanVerdict.ERROR -> "No se pudo validar"
}

/** Etiqueta corta para las filas del historial. */
fun ScanVerdict.chip(): String = when (this) {
    ScanVerdict.ADMITTED -> "Admitido"
    ScanVerdict.EXITED -> "Salida"
    ScanVerdict.ALREADY_INSIDE -> "Ya dentro"
    ScanVerdict.NOT_INSIDE -> "No está dentro"
    ScanVerdict.ZONE_FULL -> "Zona llena"
    ScanVerdict.ZONE_REQUIRED -> "Falta zona"
    ScanVerdict.TOO_EARLY -> "Aún no abre"
    ScanVerdict.INVALID -> "Inválido"
    ScanVerdict.NOT_FOUND -> "No existe"
    ScanVerdict.ALREADY_LEFT -> "Ya salió"
    ScanVerdict.DENIED -> "Rechazado"
    ScanVerdict.OFFLINE_QUEUED -> "En cola"
    ScanVerdict.ERROR -> "Error"
}

/**
 * Verde solo cuando el servidor confirmo. Lo encolado va en ambar a proposito:
 * nadie sabe todavia si ese boleto entra, y pintarlo de verde es mentirle al
 * de la puerta.
 */
fun ScanVerdict.tone(): EbtTone = when (this) {
    ScanVerdict.ADMITTED, ScanVerdict.EXITED -> EbtTone.Success
    // El boleto es bueno: solo llegó antes de tiempo.
    ScanVerdict.OFFLINE_QUEUED, ScanVerdict.TOO_EARLY -> EbtTone.Warning
    else -> EbtTone.Danger
}

fun directionLabel(direction: String): String = if (direction == DIRECTION_EXIT) "Salida" else "Entrada"

/** Relleno del veredicto con letra blanca: mismo criterio que [tone]. La salida va en azul para no confundirla con una entrada. */
fun ScanVerdict.relleno(): Color = when (this) {
    ScanVerdict.ADMITTED -> EbtColors.Pasa
    ScanVerdict.EXITED -> EbtColors.Sale
    ScanVerdict.OFFLINE_QUEUED, ScanVerdict.TOO_EARLY -> EbtColors.Espera
    else -> EbtColors.NoPasa
}

/** Hay algo que atender en la red: sin conexion, o lecturas por enviar. Al dia no se avisa. */
fun SyncStatus.pideAtencion(): Boolean = state == SyncState.OFFLINE || pending > 0

/** Texto y color del aviso de red. */
fun syncBarText(status: SyncStatus): Pair<String, EbtTone> = when (status.state) {
    SyncState.OFFLINE ->
        (if (status.pending > 0) "Sin conexión · ${status.pending} por enviar" else "Sin conexión") to EbtTone.Warning
    SyncState.SYNCING ->
        (if (status.pending > 0) "Sincronizando… ${status.pending} pendientes" else "Sincronizando…") to EbtTone.Info
    SyncState.SYNCED ->
        "Al día" to EbtTone.Success
    SyncState.ONLINE ->
        if (status.pending > 0) "En línea · ${status.pending} por enviar · toca para reenviar" to EbtTone.Warning
        else "En línea" to EbtTone.Success
}
