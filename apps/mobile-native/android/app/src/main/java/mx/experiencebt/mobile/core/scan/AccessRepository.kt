package mx.experiencebt.mobile.core.scan

import android.os.SystemClock
import com.squareup.moshi.JsonDataException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.api.AccessApi
import mx.experiencebt.mobile.core.model.AccessLive
import mx.experiencebt.mobile.core.model.LatencyReport
import mx.experiencebt.mobile.core.model.ScanOutcome
import mx.experiencebt.mobile.core.model.ScanRequest
import mx.experiencebt.mobile.core.model.ScanVerdict
import mx.experiencebt.mobile.core.model.ScannedTicket
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.serverMessage
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.OfflineQueue
import okhttp3.ResponseBody
import retrofit2.HttpException
import retrofit2.http.GET
import retrofit2.http.Path
import retrofit2.http.Query
import java.io.IOException
import java.text.Normalizer
import java.util.Locale

const val DIRECTION_ENTRY = "ENTRY"
const val DIRECTION_EXIT = "EXIT"

/** `QueuedOp.kind` de un escaneo que no se pudo enviar. */
const val QUEUE_KIND_SCAN = "scan"

/** Zona de acceso tal como la pinta el selector de puerta. */
/** `restricted`: por ahí solo entran ciertos boletos; sin decir la zona, la API no deja pasar a nadie. */
data class ZoneOption(val id: String, val name: String, val capacity: Int?, val restricted: Boolean = false)

/**
 * Zonas del venue del evento.
 *
 * `zoneRequired` no es una preferencia de la app: si el venue tiene una sola
 * zona con aforo, la API rechaza TODO escaneo que llegue sin `zoneId`
 * ("Selecciona una zona: este venue tiene aforo por zona"). Por eso se calcula
 * aqui y la pantalla bloquea el escaneo hasta que haya zona elegida.
 */
data class ZonesSnapshot(
    val zones: List<ZoneOption>,
    val zoneRequired: Boolean,
)

/**
 * Resultado de un intento de escaneo. `ScanOutcome` es el contrato compartido;
 * `replayed` y `clientMs` son de esta capa: uno cuenta duplicados y el otro
 * alimenta el reporte de latencia.
 */
data class ScanResult(
    val outcome: ScanOutcome,
    val replayed: Boolean,
    val clientMs: Long?,
)

data class AforoZone(
    val id: String?,
    val name: String,
    val inside: Int?,
    val capacity: Int?,
    val entries: Int?,
    val exits: Int?,
    val denies: Int?,
)

data class AforoScanRow(
    val id: String,
    val scannedAt: String?,
    val success: Boolean,
    val direction: String,
    val reason: String?,
    val ticketCode: String?,
    val zoneName: String?,
)

/** Aforo en vivo ya normalizado para la pantalla. */
data class AforoSnapshot(
    val insideNow: Int? = null,
    val entriesToday: Int? = null,
    val exitsToday: Int? = null,
    val reentriesToday: Int? = null,
    val deniesToday: Int? = null,
    /** El servidor manda porcentaje 0-100, no proporcion. */
    val denyRatePercent: Double? = null,
    val zones: List<AforoZone> = emptyList(),
    val latencyAvgMs: Double? = null,
    val latencyP95Ms: Double? = null,
    val latencySamples: Int? = null,
    val recent: List<AforoScanRow> = emptyList(),
) {
    val isEmpty: Boolean
        get() = insideNow == null && entriesToday == null && exitsToday == null &&
            zones.isEmpty() && recent.isEmpty()

    /**
     * El servidor SIEMPRE manda `currentlyInside` y `denyRate` (numeros, nunca
     * nulos). Si ambos llegan vacios es que el DTO tipado no vio la respuesta,
     * no que no haya datos: toca releer el mismo endpoint en crudo.
     */
    val looksUnmapped: Boolean
        get() = insideNow == null && denyRatePercent == null
}

/**
 * Lectura cruda de las MISMAS rutas que ya declara `AccessApi`.
 *
 * Existe por dos desajustes reales entre el DTO y lo que responde la API hoy:
 *
 *  - `GET access/events/{id}/zones` devuelve el sobre
 *    `{eventId, eventTitle, venueId, venueName, zones:[…]}` y el metodo tipado
 *    espera `List<AccessZone>`: Moshi lanza `JsonDataException` siempre.
 *  - `GET metrics/access/live` responde `currentlyInside`, `reEntriesToday`,
 *    `denyRate`, `byZone[].zoneName/currentlyInside` y `recentScans`, nombres
 *    que `AccessLive` no declara, asi que llegan nulos.
 *
 * No se inventa ninguna ruta: son las dos de `AccessApi`, leidas con
 * `ResponseBody` + `JsonMaps`. En cuanto los DTO se alineen (ver notas del
 * agente) esta interfaz deja de usarse sola: el camino tipado gana.
 */
private interface AccessRawEndpoints {
    @GET("access/events/{eventId}/zones")
    suspend fun zones(@Path("eventId") eventId: String): ResponseBody

    @GET("metrics/access/live")
    suspend fun live(
        @Query("organizationId") organizationId: String?,
        @Query("eventId") eventId: String?,
    ): ResponseBody
}

/**
 * Puerta: zonas, escaneo, latencia y aforo.
 *
 * El escaneo nunca lanza por un rechazo de negocio; devuelve un `ScanOutcome`
 * con el veredicto ya clasificado para que la pantalla solo pinte. Solo se
 * propagan 401 (sesion) y 403 (sin permiso), que cambian de pantalla.
 */
class AccessRepository {

    private val api: AccessApi = ApiClient.service()
    private val raw: AccessRawEndpoints by lazy { ApiClient.authed.create(AccessRawEndpoints::class.java) }

    suspend fun zones(eventId: String): ZonesSnapshot = withContext(Dispatchers.IO) {
        val zones = try {
            api.zones(eventId).map { ZoneOption(it.id, it.name, it.capacity, it.restricted == true) }
        } catch (_: JsonDataException) {
            parseZonesEnvelope(raw.zones(eventId))
        }
        ZonesSnapshot(zones = zones, zoneRequired = zones.any { it.capacity != null || it.restricted })
    }

    /**
     * Un intento de puerta. `idempotencyKey` la genera quien llama y es la misma
     * que viaja a la cola: el servidor deduplica y responde `replayed=true` en
     * vez de admitir dos veces. `readAtMs` es el momento en que se leyo el
     * boleto y solo se usa si termina en la cola.
     */
    suspend fun scan(
        eventId: String,
        qrPayload: String?,
        ticketCode: String?,
        zoneId: String?,
        station: String?,
        direction: String,
        idempotencyKey: String,
        readAtMs: Long,
    ): ScanResult = withContext(Dispatchers.IO) {
        val request = ScanRequest(
            qrPayload = qrPayload?.takeIf { it.isNotBlank() },
            ticketCode = ticketCode?.takeIf { it.isNotBlank() },
            zoneId = zoneId?.takeIf { it.isNotBlank() },
            scannedBy = station?.takeIf { it.isNotBlank() },
            direction = if (direction == DIRECTION_EXIT) DIRECTION_EXIT else DIRECTION_ENTRY,
        )
        val startedAt = SystemClock.elapsedRealtime()
        try {
            val response = api.scan(request, idempotencyKey)
            val clientMs = SystemClock.elapsedRealtime() - startedAt
            ScanResult(
                outcome = successOutcome(response.direction ?: request.direction, response.ticket, response.scanId, response.serverMs),
                replayed = response.replayed == true,
                clientMs = clientMs,
            )
        } catch (_: IOException) {
            OfflineQueue.enqueue(queuedScan(eventId, request, idempotencyKey, readAtMs))
            enCola("Sin conexión. Se envía sola al volver la red.")
        } catch (e: HttpException) {
            if (e.code() == 429) {
                // La API corta por lecturas por minuto y la fila no puede ver un rojo por eso: el boleto no se reviso.
                OfflineQueue.enqueue(queuedScan(eventId, request, idempotencyKey, readAtMs))
                return@withContext enCola("Hay muchas lecturas a la vez. Se envía sola en un momento.")
            }
            if (e.code() == 401 || e.code() == 403) throw e
            ScanResult(outcome = classifyScanError(e), replayed = false, clientMs = null)
        }
    }

    /** Telemetria: mide submit→respuesta. Nunca lanza ni bloquea la puerta. */
    suspend fun reportLatency(scanId: String, clientMs: Long) {
        runCatching {
            withContext(Dispatchers.IO) {
                api.reportLatency(scanId, LatencyReport(clientMs.coerceIn(0L, 120_000L))).close()
            }
        }
    }

    /**
     * Aforo en vivo. Exige rol de reportes: un SCANNER puro recibe 403 y la
     * pantalla lo dice sin fallar.
     */
    suspend fun live(organizationId: String?, eventId: String): AforoSnapshot = withContext(Dispatchers.IO) {
        val mapped = fromTyped(api.live(organizationId, eventId))
        if (!mapped.looksUnmapped) mapped else fromRawLive(JsonMaps.toMap(raw.live(organizationId, eventId)))
    }
}

// ------------------------------------------------------------------ mapeo

private fun enCola(mensaje: String) =
    ScanResult(outcome = ScanOutcome(verdict = ScanVerdict.OFFLINE_QUEUED, message = mensaje), replayed = false, clientMs = null)

private fun successOutcome(
    direction: String,
    ticket: ScannedTicket?,
    scanId: String?,
    serverMs: Long?,
): ScanOutcome {
    val exit = direction == DIRECTION_EXIT
    return ScanOutcome(
        verdict = if (exit) ScanVerdict.EXITED else ScanVerdict.ADMITTED,
        message = if (exit) "Ya no cuenta dentro del recinto." else "Adelante, puede pasar.",
        ticket = ticket,
        scanId = scanId,
        serverMs = serverMs,
    )
}

/**
 * El servidor no manda codigos tipados: manda frases en espanol. Se clasifican
 * por texto normalizado (sin acentos, en minusculas) y el orden importa —
 * "este venue tiene aforo por zona" contiene "aforo" pero es falta de zona, no
 * zona llena.
 */
fun classifyScanError(error: Throwable): ScanOutcome {
    val server = (error as? HttpException)?.serverMessage()
    return ScanOutcome(
        verdict = veredictoDe(server.orEmpty()),
        message = server?.takeIf { it.isNotBlank() }?.let(::sinPrefijo) ?: error.toUserMessage("No se pudo validar el boleto."),
    )
}

/** «Entrada denegada: …» sobra debajo de un título que ya dice que no pasa. */
internal fun sinPrefijo(mensaje: String): String {
    val resto = mensaje.substringAfter("denegada: ", "")
    return if (resto.isBlank()) mensaje else resto.replaceFirstChar { it.uppercase() }
}

/** El veredicto que corresponde a la frase del servidor. */
internal fun veredictoDe(mensaje: String): ScanVerdict {
    val text = normalizeEs(mensaje)
    return when {
        text.contains("selecciona una zona") || text.contains("elige la zona") || text.contains("elige la del evento") -> ScanVerdict.ZONE_REQUIRED
        text.contains("puertas abren") -> ScanVerdict.TOO_EARLY
        text.contains("ya esta dentro") || text.contains("ya fue admitido") -> ScanVerdict.ALREADY_INSIDE
        text.contains("ya salio") -> ScanVerdict.ALREADY_LEFT
        text.contains("no esta dentro") || text.contains("no figura como dentro") -> ScanVerdict.NOT_INSIDE
        text.contains("llena") || text.contains("lleno") || text.contains("aforo") -> ScanVerdict.ZONE_FULL
        text.contains("invalido") || text.contains("expirado") || text.contains("mal formado") -> ScanVerdict.INVALID
        text.contains("no encontrado") || text.contains("no existe") -> ScanVerdict.NOT_FOUND
        // El servidor sí contestó y dijo que no: no es una falla de la lectura.
        text.contains("denegada") || text.contains("de otro evento") || text.contains("se compro en linea") -> ScanVerdict.DENIED
        else -> ScanVerdict.ERROR
    }
}

private fun normalizeEs(value: String): String =
    Normalizer.normalize(value.lowercase(Locale("es", "MX")), Normalizer.Form.NFD)
        .replace(Regex("\\p{Mn}+"), "")

private fun parseZonesEnvelope(body: ResponseBody): List<ZoneOption> {
    val text = body.string()
    val items = if (text.trimStart().startsWith("[")) {
        JsonMaps.toList(text)
    } else {
        JsonMaps.list(JsonMaps.toMap(text), "zones")
    }
    return items.mapNotNull { row ->
        val id = JsonMaps.str(row, "id")
        if (id.isBlank()) return@mapNotNull null
        ZoneOption(
            id = id,
            name = JsonMaps.str(row, "name", "zoneName").ifBlank { "Zona sin nombre" },
            capacity = JsonMaps.int(row, "capacity"),
            restricted = JsonMaps.bool(row, "restricted") == true,
        )
    }
}

private fun fromTyped(live: AccessLive): AforoSnapshot = AforoSnapshot(
    insideNow = live.insideNow,
    entriesToday = live.entriesToday,
    exitsToday = live.exitsToday,
    reentriesToday = live.reentriesToday,
    denyRatePercent = live.denialRate,
    zones = live.byZone.orEmpty().mapNotNull { z ->
        val name = z.name ?: return@mapNotNull null
        AforoZone(id = z.zoneId, name = name, inside = z.inside, capacity = z.capacity, entries = null, exits = null, denies = null)
    },
    latencyAvgMs = live.latency?.let { JsonMaps.num(it, "avgMsToday") },
    latencyP95Ms = live.latency?.let { JsonMaps.num(it, "p95MsToday") },
    latencySamples = live.latency?.let { JsonMaps.int(it, "sampleCountToday") },
    recent = live.feed.orEmpty().mapNotNull(::toScanRow),
)

private fun fromRawLive(root: Map<String, Any?>): AforoSnapshot {
    val latency = JsonMaps.map(root, "latency")
    val feed = JsonMaps.list(root, "recentScans").ifEmpty { JsonMaps.list(root, "feed") }
    return AforoSnapshot(
        insideNow = JsonMaps.int(root, "currentlyInside", "insideNow"),
        entriesToday = JsonMaps.int(root, "entriesToday"),
        exitsToday = JsonMaps.int(root, "exitsToday"),
        reentriesToday = JsonMaps.int(root, "reEntriesToday", "reentriesToday"),
        deniesToday = JsonMaps.int(root, "deniesToday"),
        denyRatePercent = JsonMaps.num(root, "denyRate", "denialRate"),
        zones = JsonMaps.list(root, "byZone").map { z ->
            AforoZone(
                id = JsonMaps.str(z, "zoneId").takeIf { it.isNotBlank() },
                name = JsonMaps.str(z, "zoneName", "name").ifBlank { "Sin zona" },
                inside = JsonMaps.int(z, "currentlyInside", "inside"),
                capacity = JsonMaps.int(z, "capacity"),
                entries = JsonMaps.int(z, "entries"),
                exits = JsonMaps.int(z, "exits"),
                denies = JsonMaps.int(z, "denies"),
            )
        },
        latencyAvgMs = JsonMaps.num(latency, "avgMsToday"),
        latencyP95Ms = JsonMaps.num(latency, "p95MsToday"),
        latencySamples = JsonMaps.int(latency, "sampleCountToday"),
        recent = feed.mapNotNull(::toScanRow),
    )
}

private fun toScanRow(row: Map<String, Any?>): AforoScanRow? {
    val id = JsonMaps.str(row, "id")
    if (id.isBlank()) return null
    return AforoScanRow(
        id = id,
        scannedAt = JsonMaps.str(row, "scannedAt", "createdAt").takeIf { it.isNotBlank() },
        success = JsonMaps.bool(row, "success") ?: true,
        direction = JsonMaps.str(row, "direction").ifBlank { DIRECTION_ENTRY },
        reason = JsonMaps.str(row, "reason").takeIf { it.isNotBlank() },
        ticketCode = JsonMaps.str(row, "ticketCode", "code").takeIf { it.isNotBlank() },
        zoneName = JsonMaps.str(row, "zoneName").takeIf { it.isNotBlank() },
    )
}

// ------------------------------------------------------------------ cola

private val scanRequestAdapter by lazy { ApiClient.moshi.adapter(ScanRequest::class.java) }

fun encodeScanRequest(request: ScanRequest): String = scanRequestAdapter.toJson(request)

fun decodeScanRequest(json: String): ScanRequest? =
    runCatching { scanRequestAdapter.fromJson(json) }.getOrNull()
