package mx.experiencebt.mobile.ui.platform

import org.junit.Assert.assertEquals
import org.junit.Test

class ListaAuditoriaTest {

    private var n = 0
    private fun fila(action: String, quien: String?, dia: Int = 10) =
        AuditEntry("a${n++}", action, null, null, quien, "2026-01-${dia}T18:00:00.000Z")

    @Test
    fun juntaLoRepetidoYEscondeLoInterno() {
        val dias = auditoriaPorDia(
            listOf(
                fila("pos.checkout", "Karla"), fila("inventory.hold.created", null), fila("pos.checkout", "Karla"),
                fila("pos.checkout", "Iván"), fila("pos.checkout", "Iván", dia = 9),
            ),
            FiltroAuditoria.Todo,
        )
        assertEquals(listOf(listOf(2, 1), listOf(1)), dias.map { d -> d.movimientos.map { it.veces } })
        assertEquals("Venta en taquilla", dias.first().movimientos.first().accion.texto)
    }

    @Test
    fun filtraPorTemaYPorRevisar() {
        val filas = listOf(fila("REFUND_COMPLETED", null), fila("EVENT_PUBLISHED", "Luis"), fila("algo.nuevo", "Luis"))
        assertEquals(1, auditoriaPorDia(filas, FiltroAuditoria.Revisar).single().movimientos.size)
        assertEquals("Reembolso hecho", auditoriaPorDia(filas, FiltroAuditoria.Dinero).single().movimientos.single().accion.texto)
        assertEquals("Otro cambio", accionDe("algo.nuevo").texto)
    }
}
