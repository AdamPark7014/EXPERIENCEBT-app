package mx.experiencebt.mobile.core.print

import android.util.Base64
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import mx.experiencebt.mobile.core.api.PrintingApi
import mx.experiencebt.mobile.core.model.ConfirmPrintRequest
import mx.experiencebt.mobile.core.model.PrinterProfile
import mx.experiencebt.mobile.core.model.RenderTestRequest
import mx.experiencebt.mobile.core.model.RenderTicketsRequest
import mx.experiencebt.mobile.core.model.RenderedPrint
import mx.experiencebt.mobile.core.model.SavePrinterRequest
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.httpCode
import mx.experiencebt.mobile.core.net.toUserMessage

/** Qué contestó el servidor cuando se le pidió un trabajo de impresión. */
sealed class PrintJob {
    class Ready(val bytes: ByteArray) : PrintJob()

    /** Dijo que no, con su motivo (compra cancelada, sin permiso): no se imprime por otro lado. */
    data class Rejected(val message: String) : PrintJob()

    /** Sin internet, lento o sin esta función todavía: el teléfono arma el recibo si puede. */
    data object Unavailable : PrintJob()
}

class PrintingRepository {

    private val api: PrintingApi = ApiClient.service()

    suspend fun profiles(): List<PrinterProfile> =
        attempt { api.profiles() }?.takeIf { it.isNotEmpty() } ?: PrinterProfile.BASICOS

    /** Las que ya dio de alta otro equipo. Vacía si el servidor no contesta: se puede buscar o escribir. */
    suspend fun saved(organizationId: String?, profiles: List<PrinterProfile>): List<PrinterDevice> =
        attempt { api.printers(organizationId) }.orEmpty().mapNotNull { printer ->
            val profile = profiles.firstOrNull { it.id == printer.profileId } ?: return@mapNotNull null
            PrinterDevice(NetworkAddress(printer.host, printer.port).toString(), printer.name, true, profile, printer.id)
        }

    /** Comparte la impresora con los demás equipos; sin internet se queda solo en este. */
    suspend fun share(organizationId: String?, device: PrinterDevice): PrinterDevice {
        val address = NetworkAddress.parse(device.address) ?: return device
        val profile = device.profile ?: return device
        val saved = attempt {
            api.savePrinter(SavePrinterRequest(organizationId, device.name, address.host, address.port, profile.id))
        }
        return device.copy(serverId = saved?.id)
    }

    suspend fun test(organizationId: String?, device: PrinterDevice): PrintJob = job(device) { profile ->
        api.renderTest(RenderTestRequest(organizationId, device.serverId, profile.id))
    }

    suspend fun tickets(orderId: String, device: PrinterDevice, withReceipt: Boolean): PrintJob = job(device) { profile ->
        api.renderTickets(RenderTicketsRequest(orderId, device.serverId, profile.id, withReceipt))
    }

    suspend fun confirm(orderId: String, device: PrinterDevice) {
        attempt { api.confirm(ConfirmPrintRequest(orderId, device.serverId)).close() }
    }

    private suspend fun job(device: PrinterDevice, call: suspend (PrinterProfile) -> RenderedPrint): PrintJob {
        val profile = device.profile ?: return PrintJob.Unavailable
        return try {
            PrintJob.Ready(Base64.decode(withTimeout(TIMEOUT_MS) { call(profile) }.data, Base64.DEFAULT))
        } catch (e: TimeoutCancellationException) {
            PrintJob.Unavailable
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e.httpCode() in listOf(400, 401, 403)) PrintJob.Rejected(e.toUserMessage()) else PrintJob.Unavailable
        }
    }

    private suspend fun <T> attempt(call: suspend () -> T): T? = try {
        withTimeout(TIMEOUT_MS) { call() }
    } catch (e: TimeoutCancellationException) {
        null
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        null
    }

    private companion object {
        /** Con fila esperando, más vale el recibo armado aquí que un boleto perfecto en medio minuto. */
        const val TIMEOUT_MS = 8_000L
    }
}
