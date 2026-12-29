import Foundation

/// Un boleto enviado a otra persona (o que otra persona envió a esta cuenta).
struct Transferencia: Identifiable, Equatable {
    let id: String
    let ticketId: String
    let correo: String
    let codigo: String?
    let estado: String
    let evento: String
    let lugar: String?
    let vence: Date?

    /// Sigue esperando respuesta: ni aceptada, ni cancelada, ni vencida.
    var pendiente: Bool { estado == "PENDING" && (vence.map { $0 > .now } ?? true) }
}

struct BuzonTransferencias: Equatable {
    var enviadas: [Transferencia] = []
    var recibidas: [Transferencia] = []
}

enum Transferencias {
    /// Los boletos recibidos van en la cartera como una orden propia, sin llave de compra: la compra es de otra persona.
    static let prefijo = "TR-"

    /// El código, escrito solo o dentro del enlace del correo.
    static func codigo(_ texto: String) -> String? {
        texto.range(of: "TRF-[0-9A-Fa-f]{16}", options: [.regularExpression, .caseInsensitive]).map { String(texto[$0]).uppercased() }
    }

    static func leer(_ o: [String: Any]) -> BuzonTransferencias {
        BuzonTransferencias(enviadas: lista(o["sent"]), recibidas: lista(o["received"]))
    }

    private static func lista(_ v: Any?) -> [Transferencia] {
        (v as? [[String: Any]] ?? []).compactMap { t in
            guard let id = t["id"] as? String, let ticketId = t["ticketId"] as? String else { return nil }
            let boleto = t["ticket"] as? [String: Any]
            let evento = boleto?["event"] as? [String: Any]
            return Transferencia(id: id, ticketId: ticketId, correo: t["toEmail"] as? String ?? "",
                                 codigo: t["transferCode"] as? String, estado: t["status"] as? String ?? "",
                                 evento: evento?["title"] as? String ?? "Boleto",
                                 lugar: boleto.flatMap { pase($0, id: ticketId).lugar }, vence: JsonApi.fecha(t["expiresAt"] as? String))
        }
    }

    private static func pase(_ b: [String: Any], id: String) -> Pase {
        Pase(ticketId: id, eventId: b["eventId"] as? String ?? "", key: b["key"] as? String ?? "", status: b["status"] as? String ?? "SOLD",
             section: b["section"] as? String, row: b["row"] as? String, seatNumber: b["seatNumber"] as? String)
    }

    /// `GET /tickets/transfer/received-passes` como órdenes de la cartera, con su QR listo para abrir sin señal.
    static func recibidos(_ o: [String: Any], ahora: Date = .now, permitido: (String) -> Bool) -> [OrdenGuardada] {
        let rotacion = o["rotationSeconds"] as? Int ?? 15
        let ahoraMs = ahora.timeIntervalSince1970 * 1000
        let servidor = (o["serverTime"] as? NSNumber)?.doubleValue ?? ahoraMs
        return (o["tickets"] as? [[String: Any]] ?? []).compactMap { t in
            guard let host = (t["host"] as? String)?.lowercased(), permitido(host),
                  let id = t["transferId"] as? String,
                  let b = t["pass"] as? [String: Any], let ticketId = b["ticketId"] as? String else { return nil }
            let evento = t["event"] as? [String: Any]
            var g = OrdenGuardada(host: host, publicId: prefijo + id, token: "", titulo: evento?["title"] as? String ?? "Boleto recibido",
                                  estado: "COMPLETED", codigos: [], guardadaEn: ahora)
            g.pases = PasesGuardados(rotationSeconds: rotacion > 0 ? rotacion : 15, offsetMs: servidor - ahoraMs,
                                     algorithm: o["algorithm"] as? String ?? "qr-v2", startsAt: evento?["startsAt"] as? String,
                                     descargadosEn: ahora, pases: [pase(b, id: ticketId)])
            g.nueva = true
            g.eventoSlug = evento?["slug"] as? String
            g.inicia = JsonApi.fecha(evento?["startsAt"] as? String)
            g.termina = JsonApi.fecha(evento?["endsAt"] as? String)
            g.zona = evento?["timezone"] as? String
            g.eventoEstado = evento?["status"] as? String
            g.sede = (evento?["venue"] as? [String: Any])?["name"] as? String
            return g
        }
    }
}

extension OrdenGuardada {
    /// Llegó por transferencia: no hay compra que ver, solo el boleto.
    var recibida: Bool { publicId.hasPrefix(Transferencias.prefijo) }
}
