import Foundation

/// Encuadre de una imagen del evento (`packages/shared/src/encuadre.ts`): qué parte no se puede cortar y si es foto o
/// cartel. Viaja en el fragmento de la URL (`…/photo-1.webp#foco=62,30&tipo=cartel&color=b3131b`), que nunca se manda
/// al servidor; sin fragmento, la imagen se comporta como siempre (al centro).
struct EncuadreImagen: Equatable {
    enum Tipo { case foto, cartel }

    /// La referencia sin el fragmento: lo que se descarga o se busca en el catálogo.
    var src: String
    /// Punto que siempre queda a la vista, de 0 a 1.
    var x: Double = 0.5
    var y: Double = 0.5
    /// `cartel`: ya trae letras; se enseña completo y sin texto encima.
    var tipo: Tipo = .foto
    /// Color del borde del cartel (`rrggbb`), para rellenar a los lados.
    var color: String?
    /// La imagen trae un encuadre válido.
    var conocido = false

    static func leer(_ ref: String) -> EncuadreImagen {
        guard let i = ref.firstIndex(of: "#") else { return EncuadreImagen(src: ref) }
        var e = EncuadreImagen(src: String(ref[..<i]))
        var q: [String: String] = [:]
        for par in ref[ref.index(after: i)...].split(separator: "&") {
            let kv = par.split(separator: "=", maxSplits: 1).map(String.init)
            if kv.count == 2 { q[kv[0]] = kv[1] }
        }
        let foco = (q["foco"] ?? "").split(separator: ",").map(String.init)
        guard foco.count == 2, let x = Double(foco[0]), let y = Double(foco[1]), x.isFinite, y.isFinite else { return e }
        e.x = min(100, max(0, x)) / 100
        e.y = min(100, max(0, y)) / 100
        e.tipo = q["tipo"] == "cartel" ? .cartel : .foto
        if let c = q["color"]?.lowercased(), c.count == 6, c.allSatisfy(\.isHexDigit) { e.color = c }
        e.conocido = true
        return e
    }

    /// Cuánto se corre una imagen que ya cubre la caja: el foco va al centro de lo visible, sin salirse de la imagen.
    static func desplazamiento(foco: Double, imagen: Double, caja: Double) -> Double {
        min(max(foco * imagen - caja / 2, 0), max(imagen - caja, 0))
    }

    /// Sin target de pruebas: corre en DEBUG al arrancar, como las de `QrDinamico` y `MarcaCliente`.
    static func autoprueba() -> Bool {
        let c = leer("https://x.mx/a.webp#foco=62,30&tipo=cartel&color=B3131b")
        guard c.src == "https://x.mx/a.webp", c.conocido, c.tipo == .cartel, c.color == "b3131b",
              abs(c.x - 0.62) < 1e-9, abs(c.y - 0.3) < 1e-9 else { return false }
        guard leer("foto_llegar") == EncuadreImagen(src: "foto_llegar"), !leer("https://x.mx/a.webp#foco=,3").conocido,
              leer("https://x.mx/a.webp#foco=140,-5&tipo=foto&color=zzz").x == 1,
              leer("https://x.mx/a.webp#otro").src == "https://x.mx/a.webp" else { return false }
        // Imagen 3:2 en caja 1:2 con la cara en 86 %: se ve del 67 al 100 %, con la cara entera.
        let d = desplazamiento(foco: 0.86, imagen: 3, caja: 1)
        guard abs(d - 2) < 1e-9, desplazamiento(foco: 0.1, imagen: 3, caja: 1) == 0,
              abs(desplazamiento(foco: 0.5, imagen: 3, caja: 1) - 1) < 1e-9, desplazamiento(foco: 0.9, imagen: 1, caja: 1) == 0 else { return false }
        return true
    }
}
