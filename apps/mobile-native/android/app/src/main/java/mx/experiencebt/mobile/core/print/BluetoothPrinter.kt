package mx.experiencebt.mobile.core.print

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.IOException
import java.util.UUID

/**
 * Impresora termica por Bluetooth clasico (SPP).
 *
 * Es un singleton por proceso: el enlace tiene que sobrevivir a cambios de
 * pantalla y de orientacion, porque abrir el socket tarda segundos y el cajero
 * imprime cada minuto.
 *
 * En Android 12+ hacen falta BLUETOOTH_CONNECT y BLUETOOTH_SCAN en tiempo de
 * ejecucion. Por debajo, buscar dispositivos nuevos exige permiso de ubicacion
 * (que esta app no pide a proposito): ahi solo se ofrecen las emparejadas
 * desde los ajustes del sistema, y la interfaz lo dice con todas sus letras.
 */
class BluetoothPrinter private constructor(private val appContext: Context) : DeviceManager {

    private val _state = MutableStateFlow<PrinterState>(PrinterState.Idle)
    override val state: StateFlow<PrinterState> = _state.asStateFlow()

    private val _devices = MutableStateFlow<List<PrinterDevice>>(emptyList())
    override val devices: StateFlow<List<PrinterDevice>> = _devices.asStateFlow()

    private val io = Mutex()

    @Volatile private var socket: BluetoothSocket? = null
    @Volatile private var current: PrinterDevice? = null

    override fun connected(): PrinterDevice? = current

    // ------------------------------------------------------------- descubrir

    @SuppressLint("MissingPermission")
    override suspend fun discover(): Result<List<PrinterDevice>> = withContext(Dispatchers.IO) {
        val adapter = adapter() ?: return@withContext failure(PrinterError.NotSupported)
        if (!adapter.isEnabled) return@withContext failure(PrinterError.BluetoothOff)
        if (!hasConnectPermission()) return@withContext failure(PrinterError.PermissionDenied)

        _state.value = PrinterState.Scanning
        val bonded = runCatching { adapter.bondedDevices.orEmpty().map { it.toPrinterDevice(true) } }
            .getOrElse { emptyList() }
        _devices.value = bonded

        val nearby = when {
            !canDiscover() -> emptyList()
            !hasScanPermission() -> {
                restoreState()
                return@withContext failure(PrinterError.PermissionDenied)
            }
            else -> scanNearby(adapter)
        }

        val all = (bonded + nearby).distinctBy { it.address }
        _devices.value = all
        restoreState()
        when {
            all.isNotEmpty() -> Result.success(all)
            !canDiscover() -> failure(PrinterError.DiscoveryUnavailable)
            else -> failure(PrinterError.NoDevices)
        }
    }

    @SuppressLint("MissingPermission")
    private suspend fun scanNearby(adapter: BluetoothAdapter): List<PrinterDevice> {
        val found = LinkedHashMap<String, PrinterDevice>()
        val finished = CompletableDeferred<Unit>()
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                when (intent?.action) {
                    BluetoothDevice.ACTION_FOUND -> {
                        val device = IntentCompat.getParcelableExtra(
                            intent, BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java,
                        ) ?: return
                        val printer = device.toPrinterDevice(device.bondState == BluetoothDevice.BOND_BONDED)
                        found[printer.address] = printer
                        _devices.value = (_devices.value + printer).distinctBy { it.address }
                    }
                    BluetoothAdapter.ACTION_DISCOVERY_FINISHED -> finished.complete(Unit)
                }
            }
        }
        val filter = IntentFilter().apply {
            addAction(BluetoothDevice.ACTION_FOUND)
            addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED)
        }
        ContextCompat.registerReceiver(appContext, receiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
        try {
            runCatching { adapter.cancelDiscovery() }
            val started = runCatching { adapter.startDiscovery() }.getOrDefault(false)
            if (started) withTimeoutOrNull(DISCOVERY_MS) { finished.await() }
        } finally {
            runCatching { adapter.cancelDiscovery() }
            runCatching { appContext.unregisterReceiver(receiver) }
        }
        return found.values.toList()
    }

    // ------------------------------------------------------------- emparejar

    @SuppressLint("MissingPermission")
    override suspend fun pair(device: PrinterDevice): Result<Unit> = withContext(Dispatchers.IO) {
        val adapter = adapter() ?: return@withContext failure(PrinterError.NotSupported)
        if (!adapter.isEnabled) return@withContext failure(PrinterError.BluetoothOff)
        if (!hasConnectPermission()) return@withContext failure(PrinterError.PermissionDenied)
        val remote = runCatching { adapter.getRemoteDevice(device.address) }.getOrNull()
            ?: return@withContext failure(PrinterError.PairingFailed("Dirección de impresora inválida."))
        if (remote.bondState == BluetoothDevice.BOND_BONDED) {
            markPaired(device)
            return@withContext Result.success(Unit)
        }

        _state.value = PrinterState.Pairing(device)
        val bonded = CompletableDeferred<Boolean>()
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                if (intent?.action != BluetoothDevice.ACTION_BOND_STATE_CHANGED) return
                val target = IntentCompat.getParcelableExtra(
                    intent, BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java,
                ) ?: return
                if (!target.address.equals(device.address, ignoreCase = true)) return
                when (intent.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, BluetoothDevice.BOND_NONE)) {
                    BluetoothDevice.BOND_BONDED -> bonded.complete(true)
                    BluetoothDevice.BOND_NONE -> bonded.complete(false)
                }
            }
        }
        ContextCompat.registerReceiver(
            appContext, receiver, IntentFilter(BluetoothDevice.ACTION_BOND_STATE_CHANGED),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        val ok = try {
            runCatching { adapter.cancelDiscovery() }
            val started = runCatching { remote.createBond() }.getOrDefault(false)
            if (!started) false else withTimeoutOrNull(PAIRING_MS) { bonded.await() } ?: false
        } finally {
            runCatching { appContext.unregisterReceiver(receiver) }
        }
        if (!ok) {
            _state.value = PrinterState.Failed(PrinterError.PairingFailed(null))
            return@withContext failure(PrinterError.PairingFailed(null))
        }
        markPaired(device)
        restoreState()
        Result.success(Unit)
    }

    // ------------------------------------------------------------- conectar

    @SuppressLint("MissingPermission")
    override suspend fun connect(device: PrinterDevice): Result<Unit> = withContext(Dispatchers.IO) {
        val adapter = adapter() ?: return@withContext failure(PrinterError.NotSupported)
        if (!adapter.isEnabled) return@withContext failure(PrinterError.BluetoothOff)
        if (!hasConnectPermission()) return@withContext failure(PrinterError.PermissionDenied)

        io.withLock<Result<Unit>> {
            closeSocket()
            _state.value = PrinterState.Connecting(device)
            val remote = runCatching { adapter.getRemoteDevice(device.address) }.getOrNull()
            if (remote == null) {
                val error = PrinterError.ConnectionFailed("Dirección de impresora inválida.")
                _state.value = PrinterState.Failed(error)
                return@withLock failure(error)
            }
            runCatching { adapter.cancelDiscovery() }
            val opened = runCatching { remote.createRfcommSocketToServiceRecord(SPP_UUID) }.getOrNull()
            if (opened == null) {
                val error = PrinterError.ConnectionFailed(null)
                _state.value = PrinterState.Failed(error)
                return@withLock failure(error)
            }
            try {
                opened.connect()
            } catch (e: IOException) {
                runCatching { opened.close() }
                val error = PrinterError.ConnectionFailed(e.message)
                _state.value = PrinterState.Failed(error)
                return@withLock failure(error)
            } catch (e: SecurityException) {
                runCatching { opened.close() }
                _state.value = PrinterState.Failed(PrinterError.PermissionDenied)
                return@withLock failure(PrinterError.PermissionDenied)
            }
            socket = opened
            val connected = device.copy(paired = true)
            current = connected
            _devices.value = (_devices.value.filter { !it.address.equals(device.address, true) } + connected)
            _state.value = PrinterState.Connected(connected)
            Result.success(Unit)
        }
    }

    override fun disconnect() {
        closeSocket()
        _state.value = PrinterState.Idle
    }

    // ------------------------------------------------------------- imprimir

    override suspend fun printReceipt(doc: ReceiptDoc, paper: PaperWidth): Result<Unit> =
        print(ReceiptLayout.render(doc, paper))

    override suspend fun printTest(paper: PaperWidth, terminalName: String?, issuedAt: String?): Result<Unit> =
        print(ReceiptLayout.renderTest(paper, terminalName, issuedAt))

    override suspend fun print(bytes: ByteArray): Result<Unit> = withContext(Dispatchers.IO) {
        io.withLock<Result<Unit>> {
            val open = socket
            if (open == null || !open.isConnected) {
                _state.value = PrinterState.Failed(PrinterError.NotConnected)
                return@withLock failure(PrinterError.NotConnected)
            }
            try {
                val stream = open.outputStream
                // En trozos: varias impresoras de 58 mm se atragantan con un
                // bloque grande y truncan el final del ticket.
                var offset = 0
                while (offset < bytes.size) {
                    val end = minOf(offset + CHUNK, bytes.size)
                    stream.write(bytes, offset, end - offset)
                    stream.flush()
                    offset = end
                }
                Result.success(Unit)
            } catch (e: IOException) {
                closeSocket()
                val error = PrinterError.WriteFailed(e.message)
                _state.value = PrinterState.Failed(error)
                failure(error)
            }
        }
    }

    // ------------------------------------------------------------- interno

    private fun adapter(): BluetoothAdapter? =
        (appContext.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

    private fun closeSocket() {
        runCatching { socket?.outputStream?.flush() }
        runCatching { socket?.close() }
        socket = null
        current = null
    }

    private fun restoreState() {
        val open = current
        _state.value = if (open != null && socket?.isConnected == true) PrinterState.Connected(open) else PrinterState.Idle
    }

    private fun markPaired(device: PrinterDevice) {
        _devices.value = _devices.value.map { if (it.address.equals(device.address, true)) it.copy(paired = true) else it }
            .ifEmpty { listOf(device.copy(paired = true)) }
    }

    @SuppressLint("MissingPermission")
    private fun BluetoothDevice.toPrinterDevice(paired: Boolean): PrinterDevice {
        val label = runCatching { name }.getOrNull()?.takeIf { it.isNotBlank() } ?: "Impresora sin nombre"
        return PrinterDevice(address = address, name = label, paired = paired)
    }

    private fun hasConnectPermission(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
            ContextCompat.checkSelfPermission(appContext, Manifest.permission.BLUETOOTH_CONNECT) ==
            PackageManager.PERMISSION_GRANTED

    private fun hasScanPermission(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
            ContextCompat.checkSelfPermission(appContext, Manifest.permission.BLUETOOTH_SCAN) ==
            PackageManager.PERMISSION_GRANTED

    /**
     * Antes de Android 12, `startDiscovery` exige permiso de ubicacion fina. La
     * app no lo pide (no rastrea a nadie), asi que ahi no se busca: se listan
     * las emparejadas del sistema.
     */
    private fun canDiscover(): Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S

    private fun <T> failure(error: PrinterError): Result<T> = Result.failure(PrinterException(error))

    companion object {
        /** SPP: el perfil de puerto serie que hablan todas las termicas ESC/POS. */
        val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")

        private const val DISCOVERY_MS = 16_000L
        private const val PAIRING_MS = 60_000L
        private const val CHUNK = 512

        @Volatile private var instance: BluetoothPrinter? = null

        fun get(context: Context): BluetoothPrinter =
            instance ?: synchronized(this) {
                instance ?: BluetoothPrinter(context.applicationContext).also { instance = it }
            }

        /** Permisos que la pantalla debe pedir antes de buscar o conectar. */
        fun runtimePermissions(): Array<String> =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN)
            } else {
                emptyArray()
            }
    }
}
