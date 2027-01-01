package mx.experiencebt.mobile.core.model

import com.squareup.moshi.JsonClass

/** `POST /access/scan`. `qrPayload` es el JSON crudo que trae el QR. */
@JsonClass(generateAdapter = false)
data class ScanRequest(
    val qrPayload: String? = null,
    val ticketCode: String? = null,
    val zoneId: String? = null,
    val scannedBy: String? = null,
    val direction: String = "ENTRY",
    val channel: String? = null,
    val clientLatencyMs: Long? = null,
    /** Solo en envios de la cola: hora ISO en que se leyo el boleto. Una API anterior al 24-12-2026 lo rechaza. */
    val offlineScannedAt: String? = null,
)

@JsonClass(generateAdapter = false)
data class ScanResponse(
    val success: Boolean = false,
    val direction: String? = null,
    val scanId: String? = null,
    val ticket: ScannedTicket? = null,
    val replayed: Boolean? = null,
    val serverMs: Long? = null,
)

@JsonClass(generateAdapter = false)
data class ScannedTicket(
    val code: String? = null,
    val section: String? = null,
    val row: String? = null,
    val seatNumber: String? = null,
    val eventTitle: String? = null,
)

@JsonClass(generateAdapter = false)
data class AccessZone(
    val id: String,
    val name: String,
    val capacity: Int? = null,
    val occupancy: Int? = null,
    val venueId: String? = null,
    val restricted: Boolean? = null,
)

@JsonClass(generateAdapter = false)
data class LatencyReport(val clientLatencyMs: Long)

/**
 * Resultado local de un escaneo, ya interpretado para la pantalla. El servidor
 * no manda codigos tipados (solo mensajes en espanol), asi que la clasificacion
 * se hace en `AccessRepository` a partir del texto y del status HTTP.
 */
enum class ScanVerdict { ADMITTED, EXITED, ALREADY_INSIDE, NOT_INSIDE, ZONE_FULL, ZONE_REQUIRED, TOO_EARLY, INVALID, NOT_FOUND, ALREADY_LEFT, DENIED, OFFLINE_QUEUED, ERROR }

data class ScanOutcome(
    val verdict: ScanVerdict,
    val message: String,
    val ticket: ScannedTicket? = null,
    val scanId: String? = null,
    val serverMs: Long? = null,
    val atEpochMs: Long = System.currentTimeMillis(),
) {
    val isPositive: Boolean get() = verdict == ScanVerdict.ADMITTED || verdict == ScanVerdict.EXITED
}
