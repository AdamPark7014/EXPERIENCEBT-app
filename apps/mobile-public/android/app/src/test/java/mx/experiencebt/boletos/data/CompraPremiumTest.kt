package mx.experiencebt.boletos.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.time.Instant

/** Ronda 9 ola 2: apartado con reloj (§2.3), códigos (§2.4) y mapa de zonas (§2.1). */
class CompraPremiumTest {

    // --- §2.3 Apartado ------------------------------------------------------------------------

    @Test fun relojDelApartado() {
        assertEquals("14:32", RelojApartado.reloj(14 * 60 + 32))
        assertEquals("0:05", RelojApartado.reloj(5))
        assertEquals("0:00", RelojApartado.reloj(-3))
        assertEquals("1:02:05", RelojApartado.reloj(3725))
    }

    @Test fun restantesRedondeaHaciaArriba() {
        val ahora = Instant.parse("2027-01-15T16:00:00Z")
        assertEquals(873L, RelojApartado.restantes(ahora.plusMillis(872_400), ahora))
        assertEquals(0L, RelojApartado.restantes(ahora.minusSeconds(1), ahora))
        assertEquals(0L, RelojApartado.restantes(ahora, ahora))
    }

    @Test fun fasesYTextos() {
        assertEquals(FaseApartado.VIGENTE, RelojApartado.fase(121))
        assertEquals(FaseApartado.ULTIMOS, RelojApartado.fase(120))
        assertEquals(FaseApartado.ULTIMOS, RelojApartado.fase(1))
        assertEquals(FaseApartado.VENCIDO, RelojApartado.fase(0))
        assertEquals("Tus boletos están apartados", RelojApartado.titulo(800))
        assertEquals("Te quedan 2 minutos", RelojApartado.titulo(90))
        assertEquals("Tus boletos están apartados. Quedan 14 minutos y 32 segundos.", RelojApartado.descripcion(872))
        assertEquals("Tus boletos están apartados. Quedan 1 minuto.", RelojApartado.descripcion(60))
    }

    @Test fun vencimientoEsElMasProximo() {
        val ahora = Instant.parse("2027-01-15T16:00:00Z")
        val a = ahora.plusSeconds(900)
        val b = ahora.plusSeconds(880)
        assertEquals(b, RelojApartado.vencimiento(listOf(a, null, b), ahora))
        assertEquals(ahora.plusSeconds(900), RelojApartado.vencimiento(listOf(null), ahora))
    }

    @Test fun leeLaRespuestaDelApartado() {
        val r = Api.leerApartado(JSONObject("""{"holds":[{"id":"h1"},{"id":"h2"}],"expiresAt":"2027-01-15T16:15:00.000Z"}"""), 2)
        assertEquals(listOf("h1", "h2"), r.ids)
        assertEquals(Instant.parse("2027-01-15T16:15:00Z"), r.expira)
        try {
            Api.leerApartado(JSONObject("""{"holds":[{"id":"h1"}]}"""), 3)
            fail("Debió fallar con menos apartados que boletos")
        } catch (e: ApiError) {
            assertEquals(409, e.status)
        }
        val a = Apartado(linkedMapOf("vip" to listOf("h1", "h2"), "gen" to listOf("h3")), "s", Instant.EPOCH)
        assertEquals(3, a.cantidad)
        assertEquals(mapOf("vip" to 2, "gen" to 1), a.carrito)
    }

    @Test fun mejoresLugares() {
        val r = Api.leerApartado(
            JSONObject(
                """{"holds":[{"id":"h1"},{"id":"h2"}],"expiresAt":"2027-01-15T16:15:00.000Z","mode":"RESERVED",
                   "seats":[{"seatId":"s1","section":"B","row":"4","seatNumber":"12","label":"B · 4 · 12"},
                            {"seatId":"s2","section":"B","row":"4","seatNumber":"11","label":"B · 4 · 11"}]}""",
            ),
            2,
        )
        assertEquals("Sección B · Fila 4 · Asientos 11–12", Lugares.resumen(r.lugares))
        assertEquals("Sección B · Fila 4 · Asiento 7", Lugares.resumen(listOf(Lugar("B", "4", "7"))))
        assertEquals("Fila A · Asientos 3, 9", Lugares.resumen(listOf(Lugar(null, "A", "9"), Lugar(null, "A", "3"))))
        assertNull(Lugares.resumen(emptyList()))
    }

    // --- §2.4 Códigos -------------------------------------------------------------------------

    @Test fun limpiaYValidaCodigos() {
        assertEquals("PREVENTA24", Codigo.limpio("  PREVENTA 24 \n"))
        assertTrue(Codigo.valido("preventa-24"))
        assertTrue(Codigo.valido("BAILE_2027"))
        assertFalse(Codigo.valido("ab"))
        assertFalse(Codigo.valido("hola!"))
        assertFalse(Codigo.valido(""))
        assertEquals(Codigo.MAX, Codigo.limpio("x".repeat(100)).length)
    }

    @Test fun leeLaValidacionDePromocion() {
        val ok = ValidacionCodigo.deApi(JSONObject("""{"valid":true,"discount":10,"campaignName":"Amigos"}"""))
        assertTrue(ok.valido)
        assertEquals("Código aplicado: Amigos", ok.mensaje)
        assertEquals(Codigo.PROMO_INVALIDO, ValidacionCodigo.deApi(JSONObject("""{"valid":false,"reason":"Código inválido"}""")).mensaje)
        assertEquals("Este código ya se agotó.", ValidacionCodigo.deApi(JSONObject("""{"valid":false,"reason":"Código agotado"}""")).mensaje)
    }

    @Test fun modoMapaDelEvento() {
        val e = Api.parseEvento(JSONObject("""{"id":"e","slug":"e","title":"E","offers":[],"sale":{},"saleMode":"map","hasSeatMap":true}"""))
        assertTrue(e.extra.modoMapa)
        assertFalse(Api.parseEvento(JSONObject("""{"id":"e","slug":"e","title":"E","offers":[],"sale":{}}""")).extra.modoMapa)
    }

    // --- §2.1 Mapa de zonas -------------------------------------------------------------------

    private val ofertas = listOf(
        Oferta("o-vip", "VIP", "vip", 1200.0, 34, 10, true),
        Oferta("o-gen", "General", "general", 450.0, 0, 10, true),
        Oferta("o-pal", "Palco Oro", "palco-oro", 2000.0, 8, 4, true),
    )

    private val mapa = JSONObject(
        """{"version":3,
           "venue":{"stage":{"x":40,"y":0,"width":120,"depth":20}},
           "sections":[
             {"id":"s1","name":"VIP","slug":"vip","color":"#e6007e","seats":[
                {"id":"a","label":"1","row":"A","x":50,"y":40},{"id":"b","label":"2","row":"A","x":150,"y":40},
                {"id":"c","label":"3","row":"B","x":150,"y":80},{"id":"d","label":"4","row":"B","x":50,"y":80}]},
             {"id":"s2","name":"General","slug":"general","color":"#38f","seats":[],
                "shape":{"points":[[0,100],[200,100],[200,200],[0,200]]},"capacity":500},
             {"id":"s3","name":"Palco Oro","slug":"palco~2","color":"#ffaa00","seats":[],
                "shape":{"points":[[210,0],[240,0],[240,60],[210,60]]}},
             {"id":"s4","name":"Sin boleto","slug":"nada","color":"#000","seats":[{"id":"z","label":"1","x":5,"y":5}]},
             {"id":"s5","name":"Vacía","slug":"vacia","color":"#000","seats":[]}
           ]}""",
    )

    @Test fun ligaZonasConOfertas() {
        val m = LectorMapa.leer(mapa, ofertas)
        assertNotNull(m)
        m!!
        assertEquals(listOf("o-vip", "o-gen", "o-pal"), m.zonas.map { it.ofertaId })
        val vip = m.zonas[0]
        assertEquals(TipoZona.SENTADO, vip.tipo)
        assertEquals(0xFFE6007EL, vip.color)
        assertEquals(Punto(100.0, 60.0), vip.centro)
        assertTrue(vip.quedanPocos)
        val gen = m.zonas[1]
        assertEquals(TipoZona.DE_PIE, gen.tipo)
        assertTrue("restantes 0 = agotada", gen.agotada)
        assertEquals(0xFF3388FFL, gen.color)
        // «palco~2» se liga por nombre normalizado («Palco Oro» → palco-oro).
        assertEquals("o-pal", m.zonas[2].ofertaId)
        assertNotNull(m.escenario)
        assertEquals(Punto(100.0, 10.0), m.escenario!!.centro)
        // Lista: disponibles primero y por precio.
        assertEquals(listOf("o-pal", "o-vip", "o-gen"), m.lista.map { it.ofertaId })
    }

    @Test fun mapaSinZonasLigadasCaeALaLista() {
        assertNull(LectorMapa.leer(JSONObject("""{"sections":[{"slug":"x","name":"X","seats":[{"x":1,"y":1}]}]}"""), ofertas))
        assertNull(LectorMapa.leer(JSONObject("{}"), ofertas))
        assertNull(LectorMapa.leer(null, ofertas))
    }

    @Test fun tocarZona() {
        val m = LectorMapa.leer(mapa, ofertas)!!
        assertEquals("o-vip", m.zonaEn(Punto(100.0, 60.0))?.ofertaId)
        assertEquals("o-gen", m.zonaEn(Punto(10.0, 150.0))?.ofertaId)
        assertEquals("o-pal", m.zonaEn(Punto(220.0, 30.0))?.ofertaId)
        assertNull(m.zonaEn(Punto(100.0, 95.0)))
        assertNull(m.zonaEn(Punto(-50.0, -50.0)))
    }

    @Test fun envolventeYPoligono() {
        val h = Geometria.envolvente(listOf(Punto(0.0, 0.0), Punto(2.0, 0.0), Punto(1.0, 1.0), Punto(2.0, 2.0), Punto(0.0, 2.0)))
        assertEquals(4, h.size)
        assertFalse(Punto(1.0, 1.0) in h)
        assertEquals(4.0, Geometria.area(h), 1e-9)
        assertTrue(Geometria.dentro(Punto(1.0, 1.0), h))
        assertFalse(Geometria.dentro(Punto(3.0, 1.0), h))
        assertFalse(Geometria.dentro(Punto(0.0, 0.0), listOf(Punto(0.0, 0.0), Punto(1.0, 1.0))))
    }

    @Test fun encuadreYGestos() {
        val l = Limites(0.0, 0.0, 200.0, 100.0)
        val e = Encuadre.ajustar(l, 400.0, 400.0)
        assertEquals(2.0, e.escala, 1e-9)
        // Centrado vertical: 400 − 100×2 = 200 → 100 arriba.
        assertEquals(Punto(0.0, 100.0), e.aPantalla(Punto(0.0, 0.0)))
        assertEquals(Punto(100.0, 50.0), e.aMapa(200.0, 200.0))
        // Pellizco 2× sobre el centro: el punto bajo los dedos se queda quieto.
        val (z, px, py) = Encuadre.gesto(1.0, 0.0, 0.0, 200.0, 200.0, 2.0, 0.0, 0.0)
        assertEquals(2.0, z, 1e-9)
        val v = e.con(z, px, py)
        assertEquals(Punto(100.0, 50.0), v.aMapa(200.0, 200.0))
        // Zoom con tope y vuelta a 1× sin arrastre.
        assertEquals(Encuadre.ZOOM_MAX, Encuadre.gesto(5.0, 0.0, 0.0, 0.0, 0.0, 3.0, 0.0, 0.0).first, 1e-9)
        assertEquals(Triple(1.0, 0.0, 0.0), Encuadre.gesto(2.0, 40.0, 40.0, 0.0, 0.0, 0.2, 10.0, 10.0))
    }

    @Test fun normalizaLlaves() {
        assertEquals("palco-oro", LectorMapa.normalizar("  Pálco ORO "))
        assertEquals("palco", LectorMapa.llaveSeccion("palco~3"))
        assertEquals(0xFF9AA2ADL, LectorMapa.color("rgb(1,2,3)"))
    }

    @Test fun elPlanoNoSePierdeAlArrastrarYAbreAlTamanoDelDedo() {
        val l = Limites(0.0, 0.0, 100.0, 50.0)
        // En 200×400 cabe a 2×; abre más cerca, hasta que el lugar mide 30.
        assertEquals(3.0, Encuadre.zoomInicial(l, 5.0, 200.0, 400.0, 30.0), 1e-6)
        // Una zona muy alta ya llena el alto a 1×: también abre al tamaño del dedo, no con lugares de un punto.
        assertEquals(6.0, Encuadre.zoomInicial(Limites(0.0, 0.0, 200.0, 400.0), 5.0, 200.0, 400.0, 30.0), 1e-6)
        val lejos = Encuadre.ajustar(l, 200.0, 400.0).con(3.0, 5000.0, -5000.0)
        val (dx, dy) = lejos.sujetar(l, 200.0, 400.0)
        val a = lejos.aPantalla(Punto(0.0, 0.0))
        assertEquals(0.0, a.x + dx, 1e-6)
        assertEquals((400.0 - 300.0) / 2, a.y + dy, 1e-6)
    }
}
