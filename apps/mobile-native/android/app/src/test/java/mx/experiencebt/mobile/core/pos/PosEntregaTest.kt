package mx.experiencebt.mobile.core.pos

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismo criterio que `staticCodeAllowed` en `apps/api/src/modules/access/access.service.ts`. */
class PosEntregaTest {

    @Test
    fun soloLoCompradoEnLineaYSinRecogerSeEntrega() {
        assertTrue(faltaEntregar("WEB", null))
        assertTrue(faltaEntregar("PHONE", ""))
        assertFalse(faltaEntregar("WEB", "2026-12-28T15:41:00.000Z"))
        assertFalse(faltaEntregar("TAQUILLA", null))
        assertFalse(faltaEntregar("ADMIN", null))
        assertFalse(faltaEntregar(null, null))
    }
}
