package mx.experiencebt.mobile.ui.access

import mx.experiencebt.mobile.core.model.ScanVerdict
import mx.experiencebt.mobile.core.offline.SyncState
import mx.experiencebt.mobile.core.offline.SyncStatus
import mx.experiencebt.mobile.core.scan.DIRECTION_EXIT
import mx.experiencebt.mobile.ui.theme.EbtTone

/** Titulo grande del resultado a pantalla completa. */
fun ScanVerdict.title(): String = when (this) {
    ScanVerdict.ADMITTED -> "ADMITIDO"
    ScanVerdict.EXITED -> "SALIDA REGISTRADA"
    ScanVerdict.ALREADY_INSIDE -> "YA ESTÁ DENTRO"
    ScanVerdict.NOT_INSIDE -> "NO ESTÁ DENTRO"
    ScanVerdict.ZONE_FULL -> "ZONA LLENA"
    ScanVerdict.ZONE_REQUIRED -> "FALTA ZONA"
    ScanVerdict.INVALID -> "QR INVÁLIDO"
    ScanVerdict.NOT_FOUND -> "NO EXISTE"
    ScanVerdict.OFFLINE_QUEUED -> "EN COLA"
    ScanVerdict.ERROR -> "NO SE PUDO VALIDAR"
}

/** Etiqueta corta para las filas del historial. */
fun ScanVerdict.chip(): String = when (this) {
    ScanVerdict.ADMITTED -> "Admitido"
    ScanVerdict.EXITED -> "Salida"
    ScanVerdict.ALREADY_INSIDE -> "Ya dentro"
    ScanVerdict.NOT_INSIDE -> "No está dentro"
    ScanVerdict.ZONE_FULL -> "Zona llena"
    ScanVerdict.ZONE_REQUIRED -> "Falta zona"
    ScanVerdict.INVALID -> "Inválido"
    ScanVerdict.NOT_FOUND -> "No existe"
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
    ScanVerdict.OFFLINE_QUEUED -> EbtTone.Warning
    else -> EbtTone.Danger
}

fun directionLabel(direction: String): String = if (direction == DIRECTION_EXIT) "Salida" else "Entrada"

/** Texto y color de la barra de estado que la puerta ve siempre. */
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
