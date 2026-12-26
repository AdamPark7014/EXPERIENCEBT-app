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
    /// Bloque del mapa: la fila A de un bloque no es la misma que la de otro.
    var seccion = ""

    /// «D 25».
    var corto: String { fila.isEmpty ? numero : "\(fila) \(numero)" }
}

/// Las butacas de una zona, con el escenario arriba, agrupadas por fila.
struct PlanoLugares {
    struct Fila {
        let letra: String
        /// En el orden en que se sientan, de una orilla a la otra.
        let butacas: [Butaca]
    }

    let butacas: [Butaca]
    let filas: [Fila]
    let escenario: CGPoint?
    /// Separación típica entre lugares vecinos.
    let paso: CGFloat

    init(butacas: [Butaca], escenario: CGPoint?) {
        self.butacas = butacas
        self.escenario = escenario
        paso = LectorButacas.separacion(butacas)
        var orden: [String] = []
        var grupos: [String: [Butaca]] = [:]
        for b in butacas {
            let k = b.seccion + "|" + b.fila
            if grupos[k] == nil { orden.append(k) }
            grupos[k, default: []].append(b)
        }
        filas = orden.map { k in
            let g = grupos[k] ?? []
            let xs = g.map(\.punto.x), ys = g.map(\.punto.y)
            let ancho = (xs.max() ?? 0) - (xs.min() ?? 0), alto = (ys.max() ?? 0) - (ys.min() ?? 0)
            return Fila(letra: g.first?.fila ?? "", butacas: g.sorted { ancho >= alto ? $0.punto.x < $1.punto.x : $0.punto.y < $1.punto.y })
        }
    }

    /// Los `n` libres seguidos de una misma fila más cerca del escenario y del centro. Con `incluye`, los que llevan ese
    /// lugar al centro. `nil`: no quedan `n` juntos.
    func juntos(_ n: Int, incluye: Butaca? = nil) -> [Butaca]? {
        guard n > 0 else { return nil }
        let meta = incluye?.punto ?? frente
        var mejor: (distancia: CGFloat, lugares: [Butaca])?
        for f in filas {
            if let incluye, !f.butacas.contains(where: { $0.id == incluye.id }) { continue }
            var tramo: [Butaca] = []
            for b in f.butacas {
                if !b.libre { tramo = []; continue }
                if let u = tramo.last, hypot(u.punto.x - b.punto.x, u.punto.y - b.punto.y) > paso * 1.7 { tramo = [] }
                tramo.append(b)
                if tramo.count > n { tramo.removeFirst() }
                guard tramo.count == n, incluye == nil || tramo.contains(where: { $0.id == incluye?.id }) else { continue }
                let d = Self.distancia(tramo, meta)
                if mejor.map({ d < $0.distancia }) ?? true { mejor = (d, tramo) }
            }
        }
        return mejor?.lugares
    }

    /// Los `n` libres más cerca de un punto, aunque no estén juntos.
    func cercanos(_ n: Int, a meta: CGPoint? = nil, sin: Set<String> = []) -> [Butaca] {
        let m = meta ?? frente
        return Array(butacas.filter { $0.libre && !sin.contains($0.id) }
            .sorted { Self.distancia([$0], m) < Self.distancia([$1], m) }.prefix(n))
    }

    /// Frente al escenario; sin escenario en el mapa, arriba al centro.
    private var frente: CGPoint {
        if let escenario { return escenario }
        let xs = butacas.map(\.punto.x)
        return CGPoint(x: ((xs.min() ?? 0) + (xs.max() ?? 0)) / 2, y: butacas.map(\.punto.y).min() ?? 0)
    }

    static func distancia(_ b: [Butaca], _ p: CGPoint) -> CGFloat {
        let n = CGFloat(max(1, b.count))
        let x = b.reduce(0) { $0 + $1.punto.x } / n, y = b.reduce(0) { $0 + $1.punto.y } / n
        return hypot(x - p.x, y - p.y)
    }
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
                res.append(Butaca(id: b?.seatId ?? id, mapaId: id, fila: fila, numero: numero, punto: CGPoint(x: x, y: y),
                                  libre: b?.libre ?? false, seccion: slug))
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
    static func orientadas(_ butacas: [Butaca], mapa: Data) -> PlanoLugares {
        guard !butacas.isEmpty, let e = PlanoZonas.leer(mapa)?.escenario else { return PlanoLugares(butacas: butacas, escenario: nil) }
        let centro = CGPoint(x: e.rect.midX, y: e.rect.midY)
        let n = CGFloat(butacas.count)
        let dx: CGFloat = centro.x - butacas.reduce(0) { $0 + $1.punto.x } / n
        let dy: CGFloat = centro.y - butacas.reduce(0) { $0 + $1.punto.y } / n
        let girar: (CGPoint) -> CGPoint
        if abs(dy) >= abs(dx) {
            if dy <= 0 { return PlanoLugares(butacas: butacas, escenario: centro) }
            girar = { CGPoint(x: -$0.x, y: -$0.y) }
        } else if dx > 0 {
            girar = { CGPoint(x: $0.y, y: -$0.x) }
        } else {
            girar = { CGPoint(x: -$0.y, y: $0.x) }
        }
        let giradas = butacas.map { b in
            var c = b
            c.punto = girar(b.punto)
            return c
        }
        return PlanoLugares(butacas: giradas, escenario: girar(centro))
    }
}
