package mx.experiencebt.mobile.core.print

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.Socket

/**
 * Impresora térmica por la red local (Wi-Fi o cable).
 *
 * «Conectada» aquí es «contestó la última vez»: cada impresión abre y cierra su propia conexión
 * (ver [RawPrinterSocket]).
 */
class NetworkPrinter private constructor(context: Context) : DeviceManager {

    private val connectivity = context.getSystemService(ConnectivityManager::class.java)
    private val io = Mutex()

    private val _state = MutableStateFlow<PrinterState>(PrinterState.Idle)
    override val state: StateFlow<PrinterState> = _state.asStateFlow()

    private val _devices = MutableStateFlow<List<PrinterDevice>>(emptyList())
    override val devices: StateFlow<List<PrinterDevice>> = _devices.asStateFlow()

    @Volatile private var current: PrinterDevice? = null

    override fun connected(): PrinterDevice? = current

    /** Pregunta a cada dirección de la red si atiende el puerto 9100. Tarda unos tres segundos. */
    override suspend fun discover(): Result<List<PrinterDevice>> = withContext(Dispatchers.IO) {
        val network = localNetwork() ?: return@withContext failure(PrinterError.WifiOff)
        val own = connectivity.getLinkProperties(network)?.linkAddresses
            ?.map { it.address }?.filterIsInstance<Inet4Address>()?.firstOrNull()?.hostAddress
            ?: return@withContext failure(PrinterError.WifiOff)
        val prefix = own.substringBeforeLast('.')
        val slots = Semaphore(SCAN_PARALLEL)
        val found = coroutineScope {
            (1..254).map { "$prefix.$it" }.filter { it != own }.map { host ->
                async { slots.withPermit { host.takeIf { answers(network, it) } } }
            }.awaitAll().filterNotNull()
        }.map { PrinterDevice(NetworkAddress(it).toString(), "Impresora $it", paired = false) }
        _devices.value = found
        if (found.isEmpty()) failure(PrinterError.NoNetworkDevices) else Result.success(found)
    }

    /** En red no hay emparejado. */
    override suspend fun pair(device: PrinterDevice): Result<Unit> = Result.success(Unit)

    override suspend fun connect(device: PrinterDevice): Result<Unit> {
        _state.value = PrinterState.Connecting(device)
        return run(device) { client, address -> client.check(address, device.isEscPos) }
    }

    override fun disconnect() {
        current = null
        _state.value = PrinterState.Idle
    }

    override suspend fun print(bytes: ByteArray): Result<Unit> {
        val device = current ?: return failure(PrinterError.NotConnected)
        return run(device) { client, address -> client.print(address, bytes, device.isEscPos) }
    }

    /** Manda el papel de la impresora, no el que esté elegido para la Bluetooth. */
    override suspend fun printReceipt(doc: ReceiptDoc, paper: PaperWidth): Result<Unit> {
        val profile = current?.profile
        val width = PaperWidth.of(profile?.paperMm ?: paper.millimeters)
        return print(ReceiptLayout.render(doc, width, profile?.columns ?: width.columns))
    }

    override suspend fun printTest(paper: PaperWidth, terminalName: String?, issuedAt: String?): Result<Unit> {
        val profile = current?.profile
        val width = PaperWidth.of(profile?.paperMm ?: paper.millimeters)
        return print(ReceiptLayout.renderTest(width, terminalName, issuedAt, profile?.columns ?: width.columns))
    }

    private suspend fun run(
        device: PrinterDevice,
        action: (RawPrinterSocket, NetworkAddress) -> Unit,
    ): Result<Unit> = withContext(Dispatchers.IO) {
        io.withLock<Result<Unit>> {
            val address = NetworkAddress.parse(device.address)
            val network = localNetwork()
            val error = when {
                address == null -> PrinterError.Unreachable
                network == null -> PrinterError.WifiOff
                // Por la red local aunque ese Wi-Fi no tenga internet y el teléfono esté usando sus datos.
                else -> try {
                    action(RawPrinterSocket { network.socketFactory.createSocket() }, address)
                    null
                } catch (e: PrinterException) {
                    e.error
                }
            }
            if (error == null) {
                current = device.copy(paired = true)
                _state.value = PrinterState.Connected(device.copy(paired = true))
                Result.success(Unit)
            } else {
                current = null
                _state.value = PrinterState.Failed(error)
                failure(error)
            }
        }
    }

    @Suppress("DEPRECATION") // `allNetworks`: la única forma de preguntar por el Wi-Fi cuando no es la red activa.
    private fun localNetwork(): Network? {
        val networks = connectivity.allNetworks.associateWith { connectivity.getNetworkCapabilities(it) }
        return listOf(NetworkCapabilities.TRANSPORT_ETHERNET, NetworkCapabilities.TRANSPORT_WIFI).firstNotNullOfOrNull { kind ->
            networks.entries.firstOrNull { (_, caps) ->
                caps?.hasTransport(kind) == true && !caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
            }?.key
        }
    }

    private fun answers(network: Network, host: String): Boolean = runCatching {
        val socket: Socket = network.socketFactory.createSocket()
        socket.use { it.connect(InetSocketAddress(host, NetworkAddress.DEFAULT_PORT), SCAN_MS) }
    }.isSuccess

    private fun <T> failure(error: PrinterError): Result<T> = Result.failure(PrinterException(error))

    companion object {
        private const val SCAN_PARALLEL = 64
        private const val SCAN_MS = 700

        @Volatile private var instance: NetworkPrinter? = null

        fun get(context: Context): NetworkPrinter =
            instance ?: synchronized(this) {
                instance ?: NetworkPrinter(context.applicationContext).also { instance = it }
            }
    }
}
