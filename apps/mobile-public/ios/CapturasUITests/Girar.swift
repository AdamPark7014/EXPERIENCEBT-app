import XCTest

/// Solo para las capturas de iPad: el simulador no se puede girar por comando, así que esta prueba lo pone acostado,
/// avisa con un archivo y lo sostiene así hasta que `capturas-ci.sh` termina.
final class Girar: XCTestCase {
    func testAcostar() {
        let carpeta = URL(fileURLWithPath: ProcessInfo.processInfo.environment["CAPTURAS_DIR"] ?? NSTemporaryDirectory())
        XCUIDevice.shared.orientation = .landscapeLeft
        Thread.sleep(forTimeInterval: 3)
        FileManager.default.createFile(atPath: carpeta.appendingPathComponent(".girado").path, contents: nil)
        let listo = carpeta.appendingPathComponent(".listo").path
        let limite = Date().addingTimeInterval(40 * 60)
        while Date() < limite, !FileManager.default.fileExists(atPath: listo) { Thread.sleep(forTimeInterval: 2) }
    }
}
