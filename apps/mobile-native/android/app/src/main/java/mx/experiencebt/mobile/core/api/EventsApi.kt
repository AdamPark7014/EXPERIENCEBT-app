package mx.experiencebt.mobile.core.api

import mx.experiencebt.mobile.core.model.ChannelHealth
import mx.experiencebt.mobile.core.model.EventHub
import mx.experiencebt.mobile.core.model.EventSchedule
import okhttp3.RequestBody
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query

/** Consola de evento y plataforma: eventos, fechas, canales, metricas, ordenes. */
interface EventsApi {
    @GET("events/manage/{eventId}/hub")
    suspend fun hub(@Path("eventId") eventId: String): EventHub

    @GET("events/schedule/events/{eventId}")
    suspend fun schedule(@Path("eventId") eventId: String): EventSchedule

    @PATCH("events/schedule/events/{eventId}/reschedule")
    suspend fun reschedule(@Path("eventId") eventId: String, @Body body: Map<String, @JvmSuppressWildcards Any?>): ResponseBody

    @PATCH("events/schedule/events/{eventId}/cancel")
    suspend fun cancelar(@Path("eventId") eventId: String, @Body body: Map<String, @JvmSuppressWildcards Any?>): ResponseBody

    /** `{ people }`: a cuantas personas les llegaria el aviso. */
    @GET("events/schedule/events/{eventId}/buyers")
    suspend fun compradores(@Path("eventId") eventId: String): ResponseBody

    @PUT("events/schedule/events/{eventId}/windows")
    suspend fun windows(@Path("eventId") eventId: String, @Body body: RequestBody): ResponseBody

    @PUT("events/manage/{eventId}/offers/{offerId}")
    suspend fun offer(@Path("eventId") eventId: String, @Path("offerId") offerId: String, @Body body: RequestBody): ResponseBody

    @GET("events/manage/{eventId}/sale-settings")
    suspend fun saleSettings(@Path("eventId") eventId: String): ResponseBody

    @PUT("events/manage/{eventId}/sale-settings")
    suspend fun saveSaleSettings(@Path("eventId") eventId: String, @Body body: RequestBody): ResponseBody

    /** `{ enabled, admitPerMinute, passMinutes }` */
    @GET("events/manage/{eventId}/queue")
    suspend fun fila(@Path("eventId") eventId: String): ResponseBody

    @PUT("events/manage/{eventId}/queue")
    suspend fun guardarFila(@Path("eventId") eventId: String, @Body body: RequestBody): ResponseBody

    @POST("channels/{eventId}/configure")
    suspend fun configureChannels(@Path("eventId") eventId: String, @Body body: RequestBody): ResponseBody

    /** CSV de todo el cliente; no acepta filtro por evento. */
    @GET("reports/export/sales/{orgId}")
    suspend fun salesCsv(@Path("orgId") orgId: String, @Query("page") page: Int, @Query("pageSize") pageSize: Int): ResponseBody

    @GET("events/schedule/calendar")
    suspend fun calendar(@Query("from") from: String, @Query("to") to: String): ResponseBody

    @GET("channels/{eventId}/health")
    suspend fun channelHealth(@Path("eventId") eventId: String): List<ChannelHealth>

    @POST("channels/{eventId}/allocate-inventory")
    suspend fun allocate(@Path("eventId") eventId: String, @Body body: Map<String, Any?>): ResponseBody

    /** KPIs anidados bajo `kpis.*.value`; el repo los aplana con JsonMaps. */
    @GET("metrics/executive")
    suspend fun executive(
        @Query("organizationId") organizationId: String?,
        @Query("eventId") eventId: String? = null,
        @Query("from") from: String? = null,
        @Query("to") to: String? = null,
    ): ResponseBody

    @GET("metrics/orders")
    suspend fun ordersMetrics(
        @Query("organizationId") organizationId: String?,
        @Query("eventId") eventId: String? = null,
        @Query("from") from: String? = null,
        @Query("to") to: String? = null,
    ): ResponseBody

    @GET("metrics/events/sales-pace")
    suspend fun salesPace(
        @Query("organizationId") organizationId: String?,
        @Query("eventId") eventId: String? = null,
        @Query("from") from: String? = null,
        @Query("to") to: String? = null,
    ): ResponseBody

    @GET("metrics/timeseries")
    suspend fun timeseries(
        @Query("organizationId") organizationId: String?,
        @Query("metric") metric: String,
        @Query("granularity") granularity: String = "day",
        @Query("eventId") eventId: String? = null,
        @Query("from") from: String? = null,
        @Query("to") to: String? = null,
    ): ResponseBody

    @GET("admin/platform/money-waiting")
    suspend fun moneyWaiting(): ResponseBody

    @GET("metrics/alerts")
    suspend fun alerts(@Query("organizationId") organizationId: String?): ResponseBody

    @GET("admin/orders")
    suspend fun orders(
        @Query("organizationId") organizationId: String? = null,
        @Query("eventId") eventId: String? = null,
        @Query("status") status: String? = null,
        @Query("cursor") cursor: String? = null,
        @Query("limit") limit: Int = 40,
        /** Folio, nombre o correo del comprador, o nombre del evento. */
        @Query("q") q: String? = null,
    ): ResponseBody

    /** Vuelve a mandar la confirmacion y los boletos. `force`: aunque ya haya entrado. */
    @POST("admin/orders/{orderId}/resend-email")
    suspend fun reenviarBoletos(@Path("orderId") orderId: String, @Body body: Map<String, Boolean>, @Query("organizationId") organizationId: String): ResponseBody

    @PATCH("admin/orders/{orderId}/buyer-email")
    suspend fun corregirCorreo(@Path("orderId") orderId: String, @Body body: RequestBody, @Query("organizationId") organizationId: String): ResponseBody

    /** Solo una compra sin pagar: la pagada se reembolsa. */
    @POST("admin/orders/{orderId}/cancel")
    suspend fun cancelarOrden(@Path("orderId") orderId: String, @Body body: Map<String, String>, @Query("organizationId") organizationId: String): ResponseBody

    @GET("admin/orders/{orderId}")
    suspend fun order(
        @Path("orderId") orderId: String,
        @Query("organizationId") organizationId: String? = null,
    ): ResponseBody

    @POST("admin/orders/{orderId}/refund")
    suspend fun refund(
        @Path("orderId") orderId: String,
        @Body body: Map<String, Any?>,
        @Query("organizationId") organizationId: String? = null,
    ): ResponseBody

    @GET("admin/platform/overview")
    suspend fun platformOverview(
        @Query("organizationId") organizationId: String? = null,
    ): ResponseBody

    @GET("admin/platform/clients")
    suspend fun clients(): ResponseBody

    /** Catalogo de recintos: la lista, sin los planos. */
    @GET("admin/platform/venue-catalog")
    suspend fun venueCatalog(@Query("take") take: Int = 200): ResponseBody

    @GET("admin/platform/venue-catalog/{id}")
    suspend fun venueCatalogDetail(@Path("id") id: String): ResponseBody

    @POST("admin/platform/venue-catalog/{id}/chat")
    suspend fun venueCatalogChat(@Path("id") id: String, @Body body: Map<String, @JvmSuppressWildcards Any?>): ResponseBody

    @GET("admin/platform/venue-catalog")
    suspend fun buscarRecintos(@Query("q") q: String): ResponseBody

    /** Recintos que este cliente ya uso. */
    @GET("admin/platform/clients/{id}/venues")
    suspend fun recintosDeCliente(@Path("id") id: String): ResponseBody

    // Alta de clientes y eventos con arte. Los cuerpos van ya en JSON: llevan imagenes y mapas anidados.

    /** Lee carteles, fotos y logos. No guarda nada. Tarda: `ApiClient` le da mas tiempo. */
    @POST("ai-studio/arte/interpretar")
    suspend fun interpretarArte(@Body body: RequestBody): ResponseBody

    @POST("ai-studio/arte/evento")
    suspend fun arteDeEvento(@Body body: RequestBody): ResponseBody

    @POST("ai-studio/storefront/{id}/photos")
    suspend fun fotoDeCliente(@Path("id") id: String, @Body body: RequestBody): ResponseBody

    @POST("ai-studio/domains/{id}/provision")
    suspend fun abrirDominio(@Path("id") id: String, @Body body: RequestBody): ResponseBody

    @POST("admin/platform/clients")
    suspend fun crearCliente(@Body body: RequestBody): ResponseBody

    @PATCH("admin/platform/clients/{id}")
    suspend fun cambiarCliente(@Path("id") id: String, @Body body: RequestBody): ResponseBody

    @POST("admin/platform/clients/{id}/assets")
    suspend fun imagenDeCliente(@Path("id") id: String, @Body body: RequestBody): ResponseBody

    /** Tres logotipos que arma la plataforma con el nombre y los colores. */
    @GET("admin/platform/clients/{id}/logotipo")
    suspend fun logotipos(@Path("id") id: String): ResponseBody

    @PUT("admin/platform/clients/{id}/logotipo")
    suspend fun ponerLogotipo(@Path("id") id: String, @Body body: RequestBody): ResponseBody

    @POST("admin/platform/clients/{id}/events")
    suspend fun crearEventoDeCliente(@Path("id") id: String, @Body body: RequestBody): ResponseBody

    /** Contabilidad: totales, clientes con sus eventos y cobros. Solo plataforma. */
    @GET("admin/platform/ledger")
    suspend fun ledger(
        @Query("from") from: String,
        @Query("organizationId") organizationId: String? = null,
        @Query("eventId") eventId: String? = null,
        @Query("limit") limit: Int = 80,
    ): ResponseBody

    @GET("admin/payouts")
    suspend fun payouts(@Query("organizationId") organizationId: String? = null): ResponseBody

    @GET("organization/{orgId}/audit")
    suspend fun audit(
        @Path("orgId") orgId: String,
        @Query("cursor") cursor: String? = null,
        @Query("limit") limit: Int = 50,
        @Query("action") action: String? = null,
    ): ResponseBody

    @GET("venues/{venueId}/access-zones")
    suspend fun accessZones(@Path("venueId") venueId: String): ResponseBody

    @POST("venues/{venueId}/access-zones")
    suspend fun createZone(@Path("venueId") venueId: String, @Body body: Map<String, Any?>): ResponseBody

    @PATCH("venues/{venueId}/access-zones/{zoneId}")
    suspend fun updateZone(
        @Path("venueId") venueId: String,
        @Path("zoneId") zoneId: String,
        @Body body: Map<String, Any?>,
    ): ResponseBody
}
