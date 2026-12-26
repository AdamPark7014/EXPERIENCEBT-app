import Foundation

/// Lo que la compra enseña antes de cobrar: precio con cargos por boleto, lugares elegidos en una frase y los datos de
/// quien compra ya puestos.
extension Modelo {
    /// Pagar, la fila, un boleto o la cuenta cubren la pantalla: la hora vuelve a su color.
    var otraPantallaEncima: Bool { flujo.pagando || filaVisible || boletoAbierto != nil || cuentaAbierta }

    /// Cotiza un boleto de cada oferta disponible (`POST /pricing/calculate-cart`) para enseñar el precio con cargos. Lo
    /// que falle se queda sin dato y la pantalla dice «más cargos».
    func cotizarOfertas() async {
        guard let evento = carga.evento else { return }
        let faltan = evento.ofertas.filter { $0.disponible && $0.precio > 0 && totales["\($0.id):1"] == nil }.prefix(16).map(\.id)
        guard !faltan.isEmpty else { return }
        #if DEBUG
        if demoCliente || totalDemo {
            for o in evento.ofertas where faltan.contains(o.id) { totales["\(o.id):1"] = Self.totalMuestra(subtotal: o.precio) }
            return
        }
        #endif
        let api = self.api
        let eventId = evento.id
        let nuevos = await withTaskGroup(of: (String, TotalCarrito?).self, returning: [String: TotalCarrito].self) { grupo in
            for id in faltan {
                grupo.addTask { (id, try? await api.calcularTotal(eventId: eventId, lineas: [(ofertaId: id, cantidad: 1)], promo: nil)) }
            }
            var r: [String: TotalCarrito] = [:]
            for await (id, total) in grupo { if let total { r["\(id):1"] = total } }
            return r
        }
        // De un golpe: la lista se repinta una vez.
        guard carga.evento?.id == eventId, !nuevos.isEmpty else { return }
        totales.merge(nuevos) { _, nuevo in nuevo }
    }

    /// Lo que cuesta un boleto ya con cargos, si la API lo dijo.
    func precioConCargos(_ ofertaId: String) -> Double? { totales["\(ofertaId):1"]?.total.valor }

    /// «$496 con cargos» o «$450 más cargos».
    func textoPrecio(_ o: Oferta) -> String {
        if o.precio <= 0 { return "Gratis" }
        if let t = precioConCargos(o.id) { return "\(Formato.pesos(t)) con cargos" }
        return "\(Formato.pesos(o.precio)) más cargos"
    }

    /// El boleto disponible más barato, con cargos si se sabe: «Desde».
    func desde(_ evento: Evento) -> (monto: Double, conCargos: Bool)? {
        let libres = evento.ofertas.filter { $0.disponible && $0.precio > 0 }
        let cotizados = libres.compactMap { precioConCargos($0.id) }
        if !libres.isEmpty, cotizados.count == libres.count, let m = cotizados.min() { return (m, true) }
        return evento.precioMin.map { ($0, false) }
    }

    /// «Desde $496»; sin el dato con cargos, «Desde $450 más cargos».
    func textoDesde(_ evento: Evento) -> String? {
        desde(evento).flatMap { $0.monto > 0 ? "Desde \(Formato.pesos($0.monto))\($0.conCargos ? "" : " más cargos")" : nil }
    }

    /// «VIP, fila D, 25 y 26» o «2 boletos»: lo elegido en una línea.
    func resumen(_ seleccion: Seleccion, evento: Evento) -> String {
        let mias = butacasDe(seleccion)
        let partes = evento.ofertas.compactMap { o -> String? in
            guard let n = seleccion[o.id], n > 0 else { return nil }
            guard let b = mias[o.id] else { return "\(n) × \(o.name)" }
            return "\(o.name), \(Butaca.frase(b))"
        }
        return partes.joined(separator: " · ")
    }

    /// Nombre y correo de quien compra: los de su cuenta o los de su última compra en este equipo.
    var datosComprador: (nombre: String, correo: String) {
        if let c = cuenta { return (c.nombre, c.correo) }
        let previas = ordenes.sorted { $0.guardadaEn > $1.guardadaEn }.compactMap(\.detalle)
        guard let d = previas.first(where: { !($0.buyerEmail ?? "").isEmpty }) else { return ("", "") }
        return (d.buyerName ?? "", d.buyerEmail ?? "")
    }
}

extension Butaca {
    /// «fila D, 25 y 26»; si son de varias filas, «D 25, E 3».
    static func frase(_ butacas: [Butaca]) -> String {
        let orden = butacas.sorted { ($0.fila, Int($0.numero) ?? 0) < ($1.fila, Int($1.numero) ?? 0) }
        if let fila = orden.first?.fila, !fila.isEmpty, orden.allSatisfy({ $0.fila == fila }) {
            return "fila \(fila), \(lista(orden.map(\.numero)))"
        }
        return lista(orden.map(\.corto))
    }

    /// «25, 26 y 27».
    static func lista(_ t: [String]) -> String {
        guard t.count > 1, let ultimo = t.last else { return t.first ?? "" }
        return t.dropLast().joined(separator: ", ") + " y " + ultimo
    }
}
