package mx.experiencebt.mobile.core.print

import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket
import java.util.Timer
import kotlin.concurrent.schedule

/** Dirección guardada de una impresora de red: `tcp://192.168.1.50:9100`. Las Bluetooth guardan su MAC. */
data class NetworkAddress(val host: String, val port: Int = DEFAULT_PORT) {

    override fun toString(): String = "$SCHEME$host:$port"

    companion object {
        const val DEFAULT_PORT = 9100
        private const val SCHEME = "tcp://"

        fun parse(address: String): NetworkAddress? {
            if (!address.startsWith(SCHEME)) return null
            val host = address.removePrefix(SCHEME).substringBeforeLast(':')
            val port = address.substringAfterLast(':').toIntOrNull() ?: return null
            return NetworkAddress(host, port)
        }

        /** Solo direcciones de la red local: el servidor rechaza cualquier otra. */
        fun isLocalIp(value: String): Boolean {
            val parts = value.split('.').map { it.toIntOrNull() ?: return false }
            if (parts.size != 4 || parts.any { it !in 0..255 }) return false
            val (a, b) = parts
            return a == 10 || (a == 172 && b in 16..31) || (a == 192 && b == 168) || (a == 169 && b == 254)
        }
    }
}

/**
 * Entrega bytes a una impresora por el puerto 9100, el que usan casi todas las térmicas de red.
 *
 * Una conexión por trabajo, que se cierra al terminar: muchas atienden a un solo equipo a la vez, y dejarla
 * abierta le quitaría la impresora a la otra ventanilla.
 *
 * Sin nada de Android para poder probarlo contra una impresora simulada.
 */
class RawPrinterSocket(private val newSocket: () -> Socket) {

    /** Confirma que contesta y, si habla ESC/POS, que tiene papel y la tapa cerrada. */
    fun check(address: NetworkAddress, escPos: Boolean) {
        open(address).use { if (escPos) assertReady(it) }
    }

    fun print(address: NetworkAddress, bytes: ByteArray, escPos: Boolean) {
        open(address).use { socket ->
            val reportsStatus = escPos && assertReady(socket)
            // Una impresora atorada deja de recibir y `write` no tiene límite de tiempo: al cerrar el socket, falla.
            val watchdog = Timer(true).apply { schedule(WRITE_MS) { runCatching { socket.close() } } }
            try {
                socket.getOutputStream().apply {
                    write(bytes)
                    // GS r 1: se contesta en su turno, cuando ya salió todo lo anterior.
                    if (reportsStatus) write(byteArrayOf(0x1D, 0x72, 1))
                    flush()
                }
                if (reportsStatus) {
                    val paper = readStatus(socket, DONE_MS)
                    if (paper != null && paper and 0x0C != 0) throw PrinterException(PrinterError.PaperOutMidJob)
                }
                // Cerrar de golpe con datos en camino puede cortar el final del boleto.
                socket.shutdownOutput()
                socket.soTimeout = DRAIN_MS
                runCatching { while (socket.getInputStream().read() >= 0) Unit }
            } catch (e: IOException) {
                throw PrinterException(PrinterError.WriteFailed("Se cortó la conexión con la impresora. Revisa qué boletos salieron antes de repetir."))
            } finally {
                watchdog.cancel()
            }
        }
    }

    private fun open(address: NetworkAddress): Socket {
        val socket = newSocket()
        try {
            socket.connect(InetSocketAddress(address.host, address.port), CONNECT_MS)
            socket.tcpNoDelay = true
            return socket
        } catch (e: IOException) {
            runCatching { socket.close() }
            throw PrinterException(PrinterError.Unreachable)
        }
    }

    /** Devuelve si la impresora informa su estado; muchas baratas no contestan y se imprime igual. */
    private fun assertReady(socket: Socket): Boolean {
        val offline = query(socket, 2) ?: return false
        if (offline and 0x04 != 0) throw PrinterException(PrinterError.CoverOpen)
        val paper = query(socket, 4)
        if (offline and 0x20 != 0 || (paper != null && paper and 0x60 != 0)) throw PrinterException(PrinterError.PaperOut)
        return true
    }

    /** DLE EOT n: estado en tiempo real. Los bits fijos descartan una respuesta que no lo sea. */
    private fun query(socket: Socket, n: Int): Int? {
        try {
            socket.getOutputStream().apply { write(byteArrayOf(0x10, 0x04, n.toByte())); flush() }
        } catch (e: IOException) {
            throw PrinterException(PrinterError.Unreachable)
        }
        return readStatus(socket, STATUS_MS)?.takeIf { it and 0x93 == 0x12 }
    }

    private fun readStatus(socket: Socket, timeoutMs: Int): Int? = try {
        socket.soTimeout = timeoutMs
        socket.getInputStream().read().takeIf { it >= 0 }
    } catch (e: IOException) {
        null
    }

    private companion object {
        const val CONNECT_MS = 4_000
        const val STATUS_MS = 700
        const val DONE_MS = 4_000
        const val WRITE_MS = 30_000L
        const val DRAIN_MS = 500
    }
}
