import XCTest

/// La regla de la puerta. No abre la app: prueba el tipo directamente.
final class LecturaContinuaTests: XCTestCase {

    private let inicio = Date(timeIntervalSince1970: 1_800_000_000)

    private func lectura(_ codigo: String, _ segundos: TimeInterval = 0, sentido: String = "ENTRY") -> Lectura {
        Lectura(codigo: codigo, zona: "zo-1", estacion: "Norte", sentido: sentido, leidoEn: inicio.addingTimeInterval(segundos))
    }

    private func qr(_ boleto: String, _ firma: String) -> String { "{\"t\":\"\(boleto)\",\"s\":\"\(firma)\"}" }

    func testUnCodigoDistintoSeAceptaDeInmediato() {
        var regla = LecturaContinua()
        XCTAssertEqual(regla.leer(lectura("A")), .enviar(lectura("A")))
        regla.terminar(.hecha, ahora: inicio.addingTimeInterval(0.1))
        XCTAssertEqual(regla.leer(lectura("B", 0.15)), .enviar(lectura("B", 0.15)))
    }

    func testElMismoSeFiltraDosSegundosYCuentaUnaVez() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura("A"))
        regla.terminar(.hecha, ahora: inicio)
        XCTAssertEqual(regla.leer(lectura("A", 0.5)), .repetida)
        XCTAssertEqual(regla.leer(lectura("A", 1)), .ignorar)
        XCTAssertEqual(regla.leer(lectura("A", 3.1)), .enviar(lectura("A", 3.1)))
    }

    func testElMismoNoSeReenviaMientrasSigaFrenteALaCamara() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura("A"))
        regla.terminar(.hecha, ahora: inicio)
        for decimas in 1...100 {
            let decision = regla.leer(lectura("A", Double(decimas) / 10))
            XCTAssertNotEqual(decision, .enviar(lectura("A", Double(decimas) / 10)))
        }
    }

    func testLoLeidoMientrasUnoViajaEsperaEnOrden() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura("A"))
        XCTAssertEqual(regla.leer(lectura("A", 0.05)), .ignorar)
        XCTAssertEqual(regla.leer(lectura("B", 0.1)), .espera)
        XCTAssertEqual(regla.leer(lectura("C", 0.2)), .espera)
        XCTAssertNil(regla.siguiente(), "con uno en camino no sale otro")
        regla.terminar(.hecha, ahora: inicio.addingTimeInterval(0.3))
        // Ya no viaja nadie, pero B llegó antes: D se forma.
        XCTAssertEqual(regla.leer(lectura("D", 0.35)), .espera)
        XCTAssertEqual(regla.siguiente()?.codigo, "B")
        regla.terminar(.rechazada, ahora: inicio.addingTimeInterval(0.5))
        XCTAssertEqual(regla.siguiente()?.codigo, "C")
        regla.terminar(.hecha, ahora: inicio.addingTimeInterval(0.7))
        XCTAssertEqual(regla.siguiente()?.codigo, "D")
    }

    func testConLaFilaLlenaNoSePierdeElCodigo() {
        var regla = LecturaContinua()
        for codigo in ["A", "B", "C", "D"] { _ = regla.leer(lectura(codigo)) }
        XCTAssertEqual(regla.leer(lectura("E", 0.1)), .ignorar)
        regla.terminar(.hecha, ahora: inicio.addingTimeInterval(0.2))
        _ = regla.siguiente()
        XCTAssertEqual(regla.leer(lectura("E", 0.3)), .espera, "la cámara lo vuelve a leer y entra")
    }

    func testElQrQueCambiaCadaQuinceSegundosEsElMismoBoleto() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura(qr("T1", "uno")))
        regla.terminar(.hecha, ahora: inicio)
        XCTAssertEqual(regla.leer(lectura(qr("T1", "dos"), 0.5)), .repetida)
        XCTAssertEqual(regla.leer(lectura(qr("T2", "uno"), 0.6)), .enviar(lectura(qr("T2", "uno"), 0.6)))
    }

    func testUnQrVencidoYaRenovadoSeReintenta() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura(qr("T1", "vencido")))
        regla.terminar(.rechazada, ahora: inicio)
        XCTAssertEqual(regla.leer(lectura(qr("T1", "vencido"), 0.4)), .repetida)
        XCTAssertEqual(regla.leer(lectura(qr("T1", "nuevo"), 0.5)), .enviar(lectura(qr("T1", "nuevo"), 0.5)))
    }

    func testUnFalloSeReintentaSinQuitarElBoleto() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura("A"))
        regla.terminar(.fallo, ahora: inicio)
        XCTAssertEqual(regla.leer(lectura("A", 1)), .ignorar)
        XCTAssertEqual(regla.leer(lectura("A", 2.1)), .enviar(lectura("A", 2.1)))
    }

    func testTeclearNoPasaPorElFiltroPeroNoDuplicaElQueViaja() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura("A"))
        XCTAssertEqual(regla.teclear(lectura("A", 0.1)), .ignorar)
        regla.terminar(.rechazada, ahora: inicio.addingTimeInterval(0.2))
        XCTAssertEqual(regla.teclear(lectura("A", 0.3)), .enviar(lectura("A", 0.3)))
    }

    func testCambiarDeSentidoPermiteElMismoBoleto() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura("A"))
        regla.terminar(.hecha, ahora: inicio)
        regla.olvidarVistas()
        let salida = lectura("A", 0.5, sentido: "EXIT")
        XCTAssertEqual(regla.leer(salida), .enviar(salida))
    }

    func testCadaLecturaConservaSuPuerta() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura("A"))
        _ = regla.leer(lectura("B", 0.1))
        regla.olvidarVistas()
        regla.terminar(.hecha, ahora: inicio.addingTimeInterval(0.2))
        XCTAssertEqual(regla.siguiente()?.sentido, "ENTRY")
    }

    func testSinPermisoNoSaleNadaMas() {
        var regla = LecturaContinua()
        _ = regla.leer(lectura("A"))
        _ = regla.leer(lectura("B"))
        regla.vaciar()
        XCTAssertNil(regla.siguiente())
        XCTAssertTrue(regla.formadas.isEmpty)
    }
}
