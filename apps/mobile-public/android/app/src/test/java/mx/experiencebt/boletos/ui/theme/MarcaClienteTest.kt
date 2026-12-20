package mx.experiencebt.boletos.ui.theme

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Vectores compartidos de la marca (ronda 9 §4.2): `marca-vectores.json` sale de `autoThemeTokens` y `ensureContrast`
 * de la web (`generar-marca-vectores.mjs`); el puerto de la app debe dar exactamente lo mismo.
 */
class MarcaClienteTest {
    private val vectores: JSONObject by lazy {
        JSONObject(javaClass.classLoader!!.getResourceAsStream("marca-vectores.json")!!.bufferedReader().readText())
    }

    @Test fun autoThemeTokensIgualQueLaWeb() {
        val arr = vectores.getJSONArray("marcas")
        assertTrue(arr.length() >= 20)
        for (i in 0 until arr.length()) {
            val v = arr.getJSONObject(i)
            val m = Marca(v.getString("primary"), v.getString("secondary"), if (v.isNull("accent")) null else v.getString("accent"))
            val web = TemaCliente.web(m, v.getString("surface") == "oscuro")
            val caso = "${v.getString("nombre")}/${v.getString("surface")}"
            assertEquals("action $caso", v.getString("action").lowercase(), web.action.lowercase())
            assertEquals("onAction $caso", v.getString("onAction").lowercase(), web.onAction.lowercase())
            assertEquals("accentInk $caso", v.getString("accentInk").lowercase(), web.accentInk.lowercase())
            assertEquals("deep $caso", v.getString("deep").lowercase(), web.deep.lowercase())
        }
    }

    @Test fun ensureContrastIgualQueLaWeb() {
        val arr = vectores.getJSONArray("ensureContrast")
        for (i in 0 until arr.length()) {
            val v = arr.getJSONObject(i)
            assertEquals(v.toString(), v.getString("out").lowercase(), Contraste.asegurar(v.getString("color"), v.getString("bg"), v.getDouble("min")).lowercase())
        }
    }

    /** Capataz de contraste: con cualquier marca de prueba, ningún texto de la app queda bajo 4.5:1. */
    @Test fun tokensDeLaAppSiempreLegibles() {
        val arr = vectores.getJSONArray("marcas")
        for (i in 0 until arr.length()) {
            val v = arr.getJSONObject(i)
            val m = Marca(v.getString("primary"), v.getString("secondary"), if (v.isNull("accent")) null else v.getString("accent"))
            val t = TemaCliente.tokens(m) ?: continue
            val caso = v.getString("nombre")
            assertTrue("botón claro $caso", Contraste.razon(t.acento, t.sobreAcento) >= 4.5)
            assertTrue("botón oscuro $caso", Contraste.razon(t.acentoOscuro, t.sobreAcentoOscuro) >= 4.5)
            assertTrue("acento oscuro visible $caso", Contraste.razon(t.acentoOscuro, TemaCliente.SUPERFICIE_OSCURA) >= 4.5)
            assertTrue("texto acento claro $caso", Contraste.razon(t.acentoTexto, TemaCliente.SUPERFICIE_CLARA) >= 4.5)
            assertTrue("texto acento oscuro $caso", Contraste.razon(t.acentoTextoOscuro, TemaCliente.SUPERFICIE_OSCURA) >= 4.5)
            assertTrue("profundo $caso", Contraste.razon(t.profundo, "#ffffff") >= 9.0)
        }
    }

    @Test fun marcaSoloGrisNoPintaElCasco() {
        // La web cae al coral para su botón; la app se queda con su acento neutro.
        assertNull(TemaCliente.tokens(Marca("#555555", "#AAAAAA", null)))
        assertNull(TemaCliente.tokens(Marca("#000000", "#808080", null)))
        assertNotNull(TemaCliente.tokens(Marca("#000000", "#808080", "#D0021B")))
    }

    @Test fun amarillaLlevaLetraOscura() {
        val t = TemaCliente.tokens(Marca("#FFD400", "#FFD400", null))!!
        assertEquals("#ffd400", t.acento)
        assertEquals("#111111", t.sobreAcento)
        assertTrue(Contraste.razon(t.acentoTexto, "#ffffff") >= 4.5)
    }

    @Test fun focoCaeALaTintaSiNoSeVe() {
        assertEquals("#111111", TemaCliente.foco("#ffd400", "#f2f3f5", "#111111"))
        assertEquals("#e6007e", TemaCliente.foco("#e6007e", "#f2f3f5", "#111111"))
    }

    @Test fun hexInvalidoNoTruena() {
        assertNull(Contraste.hexToRgb("#fff"))
        assertNull(Contraste.hexToRgb("rojo"))
        assertEquals("#111111", Contraste.asegurar("zz", "#ffffff", 4.5))
    }
}
