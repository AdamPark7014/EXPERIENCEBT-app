package mx.experiencebt.mobile.core.model

import com.squareup.moshi.JsonClass

/** Tipo de impresora (`GET taquilla/printing/profiles`): qué lenguaje habla y qué papel usa. */
@JsonClass(generateAdapter = false)
data class PrinterProfile(
    val id: String,
    val name: String,
    val language: String,
    val paperMm: Int,
    val columns: Int,
) {
    /** Lo único que el teléfono sabe armar solo cuando el servidor no contesta. */
    val isEscPos: Boolean get() = language == "escpos"

    companion object {
        /** Los dos genéricos, para configurar una impresora aunque no haya internet. */
        val BASICOS = listOf(
            PrinterProfile("escpos-80", "Térmica de 80 mm (la más común)", "escpos", 80, 42),
            PrinterProfile("escpos-58", "Térmica de 58 mm", "escpos", 58, 32),
        )
    }
}

/** Impresora de red que otro equipo de la organización ya dio de alta. */
@JsonClass(generateAdapter = false)
data class SavedPrinter(
    val id: String,
    val name: String,
    val host: String,
    val port: Int = 9100,
    val profileId: String,
)

@JsonClass(generateAdapter = false)
data class SavePrinterRequest(
    val organizationId: String?,
    val name: String,
    val host: String,
    val port: Int,
    val profileId: String,
)

@JsonClass(generateAdapter = false)
data class RenderTestRequest(val organizationId: String?, val printerId: String?, val profileId: String)

@JsonClass(generateAdapter = false)
data class RenderTicketsRequest(
    val orderId: String,
    val printerId: String?,
    val profileId: String,
    val withReceipt: Boolean,
)

@JsonClass(generateAdapter = false)
data class ConfirmPrintRequest(val orderId: String, val printerId: String?)

/** Lo que hay que mandarle a la impresora, en base64. */
@JsonClass(generateAdapter = false)
data class RenderedPrint(val data: String)
