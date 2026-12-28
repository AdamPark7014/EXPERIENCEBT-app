package mx.experiencebt.mobile.core.print

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import kotlin.concurrent.thread

/** Impresora simulada en un puerto local: contesta su estado como una Epson, o se queda callada. */
private class FakePrinter(private val offline: Int?, private val paper: Int = 0x12, private val done: Int = 0x00) : AutoCloseable {
    private val server = ServerSocket(0, 1, InetAddress.getLoopbackAddress())
    val address = NetworkAddress(server.inetAddress.hostAddress!!, server.localPort)
    val printed = ByteArrayOutputStream()

    private val worker = thread {
        runCatching {
            server.accept().use { socket ->
                val input = socket.getInputStream()
                val output = socket.getOutputStream()
                while (true) {
                    val byte = input.read()
                    if (byte < 0) break
                    when (byte) {
                        0x10 -> { input.read(); val n = input.read(); if (offline != null) output.write(if (n == 2) offline else paper) }
                        0x1D -> { input.read(); input.read(); output.write(done) }
                        else -> printed.write(byte)
                    }
                }
            }
        }
    }

    fun received(): ByteArray { worker.join(5_000); return printed.toByteArray() }
    override fun close() = server.close()
}

class RawPrinterSocketTest {

    private val client = RawPrinterSocket { Socket() }
    private val ticket = "BOLETO ".repeat(20_000).toByteArray()

    private fun errorOf(action: () -> Unit): PrinterError? =
        runCatching(action).exceptionOrNull()?.let { (it as PrinterException).error }

    @Test fun `entrega el boleto completo a una impresora que informa su estado`() = FakePrinter(offline = 0x12).use {
        client.print(it.address, ticket, escPos = true)
        assertArrayEquals(ticket, it.received())
    }

    @Test fun `imprime aunque la impresora no conteste su estado`() = FakePrinter(offline = null).use {
        client.print(it.address, ticket, escPos = true)
        assertArrayEquals(ticket, it.received())
    }

    @Test fun `a las que no hablan ESC POS no les pregunta nada`() = FakePrinter(offline = 0x16).use {
        client.print(it.address, ticket, escPos = false)
        assertArrayEquals(ticket, it.received())
    }

    @Test fun `con la tapa abierta o sin papel no manda el boleto`() {
        FakePrinter(offline = 0x16).use {
            assertEquals(PrinterError.CoverOpen, errorOf { client.print(it.address, ticket, escPos = true) })
            assertEquals(0, it.received().size)
        }
        FakePrinter(offline = 0x12, paper = 0x72).use {
            assertEquals(PrinterError.PaperOut, errorOf { client.print(it.address, ticket, escPos = true) })
            assertEquals(0, it.received().size)
        }
    }

    @Test fun `avisa si el papel se acaba a medio trabajo`() = FakePrinter(offline = 0x12, done = 0x0C).use {
        assertEquals(PrinterError.PaperOutMidJob, errorOf { client.print(it.address, ticket, escPos = true) })
    }

    @Test fun `apagada se dice, no se queda esperando`() {
        val address = FakePrinter(offline = null).use { it.address }
        assertEquals(PrinterError.Unreachable, errorOf { client.check(address, escPos = true) })
    }

    @Test fun `direcciones guardadas y permitidas`() {
        assertEquals(NetworkAddress("192.168.1.50", 9100), NetworkAddress.parse(NetworkAddress("192.168.1.50").toString()))
        assertNull(NetworkAddress.parse("00:11:22:33:44:55"))
        assertTrue(NetworkAddress.isLocalIp("172.20.0.9"))
        for (ip in listOf("8.8.8.8", "192.168.1", "192.168.1.300", "", "impresora")) assertFalse(ip, NetworkAddress.isLocalIp(ip))
    }
}
