import CoreGraphics
import Foundation

/// Una butaca que se puede elegir: `id` es la del inventario (la que se aparta); `mapaId`, la del dibujo y el 3D.
struct Butaca: Identifiable, Equatable {
    let id: String
    let mapaId: String
    let fila: String
    let numero: String
    var punto: CGPoint
    let libre: Bool

    /// «Fila A · 12».
    var nombre: String { fila.isEmpty ? "Lugar \(numero)" : "Fila \(fila) · \(numero)" }
}

/// Un boleto de `GET /inventory/:eventId/availability`.
struct BoletoLugar: Decodable {
    let offerId: String
    var seatId: String?
    var row: String?
    var seatNumber: String?
    let status: String
    var libre: Bool { status == "AVAILABLE" }
}

/// Liga las butacas dibujadas con los boletos del inventario. Mismo criterio que `LectorButacas` de Android.
enum LectorButacas {
    /// Vacío si los boletos de la zona no están numerados: se vende por cantidad y no se ofrece elegir. Una butaca
    /// dibujada sin boleto no se puede vender y sale ocupada.
    static func leer(_ mapa: Data, ofertas: [Oferta], ofertaId: String, boletos: [BoletoLugar]) -> [Butaca] {
        let suyos = boletos.filter { $0.offerId == ofertaId && $0.seatId != nil }
        guard !suyos.isEmpty,
              let raiz = (try? JSONSerialization.jsonObject(with: mapa)) as? [String: Any],
              let secciones = raiz["sections"] as? [Any] else { return [] }
        var porId: [String: BoletoLugar] = [:]
        var porLugar: [String: BoletoLugar] = [:]
        for b in suyos {
            porId[b.seatId ?? ""] = b
            porLugar[llave(b.row, b.seatNumber)] = b
        }
        var res: [Butaca] = []
        var ligadas = 0
        for item in secciones {
            guard let s = item as? [String: Any], let slug = s["slug"] as? String, let asientos = s["seats"] as? [Any] else { continue }
            let seccion = PlanoZonas.Seccion(slug: slug, nombre: (s["name"] as? String) ?? slug, color: "", asientos: [], forma: [], sentada: true)
            guard PlanoZonas.ofertaDe(seccion, ofertas)?.id == ofertaId else { continue }
            for a in asientos {
                guard let d = a as? [String: Any], let id = d["id"] as? String,
                      let x = (d["x"] as? NSNumber)?.doubleValue, let y = (d["y"] as? NSNumber)?.doubleValue else { continue }
                let fila = (d["row"] as? String) ?? ""
                let numero = Self.numero(d)
                let b = porId[id] ?? porLugar[llave(fila, numero)]
                if b != nil { ligadas += 1 }
                res.append(Butaca(id: b?.seatId ?? id, mapaId: id, fila: fila, numero: numero, punto: CGPoint(x: x, y: y), libre: b?.libre ?? false))
            }
        }
        return ligadas == 0 ? [] : res
    }

    /// «A-12» → «12»; si el dibujo trae `number`, ese.
    private static func numero(_ d: [String: Any]) -> String {
        if let n = d["number"] as? String, !n.isEmpty { return n }
        if let n = d["number"] as? NSNumber { return n.stringValue }
        let etiqueta = (d["label"] as? String) ?? ""
        return etiqueta.split(separator: "-").last.map { $0.trimmingCharacters(in: .whitespaces) } ?? ""
    }

    private static func llave(_ fila: String?, _ numero: String?) -> String {
        let limpio = { (t: String?) in (t ?? "").trimmingCharacters(in: .whitespaces).uppercased() }
        return limpio(fila) + "|" + limpio(numero)
    }

    /// La butaca bajo el dedo: la más cercana dentro de `radio` (unidades del mapa).
    static func cercana(_ butacas: [Butaca], a p: CGPoint, radio: CGFloat) -> Butaca? {
        guard let b = butacas.min(by: { distancia($0.punto, p) < distancia($1.punto, p) }), distancia(b.punto, p) <= radio else { return nil }
        return b
    }

    /// Separación típica entre lugares vecinos: decide el tamaño del punto y si hay que acercarse.
    static func separacion(_ butacas: [Butaca]) -> CGFloat {
        guard butacas.count > 1 else { return 1 }
        let salto = butacas.count / 40 + 1
        var ds: [CGFloat] = []
        for i in stride(from: 0, to: butacas.count, by: salto) {
            var menor = CGFloat.infinity
            for (j, o) in butacas.enumerated() where j != i { menor = min(menor, distancia(o.punto, butacas[i].punto)) }
            ds.append(menor)
        }
        ds.sort()
        return max(ds[ds.count / 2], 0.001)
    }

    private static func distancia(_ a: CGPoint, _ b: CGPoint) -> CGFloat { hypot(a.x - b.x, a.y - b.y) }

    /// Cuartos de vuelta para que el escenario quede arriba, como lo ve quien está sentado.
    static func orientadas(_ butacas: [Butaca], mapa: Data) -> [Butaca] {
        guard !butacas.isEmpty, let e = PlanoZonas.leer(mapa)?.escenario else { return butacas }
        let n = CGFloat(butacas.count)
        let dx: CGFloat = e.rect.midX - butacas.reduce(0) { $0 + $1.punto.x } / n
        let dy: CGFloat = e.rect.midY - butacas.reduce(0) { $0 + $1.punto.y } / n
        let girar: (CGPoint) -> CGPoint
        if abs(dy) >= abs(dx) {
            if dy <= 0 { return butacas }
            girar = { CGPoint(x: -$0.x, y: -$0.y) }
        } else if dx > 0 {
            girar = { CGPoint(x: $0.y, y: -$0.x) }
        } else {
            girar = { CGPoint(x: -$0.y, y: $0.x) }
        }
        return butacas.map { b in
            var c = b
            c.punto = girar(b.punto)
            return c
        }
    }
}
