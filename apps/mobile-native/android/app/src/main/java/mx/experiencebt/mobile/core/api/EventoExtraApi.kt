package mx.experiencebt.mobile.core.api

import okhttp3.RequestBody
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

/** Mensajes, cortesias, lista de espera y enlaces compartidos de un evento. */
@JvmSuppressWildcards
interface EventoExtraApi {
    @GET("events/{eventId}/conversation")
    suspend fun conversacion(@Path("eventId") eventId: String): ResponseBody

    @GET("events/{eventId}/conversation/threads/{threadId}/messages")
    suspend fun mensajes(@Path("eventId") eventId: String, @Path("threadId") threadId: String): ResponseBody

    @POST("events/{eventId}/conversation/threads/{threadId}/messages")
    suspend fun escribir(@Path("eventId") eventId: String, @Path("threadId") threadId: String, @Body body: RequestBody): ResponseBody

    /** Con `dryRun` solo revisa la lista. Sin el, emite los boletos y manda los correos. */
    @POST("events/manage/{eventId}/comps")
    suspend fun cortesias(@Path("eventId") eventId: String, @Body body: RequestBody): ResponseBody

    /** `{ link, sources[] }`: cuanto vendio cada enlace compartido. */
    @GET("admin/events/{eventId}/sources")
    suspend fun origenes(@Path("eventId") eventId: String): ResponseBody

    @GET("waitlist/event/{eventId}")
    suspend fun espera(@Path("eventId") eventId: String, @Query("limit") limit: Int = 200): ResponseBody

    @GET("waitlist/event/{eventId}/stats")
    suspend fun esperaCifras(@Path("eventId") eventId: String): ResponseBody

    /** Manda correo a los primeros `limit` que siguen esperando. */
    @POST("waitlist/event/{eventId}/notify")
    suspend fun avisarEspera(@Path("eventId") eventId: String, @Query("limit") limit: Int, @Header("Idempotency-Key") clave: String): ResponseBody
}
