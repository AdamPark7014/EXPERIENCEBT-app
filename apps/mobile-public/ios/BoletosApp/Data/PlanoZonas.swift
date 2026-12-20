import CoreGraphics
import Foundation

/// Mapa de zonas de un evento (ronda 9, Ola 2 §2.1): `GET /inventory/:eventId/map` devuelve el `snapshotData`
/// publicado. Port de `readSeatMap` y `saleZonesFromMap` de `packages/shared/src/event-seat-map.ts`: la liga entre el
/// dibujo y el inventario es que el `slug` de la sección es el `zone` del boleto (`Offer.zone`).
struct PlanoZonas: Equatable {
    struct Seccion: Equatable {
        let slug: String
        let nombre: String
        let color: String
        /// Butacas dibujadas (vacío en una zona de pie con contorno).
        let asientos: [CGPoint]
        /// Contorno dibujado a mano (`shape.points`).
        let forma: [CGPoint]
        /// Zona con butacas numeradas (no de pie ni mesas).
        let sentada: Bool
    }

    struct Escenario: Equatable {
        let rect: CGRect
        /// Grados, alrededor del centro.
        let rotacion: Double
        /// `field`: cancha al centro (estadio); si no, escenario.
        let cancha: Bool
    }

    let secciones: [Seccion]
    let escenario: Escenario?

    /// Lee el JSON crudo y lo devuelve solo si es un mapa usable (alguna sección con slug y lugares o contorno).
    static func leer(_ datos: Data) -> PlanoZonas? {
        guard let raiz = (try? JSONSerialization.jsonObject(with: datos)) as? [String: Any],
              let crudas = raiz["sections"] as? [Any] else { return nil }
        var secciones: [Seccion] = []
        for item in crudas {
            guard let s = item as? [String: Any], let slug = s["slug"] as? String, !slug.isEmpty,
                  let asientosCrudos = s["seats"] as? [Any] else { continue }
            var asientos: [CGPoint] = []
            var filaPrimera: String?
            var dePie = false
            var mesa = false
            for (i, a) in asientosCrudos.enumerated() {
                guard let d = a as? [String: Any], let x = numero(d["x"]), let y = numero(d["y"]) else { continue }
                asientos.append(CGPoint(x: x, y: y))
                if i == 0 {
                    filaPrimera = d["row"] as? String
                    let meta = d["metadata"] as? [String: Any]
                    dePie = (meta?["standing"] as? Bool) == true
                    mesa = meta?["table"] is String
                }
            }
            let forma = puntos((s["shape"] as? [String: Any])?["points"])
            guard !asientos.isEmpty || forma.count >= 3 else { continue }
            let nombre = (s["name"] as? String) ?? slug
            let sentada = !asientos.isEmpty && !dePie && filaPrimera != "GA" && !mesa
            secciones.append(Seccion(slug: slug, nombre: nombre, color: (s["color"] as? String) ?? "#8E96A1",
                                     asientos: asientos, forma: forma, sentada: sentada))
        }
        guard !secciones.isEmpty else { return nil }
        var escenario: Escenario?
        if let st = (raiz["venue"] as? [String: Any])?["stage"] as? [String: Any],
           let x = numero(st["x"]), let y = numero(st["y"]), let w = numero(st["width"]), w > 0 {
            let fondo: Double = numero(st["depth"]) ?? 20
            escenario = Escenario(rect: CGRect(x: x, y: y, width: w, height: max(fondo, 1)),
                                  rotacion: numero(st["rotation"]) ?? 0,
                                  cancha: (st["kind"] as? String) == "field")
        }
        return PlanoZonas(secciones: secciones, escenario: escenario)
    }

    /// Zonas vendibles: cada sección con su boleto, una por oferta (los tramos `~2` suman contornos).
    func zonas(ofertas: [Oferta]) -> [ZonaVenta] {
        var orden: [String] = []
        var porOferta: [String: (zona: ZonaVenta, puntos: [CGPoint])] = [:]
        for s in secciones {
            guard let oferta = Self.ofertaDe(s, ofertas) else { continue }
            let pts = s.asientos.isEmpty ? s.forma : s.asientos
            guard !pts.isEmpty else { continue }
            let contorno = s.forma.count >= 3 && s.asientos.isEmpty ? s.forma : Self.envolvente(pts)
            if var previa = porOferta[oferta.id] {
                previa.zona.contornos.append(contorno)
                previa.puntos.append(contentsOf: pts)
                porOferta[oferta.id] = previa
                continue
            }
            let quedan: Int? = oferta.remainingQuantity.map { max(0, $0) }
            let nombre = oferta.name.trimmingCharacters(in: .whitespaces)
            let zona = ZonaVenta(ofertaId: oferta.id, zona: oferta.zone ?? s.slug,
                                 nombre: nombre.isEmpty ? s.nombre : nombre, color: s.color, sentada: s.sentada,
                                 precio: oferta.precio, quedan: quedan,
                                 agotada: oferta.isAvailable == false || quedan == 0,
                                 maximo: oferta.maximo, contornos: [contorno], centro: .zero)
            orden.append(oferta.id)
            porOferta[oferta.id] = (zona, pts)
        }
        return orden.compactMap { id -> ZonaVenta? in
            guard var par = porOferta[id] else { return nil }
            let n = CGFloat(max(1, par.puntos.count))
            let sx: CGFloat = par.puntos.reduce(0) { $0 + $1.x }
            let sy: CGFloat = par.puntos.reduce(0) { $0 + $1.y }
            par.zona.centro = CGPoint(x: sx / n, y: sy / n)
            return par.zona
        }
    }

    /// El mismo plano girado en cuartos de vuelta para que el escenario quede arriba (como lo ve quien compra).
    func orientado() -> PlanoZonas {
        guard let esc = escenario, !esc.cancha else { return self }
        var suma = CGPoint.zero
        var n: CGFloat = 0
        for s in secciones {
            for p in (s.asientos.isEmpty ? s.forma : s.asientos) {
                suma.x += p.x
                suma.y += p.y
                n += 1
            }
        }
        guard n > 0 else { return self }
        let dx: CGFloat = esc.rect.midX - suma.x / n
        let dy: CGFloat = esc.rect.midY - suma.y / n
        let girar: (CGPoint) -> CGPoint
        if abs(dy) >= abs(dx) {
            if dy <= 0 { return self }
            girar = { CGPoint(x: -$0.x, y: -$0.y) }
        } else if dx > 0 {
            girar = { CGPoint(x: $0.y, y: -$0.x) }
        } else {
            girar = { CGPoint(x: -$0.y, y: $0.x) }
        }
        let nuevas = secciones.map { s in
            Seccion(slug: s.slug, nombre: s.nombre, color: s.color, asientos: s.asientos.map(girar),
                    forma: s.forma.map(girar), sentada: s.sentada)
        }
        let r = esc.rect
        let esquinas = [CGPoint(x: r.minX, y: r.minY), CGPoint(x: r.maxX, y: r.minY),
                        CGPoint(x: r.minX, y: r.maxY), CGPoint(x: r.maxX, y: r.maxY)].map(girar)
        let xs = esquinas.map(\.x)
        let ys = esquinas.map(\.y)
        let caja = CGRect(x: xs.min() ?? 0, y: ys.min() ?? 0,
                          width: (xs.max() ?? 0) - (xs.min() ?? 0), height: (ys.max() ?? 0) - (ys.min() ?? 0))
        return PlanoZonas(secciones: nuevas, escenario: Escenario(rect: caja, rotacion: esc.rotacion, cancha: esc.cancha))
    }

    /// Rectángulo que abarca todo lo dibujado (zonas y escenario).
    var limites: CGRect {
        var r = CGRect.null
        for s in secciones {
            for p in s.asientos { r = r.union(CGRect(origin: p, size: .zero)) }
            for p in s.forma { r = r.union(CGRect(origin: p, size: .zero)) }
        }
        if let e = escenario { r = r.union(e.rect) }
        if r.isNull { return CGRect(x: 0, y: 0, width: 1, height: 1) }
        return r.insetBy(dx: -max(r.width * 0.03, 4), dy: -max(r.height * 0.03, 4))
    }

    // MARK: Liga sección → oferta

    /// Llave de boleto de una sección: un tramo `vip~2` va al mismo boleto que `vip`.
    static func llaveZona(_ slug: String) -> String {
        guard let r = slug.range(of: #"~\d+$"#, options: .regularExpression) else { return slug }
        return String(slug[..<r.lowerBound])
    }

    /// Minúsculas, sin acentos y con guiones (`normalizeZoneKey`).
    static func normalizar(_ valor: String) -> String {
        let base = valor.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            .folding(options: .diacriticInsensitive, locale: Locale(identifier: "en_US_POSIX"))
        var salida = ""
        var guion = false
        for c in base.unicodeScalars {
            let ok = (c >= "a" && c <= "z") || (c >= "0" && c <= "9")
            if ok {
                salida.unicodeScalars.append(c)
                guion = false
            } else if !guion {
                salida.append("-")
                guion = true
            }
        }
        return salida.trimmingCharacters(in: CharacterSet(charactersIn: "-"))
    }

    /// Boleto de una sección: primero `zone == slug`, luego por nombre normalizado (`offerForSection`).
    static func ofertaDe(_ s: Seccion, _ ofertas: [Oferta]) -> Oferta? {
        let llave = llaveZona(s.slug)
        if let exacta = ofertas.first(where: { $0.zone == llave }) { return exacta }
        let slug = normalizar(llave)
        let nombre = normalizar(s.nombre)
        return ofertas.first { o in
            let z = normalizar(o.zone ?? "")
            let n = normalizar(o.name)
            guard !z.isEmpty || !n.isEmpty else { return false }
            return (!z.isEmpty && (z == slug || z == nombre)) || (!n.isEmpty && (n == nombre || n == slug))
        }
    }

    // MARK: Geometría

    /// Envolvente convexa (cadena monótona), en orden antihorario.
    static func envolvente(_ puntos: [CGPoint]) -> [CGPoint] {
        var vistos = Set<String>()
        var pts: [CGPoint] = []
        for p in puntos {
            let llave = "\(p.x),\(p.y)"
            if !vistos.contains(llave) {
                vistos.insert(llave)
                pts.append(p)
            }
        }
        guard pts.count >= 3 else { return pts }
        pts.sort { $0.x < $1.x || ($0.x == $1.x && $0.y < $1.y) }
        func cruz(_ o: CGPoint, _ a: CGPoint, _ b: CGPoint) -> CGFloat {
            (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
        }
        var abajo: [CGPoint] = []
        for p in pts {
            while abajo.count >= 2 && cruz(abajo[abajo.count - 2], abajo[abajo.count - 1], p) <= 0 { abajo.removeLast() }
            abajo.append(p)
        }
        var arriba: [CGPoint] = []
        for p in pts.reversed() {
            while arriba.count >= 2 && cruz(arriba[arriba.count - 2], arriba[arriba.count - 1], p) <= 0 { arriba.removeLast() }
            arriba.append(p)
        }
        arriba.removeLast()
        abajo.removeLast()
        return abajo + arriba
    }

    /// ¿El punto cae dentro del polígono? (par-impar).
    static func dentro(_ p: CGPoint, _ poligono: [CGPoint]) -> Bool {
        guard poligono.count >= 3 else { return false }
        var adentro = false
        var j = poligono.count - 1
        for i in 0..<poligono.count {
            let a = poligono[i]
            let b = poligono[j]
            if (a.y > p.y) != (b.y > p.y) {
                let x: CGFloat = (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x
                if p.x < x { adentro.toggle() }
            }
            j = i
        }
        return adentro
    }

    private static func numero(_ v: Any?) -> Double? {
        if let n = v as? NSNumber { return n.doubleValue.isFinite ? n.doubleValue : nil }
        return nil
    }

    private static func puntos(_ v: Any?) -> [CGPoint] {
        guard let lista = v as? [Any] else { return [] }
        return lista.compactMap { item -> CGPoint? in
            guard let par = item as? [Any], par.count >= 2, let x = numero(par[0]), let y = numero(par[1]) else { return nil }
            return CGPoint(x: x, y: y)
        }
    }
}

/// Una zona vendible del mapa ligada a su boleto.
struct ZonaVenta: Identifiable, Equatable {
    let ofertaId: String
    let zona: String
    let nombre: String
    let color: String
    let sentada: Bool
    let precio: Double
    /// nil cuando la API no manda el cupo.
    let quedan: Int?
    let agotada: Bool
    let maximo: Int
    var contornos: [[CGPoint]]
    var centro: CGPoint

    var id: String { ofertaId }
}
