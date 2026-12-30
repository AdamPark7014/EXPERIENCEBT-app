package mx.experiencebt.mobile.core.api

import mx.experiencebt.mobile.core.model.ConfirmPrintRequest
import mx.experiencebt.mobile.core.model.PrinterProfile
import mx.experiencebt.mobile.core.model.RenderTestRequest
import mx.experiencebt.mobile.core.model.RenderTicketsRequest
import mx.experiencebt.mobile.core.model.RenderedPrint
import mx.experiencebt.mobile.core.model.SavePrinterRequest
import mx.experiencebt.mobile.core.model.SavedPrinter
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query

/** Impresoras térmicas de red. El servidor arma los comandos; el teléfono los entrega por el Wi-Fi. */
@JvmSuppressWildcards
interface PrintingApi {
    @GET("taquilla/printing/profiles")
    suspend fun profiles(): List<PrinterProfile>

    @GET("taquilla/printing/printers")
    suspend fun printers(@Query("organizationId") organizationId: String?): List<SavedPrinter>

    @POST("taquilla/printing/printers")
    suspend fun savePrinter(@Body body: SavePrinterRequest): SavedPrinter

    @POST("taquilla/printing/render/test")
    suspend fun renderTest(@Body body: RenderTestRequest): RenderedPrint

    @POST("taquilla/printing/render/tickets")
    suspend fun renderTickets(@Body body: RenderTicketsRequest): RenderedPrint

    @POST("taquilla/printing/confirm")
    suspend fun confirm(@Body body: ConfirmPrintRequest): ResponseBody
}
