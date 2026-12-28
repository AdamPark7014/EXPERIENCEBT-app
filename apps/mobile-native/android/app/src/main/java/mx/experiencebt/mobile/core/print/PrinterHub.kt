package mx.experiencebt.mobile.core.print

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn

/**
 * La impresora del equipo, sea Bluetooth o de red: manda a cada una con su canal según su dirección.
 * Solo una está en uso a la vez.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class PrinterHub private constructor(context: Context) : DeviceManager {

    val bluetooth: DeviceManager = BluetoothPrinter.get(context)
    val network: DeviceManager = NetworkPrinter.get(context)

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val active = MutableStateFlow(bluetooth)

    override val state: StateFlow<PrinterState> =
        active.flatMapLatest { it.state }.stateIn(scope, SharingStarted.Eagerly, PrinterState.Idle)
    override val devices: StateFlow<List<PrinterDevice>> =
        active.flatMapLatest { it.devices }.stateIn(scope, SharingStarted.Eagerly, emptyList())

    override fun connected(): PrinterDevice? = active.value.connected()

    override suspend fun discover(): Result<List<PrinterDevice>> = active.value.discover()

    override suspend fun pair(device: PrinterDevice): Result<Unit> = channelOf(device).pair(device)

    override suspend fun connect(device: PrinterDevice): Result<Unit> {
        val channel = channelOf(device)
        if (active.value !== channel) active.value.disconnect()
        active.value = channel
        return channel.connect(device)
    }

    override fun disconnect() = active.value.disconnect()

    override suspend fun print(bytes: ByteArray): Result<Unit> = active.value.print(bytes)

    override suspend fun printReceipt(doc: ReceiptDoc, paper: PaperWidth): Result<Unit> =
        active.value.printReceipt(doc, paper)

    override suspend fun printTest(paper: PaperWidth, terminalName: String?, issuedAt: String?): Result<Unit> =
        active.value.printTest(paper, terminalName, issuedAt)

    private fun channelOf(device: PrinterDevice) = if (device.isNetwork) network else bluetooth

    companion object {
        @Volatile private var instance: PrinterHub? = null

        fun get(context: Context): PrinterHub =
            instance ?: synchronized(this) {
                instance ?: PrinterHub(context.applicationContext).also { instance = it }
            }
    }
}
