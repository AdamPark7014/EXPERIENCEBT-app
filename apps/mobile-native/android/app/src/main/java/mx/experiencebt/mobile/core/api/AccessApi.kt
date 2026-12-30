package mx.experiencebt.mobile.core.api

import mx.experiencebt.mobile.core.model.AccessLive
import mx.experiencebt.mobile.core.model.AccessZone
import mx.experiencebt.mobile.core.model.LatencyReport
import mx.experiencebt.mobile.core.model.ScanRequest
import mx.experiencebt.mobile.core.model.ScanResponse
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

/** Control de acceso en puerta. Requiere `ticket:scan`. */
@JvmSuppressWildcards
interface AccessApi {
    /**
     * `Idempotency-Key` es obligatorio desde la app: la cola offline reintenta
     * con la misma clave y el servidor deduplica en vez de admitir dos veces.
     */
    @POST("access/scan")
    suspend fun scan(
        @Body body: ScanRequest,
        @Header("Idempotency-Key") idempotencyKey: String,
    ): ScanResponse

    @PATCH("access/scans/{scanId}/latency")
    suspend fun reportLatency(@Path("scanId") scanId: String, @Body body: LatencyReport): ResponseBody

    @GET("access/events/{eventId}/zones")
    suspend fun zones(@Path("eventId") eventId: String): List<AccessZone>

    /**
     * Aforo en vivo. Exige `analytics:read`, que un SCANNER puro no tiene: la
     * pantalla lo pide y, si responde 403, esconde el panel sin fallar.
     */
    @GET("metrics/access/live")
    suspend fun live(
        @Query("organizationId") organizationId: String? = null,
        @Query("eventId") eventId: String? = null,
    ): AccessLive
}
