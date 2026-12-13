import Foundation
import Observation
import SwiftUI

enum Carga {
    case cargando
    case listo(Evento, ConfigPago?)
    case error(String, sinRed: Bool)

    var evento: Evento? { if case let .listo(e, _) = self { return e }; return nil }
    var ventaAbierta: Bool {
        if case let .listo(e, pago) = self { return (pago?.ventaEnLinea ?? false) && e.puedeComprar }
        return false
    }
}

enum Compra: Equatable {
    case quieta
    case apartando
    /// Mercado Pago abierto en Safari; al cerrarlo se consulta el estado.
    case enPago(publicId: String, url: URL)
    case revisando(String)
    case pendiente(String)
    case lista(String)
    case fallo(String)
}

enum Pestana: Hashable { case inicio, comprar, cartera, info }

@MainActor
@Observable
final class Modelo {
    let catalogo = Catalogo.feria
    private var api: Api { Api(evento: catalogo) }
    private let cartera = Cartera()

    var carga: Carga = .cargando
    var compra: Compra = .quieta
    var ordenes: [OrdenGuardada] = []
    var pestana: Pestana = .inicio
    var boletoAbierto: String?
    var aviso: String?

    init() {
        ordenes = cartera.leer()
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-demo"), !UserDefaults.standard.bool(forKey: "vacio"), ordenes.isEmpty {
            guardar(OrdenGuardada(host: catalogo.host, publicId: "EBT-7Q2K9M", token: "", titulo: "Feria de Puebla 2027",
                                  estado: "COMPLETED", codigos: ["BLT-FP27-8H3KQ2", "BLT-FP27-4N7XW1"], guardadaEn: .now))
        }
        // Capturas en CI: `-pestana comprar|cartera|info` y `-boleto 1` (argumentos de lanzamiento = UserDefaults).
        let d = UserDefaults.standard
        switch d.string(forKey: "pestana") {
        case "comprar": pestana = .comprar
        case "cartera": pestana = .cartera
        case "info": pestana = .info
        default: break
        }
        if d.bool(forKey: "boleto"), let id = ordenes.first?.publicId { pestana = .cartera; boletoAbierto = id }
        #endif
    }

    func recargar() async {
        if carga.evento == nil { carga = .cargando }
        do {
            let evento = try await api.cargarEvento()
            let pago = try? await api.configPago()
            carga = .listo(evento, pago)
        } catch let e as ApiError {
            if carga.evento == nil { carga = .error(e.mensaje, sinRed: e.sinRed) }
        } catch let e as URLError where [.notConnectedToInternet, .networkConnectionLost, .timedOut, .cannotFindHost, .cannotConnectToHost, .dataNotAllowed].contains(e.code) {
            if carga.evento == nil { carga = .error("Revisa tu señal e inténtalo de nuevo. Tus boletos guardados siguen abriendo.", sinRed: true) }
        } catch {
            if carga.evento == nil { carga = .error("Intenta de nuevo en un momento.", sinRed: false) }
        }
        for o in ordenes where o.codigos.isEmpty && !o.token.isEmpty { await descargarCodigos(o.publicId) }
    }

    func comprar(cantidad: Int, nombre: String, correo: String) async {
        guard let evento = carga.evento, let oferta = evento.ofertas.first(where: \.disponible), compra != .apartando else { return }
        compra = .apartando
        let sesion = UUID().uuidString
        var apartados: [String] = []
        do {
            apartados = try await api.apartar(eventId: evento.id, ofertaId: oferta.id, cantidad: cantidad, sesion: sesion)
            let orden = try await api.crearOrden(eventId: evento.id, ofertaId: oferta.id, apartados: apartados, nombre: nombre, correo: correo, llave: UUID().uuidString)
            guardar(OrdenGuardada(host: catalogo.host, publicId: orden.publicId, token: orden.token, titulo: evento.title, estado: "PENDING_PAYMENT", codigos: [], guardadaEn: .now))
            if let url = orden.urlPago {
                compra = .enPago(publicId: orden.publicId, url: url)
            } else {
                await revisar(orden.publicId)
            }
        } catch {
            if !apartados.isEmpty { await api.liberar(apartados, sesion: sesion) }
            compra = .fallo((error as? ApiError)?.mensaje ?? "No pudimos apartar tus accesos.")
        }
    }

    /// Al volver de Mercado Pago: consulta el estado unas veces antes de darlo por pendiente.
    func revisar(_ publicId: String) async {
        compra = .revisando(publicId)
        for intento in 0..<6 {
            if let estado = try? await api.estadoOrden(publicId) {
                if estado.pagada {
                    await descargarCodigos(publicId)
                    compra = .lista(publicId)
                    return
                }
                if estado.cancelada {
                    quitar(publicId)
                    compra = .fallo("El pago no se completó. No se hizo ningún cargo; puedes intentarlo de nuevo.")
                    return
                }
            }
            try? await Task.sleep(for: .milliseconds(1500 + intento * 1000))
        }
        compra = .pendiente(publicId)
    }

    @discardableResult
    func agregarDesdeEnlace(_ texto: String) -> String? {
        guard let enlace = Cartera.leerEnlace(texto) else { return nil }
        let id = enlace.id
        if !ordenes.contains(where: { $0.publicId == id }) {
            guardar(OrdenGuardada(host: enlace.host, publicId: id, token: enlace.token, titulo: "\(catalogo.nombre) \(catalogo.edicion)", estado: "PENDING", codigos: [], guardadaEn: .now))
        }
        Task { await descargarCodigos(id) }
        return id
    }

    func quitar(_ publicId: String) {
        ordenes.removeAll { $0.publicId == publicId }
        cartera.escribir(ordenes)
    }

    private func guardar(_ o: OrdenGuardada) {
        ordenes.removeAll { $0.publicId == o.publicId }
        ordenes.insert(o, at: 0)
        cartera.escribir(ordenes)
    }

    private func descargarCodigos(_ publicId: String) async {
        guard var o = ordenes.first(where: { $0.publicId == publicId }), !o.token.isEmpty,
              let estado = try? await api.estadoOrden(publicId) else { return }
        o.estado = estado.status
        if estado.pagada, let descarga = try? await api.codigos(publicId, token: o.token) {
            if !descarga.0.isEmpty { o.titulo = descarga.0 }
            o.codigos = descarga.1
        }
        guardar(o)
    }
}
