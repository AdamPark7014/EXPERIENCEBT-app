package mx.experiencebt.mobile.core.print

import kotlinx.coroutines.flow.StateFlow
import mx.experiencebt.mobile.core.model.PrinterProfile

/** Una impresora vista por el sistema. `paired` distingue emparejada de encontrada. */
data class PrinterDevice(
    val address: String,
    val name: String,
    val paired: Boolean,
    /** Solo en las de red: qué tipo de impresora es. */
    val profile: PrinterProfile? = null,
    /** Identificador en el servidor, si se comparte con los demás equipos. */
    val serverId: String? = null,
) {
    val isNetwork: Boolean get() = NetworkAddress.parse(address) != null
    val isEscPos: Boolean get() = profile?.isEscPos ?: true
}

/** Estado del enlace con la impresora. La interfaz lo pinta tal cual. */
sealed class PrinterState {
    data object Idle : PrinterState()
    data object Scanning : PrinterState()
    data class Pairing(val device: PrinterDevice) : PrinterState()
    data class Connecting(val device: PrinterDevice) : PrinterState()
    data class Connected(val device: PrinterDevice) : PrinterState()
    data class Failed(val error: PrinterError) : PrinterState()
}

/**
 * Errores tipados: la pantalla decide que ofrecer segun el caso (encender el
 * Bluetooth, dar permiso, emparejar, reintentar), no adivina leyendo un texto.
 */
sealed class PrinterError(val message: String) {
    data object NotSupported : PrinterError("Este dispositivo no tiene Bluetooth.")
    data object BluetoothOff : PrinterError("El Bluetooth está apagado. Enciéndelo para imprimir.")
    data object PermissionDenied : PrinterError("Falta el permiso de Bluetooth para buscar y conectar la impresora.")
    data object NoDevices : PrinterError("No se encontró ninguna impresora cerca.")
    data object NotConnected : PrinterError("No hay impresora conectada.")
    data object DiscoveryUnavailable : PrinterError("Este Android no permite buscar impresoras nuevas desde la app. Empareja la impresora en Ajustes de Bluetooth y vuelve aquí.")
    data object WifiOff : PrinterError("Conéctate al mismo Wi-Fi que la impresora.")
    data object NoNetworkDevices : PrinterError("No se encontró ninguna impresora en este Wi-Fi. Revisa que esté encendida o escribe su dirección.")
    data object Unreachable : PrinterError("La impresora no contesta. Revisa que esté encendida y en este mismo Wi-Fi.")
    data object CoverOpen : PrinterError("La impresora tiene la tapa abierta.")
    data object PaperOut : PrinterError("La impresora no tiene papel.")
    data object PaperOutMidJob : PrinterError("Se acabó el papel. Revisa qué boletos salieron antes de repetir.")
    data class PairingFailed(val detail: String?) : PrinterError(detail ?: "No se pudo emparejar la impresora.")
    data class ConnectionFailed(val detail: String?) : PrinterError(detail ?: "No se pudo conectar con la impresora.")
    data class WriteFailed(val detail: String?) : PrinterError(detail ?: "Se perdió la conexión mientras se imprimía.")
}

/** Envoltura para viajar dentro de un `Result`. */
class PrinterException(val error: PrinterError) : Exception(error.message)

/**
 * Capa de dispositivos, separada de la interfaz a proposito: la pantalla no
 * sabe si detras hay Bluetooth o red, solo pide descubrir, conectar e imprimir.
 * El dia que entre una impresora USB, se implementa esto y nada mas.
 */
interface DeviceManager {
    val state: StateFlow<PrinterState>
    val devices: StateFlow<List<PrinterDevice>>

    /** Impresora conectada ahora mismo, si la hay. */
    fun connected(): PrinterDevice?

    /** Emparejadas primero; luego, si el sistema lo permite, las que se vean cerca. */
    suspend fun discover(): Result<List<PrinterDevice>>

    suspend fun pair(device: PrinterDevice): Result<Unit>

    suspend fun connect(device: PrinterDevice): Result<Unit>

    fun disconnect()

    /** Comandos ya armados en el lenguaje de la impresora. */
    suspend fun print(bytes: ByteArray): Result<Unit>

    suspend fun printReceipt(doc: ReceiptDoc, paper: PaperWidth): Result<Unit>

    suspend fun printTest(paper: PaperWidth, terminalName: String?, issuedAt: String?): Result<Unit>
}
