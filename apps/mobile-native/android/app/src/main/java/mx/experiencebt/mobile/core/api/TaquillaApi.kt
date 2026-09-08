package mx.experiencebt.mobile.core.api

import mx.experiencebt.mobile.core.model.CashDropRequest
import mx.experiencebt.mobile.core.model.CheckoutRequest
import mx.experiencebt.mobile.core.model.CheckoutResponse
import mx.experiencebt.mobile.core.model.HoldRequest
import mx.experiencebt.mobile.core.model.HoldResponse
import mx.experiencebt.mobile.core.model.ManagerPinVerifyRequest
import mx.experiencebt.mobile.core.model.PosSession
import mx.experiencebt.mobile.core.model.PosTerminal
import mx.experiencebt.mobile.core.model.Receipt
import mx.experiencebt.mobile.core.model.SessionEndRequest
import mx.experiencebt.mobile.core.model.SessionStartRequest
import mx.experiencebt.mobile.core.model.TerminalInitRequest
import mx.experiencebt.mobile.core.model.WillCallFulfillRequest
import mx.experiencebt.mobile.core.model.WillCallLookupRequest
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

/**
 * Taquilla. Las respuestas sin DTO fijo se piden como `ResponseBody` y se
 * interpretan en el repositorio con `JsonMaps`.
 */
interface TaquillaApi {
    @POST("taquilla/terminal/init")
    suspend fun initTerminal(@Body body: TerminalInitRequest): PosTerminal

    @POST("taquilla/session/start")
    suspend fun startSession(@Body body: SessionStartRequest): PosSession

    @GET("taquilla/session/summary")
    suspend fun sessionSummary(@Query("sessionId") sessionId: String): ResponseBody

    @POST("taquilla/holds")
    suspend fun hold(@Body body: HoldRequest, @Header("X-Channel") channel: String = "TAQUILLA"): HoldResponse

    @POST("taquilla/holds/release")
    suspend fun releaseHold(@Body body: Map<String, String>): ResponseBody

    @POST("taquilla/checkout")
    suspend fun checkout(
        @Body body: CheckoutRequest,
        @Header("Idempotency-Key") idempotencyKey: String,
        @Header("X-Channel") channel: String = "TAQUILLA",
    ): CheckoutResponse

    @GET("taquilla/receipt/{orderId}")
    suspend fun receipt(@Path("orderId") orderId: String, @Query("terminalId") terminalId: String?): Receipt

    @POST("taquilla/willcall/lookup")
    suspend fun willCallLookup(@Body body: WillCallLookupRequest): ResponseBody

    @POST("taquilla/willcall/fulfill")
    suspend fun willCallFulfill(@Body body: WillCallFulfillRequest): ResponseBody

    @POST("taquilla/scan")
    suspend fun posScan(@Body body: Map<String, String>): ResponseBody

    @POST("taquilla/session/cash-drop")
    suspend fun cashDrop(@Body body: CashDropRequest): ResponseBody

    @POST("taquilla/session/end")
    suspend fun endSession(@Body body: SessionEndRequest): ResponseBody

    @POST("taquilla/manager-pin/verify")
    suspend fun verifyManagerPin(@Body body: ManagerPinVerifyRequest): ResponseBody

    @GET("taquilla/z-reports")
    suspend fun zReports(
        @Query("organizationId") organizationId: String?,
        @Query("take") take: Int = 20,
        @Query("skip") skip: Int = 0,
    ): ResponseBody

    @POST("taquilla/offline/sync/{terminalId}")
    suspend fun syncOffline(@Path("terminalId") terminalId: String, @Body body: Map<String, Any?>): ResponseBody
}
