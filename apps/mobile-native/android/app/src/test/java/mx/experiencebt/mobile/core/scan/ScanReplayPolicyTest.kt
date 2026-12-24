package mx.experiencebt.mobile.core.scan

import com.squareup.moshi.Types
import mx.experiencebt.mobile.core.model.ScanRequest
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.offline.QueuedOp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant

class ScanReplayPolicyTest {

    private val readAt = "2027-04-10T19:40:00.123Z"
    private val readAtMs = Instant.parse(readAt).toEpochMilli()
    private val qr = "{\"t\":\"t1\",\"e\":\"e1\",\"s\":\"firma\"}"

    @Test
    fun guardaYReenviaLaHoraDeLectura() {
        val op = queuedScan("e1", ScanRequest(qrPayload = qr, direction = DIRECTION_EXIT), "clave-1", readAtMs)

        assertEquals("clave-1", op.id)
        assertEquals("clave-1", op.idempotencyKey)
        assertEquals(readAtMs, op.createdAt)
        val request = replayRequest(op)!!
        assertEquals(readAt, request.offlineScannedAt)
        assertEquals(qr, request.qrPayload)
        assertEquals(DIRECTION_EXIT, request.direction)
    }

    @Test
    fun elEnvioEnVivoNoLlevaElCampo() {
        assertFalse(encodeScanRequest(ScanRequest(qrPayload = qr)).contains("offlineScannedAt"))
    }

    /** El archivo tal como lo dejo la version anterior de la app. */
    @Test
    fun leeLaColaDeLaVersionAnterior() {
        val file = """[{"id":"k","kind":"scan","eventId":"e1","payloadJson":"{\"ticketCode\":\"BLT-1\",\"direction\":\"ENTRY\"}",""" +
            """"idempotencyKey":"k","createdAt":$readAtMs,"attempts":2,"lastError":"Sin red"}]"""
        val type = Types.newParameterizedType(List::class.java, QueuedOp::class.java)
        val ops = ApiClient.moshi.adapter<List<QueuedOp>>(type).fromJson(file)!!

        val request = replayRequest(ops.single())!!
        assertEquals("BLT-1", request.ticketCode)
        assertEquals(readAt, request.offlineScannedAt)
    }

    @Test
    fun unaFilaIlegibleNoRompeLaCola() {
        assertNull(replayRequest(QueuedOp(kind = QUEUE_KIND_SCAN, eventId = "e1", payloadJson = "no es json")))
    }

    @Test
    fun sesionVencidaYDemasiadosEnviosNoDescartan() {
        assertEquals(ReplayAction.WAIT_SESSION, replayActionFor(401))
        assertEquals(ReplayAction.WAIT_RATE_LIMIT, replayActionFor(429))
        assertEquals(ReplayAction.RETRY, replayActionFor(503))
        listOf(400, 403, 404, 409, 422).forEach { assertEquals(ReplayAction.DISCARD, replayActionFor(it)) }
    }
}
