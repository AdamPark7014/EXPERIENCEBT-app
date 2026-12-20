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
    /// Página de cobro abierta en Safari; al cerrarlo se consulta el estado.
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
    /// Órdenes cuyos pases se están pidiendo ahora mismo (el pase muestra «Activando…»).
    var pasesEnCurso: Set<String> = []
    /// Órdenes cuyo último intento de bajar pases falló, y si fue por falta de red (`true`) u otro error (`false`):
    /// «Sin conexión» solo se dice cuando de verdad no hubo red.
    var pasesFallaron: [String: Bool] = [:]
    /// Última sincronización por orden: evita pedir dos veces al abrir y volver a primer plano a la vez.
    @ObservationIgnored private var ultimaSincronizacion: [String: Date] = [:]

    /// Punto rosa de «Mis boletos»: hay un boleto pagado que el comprador aún no abre.
    var hayNuevo: Bool { ordenes.contains { $0.pagada && $0.nueva == true } }
    /// Órdenes pagadas, para la tarjeta «Tu acceso» del Inicio.
    var pagadas: [OrdenGuardada] { ordenes.filter(\.pagada) }

    init() {
        ordenes = cartera.leer()
        #if DEBUG
        assert(QrDinamico.autoprueba(), "La receta del QR dinámico no coincide con la del servidor")
        let d = UserDefaults.standard
        if ProcessInfo.processInfo.arguments.contains("-demo"), !d.bool(forKey: "vacio") {
            sembrarDemo()
        }
        // Capturas en CI: `-pestana comprar|cartera|info` y `-boleto YES` (argumentos de lanzamiento = UserDefaults).
        switch d.string(forKey: "pestana") {
        case "comprar": pestana = .comprar
        case "cartera": pestana = .cartera
        case "info": pestana = .info
        default: break
        }
        if d.bool(forKey: "boleto"), let id = ordenes.first?.publicId { pestana = .cartera; boletoAbierto = id }
        #endif
    }

    #if DEBUG
    /// Orden de muestra con pases de llave falsa: las capturas enseñan el QR dinámico vivo. No entra a ningún torniquete.
    private func sembrarDemo() {
        let id = "EBT-7Q2K9M"
        let pases = PasesGuardados(
            rotationSeconds: 15, offsetMs: 0, algorithm: "qr-v2", startsAt: "2027-04-22T16:00:00.000Z", descargadosEn: .now,
            pases: [
                Pase(ticketId: "demo-tk-8h3kq2", eventId: "demo-feria-2027", key: QrDinamico.vectorPrueba.key, status: "SOLD",
                     section: nil, row: nil, seatNumber: nil),
                Pase(ticketId: "demo-tk-4n7xw1", eventId: "demo-feria-2027", key: QrDinamico.vectorPrueba.key, status: "SOLD",
                     section: nil, row: nil, seatNumber: nil),
            ]
        )
        if var o = ordenes.first(where: { $0.publicId == id }) {
            if o.pases == nil { o.pases = pases; guardar(o) }
        } else if ordenes.isEmpty {
            guardar(OrdenGuardada(host: catalogo.host, publicId: id, token: "", titulo: "Feria de Puebla 2027",
                                  estado: "COMPLETED", codigos: [], guardadaEn: .now, pases: pases))
        }
    }
    #endif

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
        await sincronizarTodo()
    }

    /// Al abrir la app y al volver a primer plano: estado de cada orden y pases frescos, en segundo plano.
    func sincronizarTodo() async {
        for o in ordenes where !o.token.isEmpty { await sincronizar(o.publicId) }
    }

    /// Estado de la orden y, si está pagada, sus pases del QR dinámico. Sin señal no pasa nada: la copia guardada sigue.
    /// `forzar` salta el freno de 20 s (botón «Reintentar»).
    func sincronizar(_ publicId: String, forzar: Bool = false) async {
        guard let o = ordenes.first(where: { $0.publicId == publicId }), !o.token.isEmpty,
              !pasesEnCurso.contains(publicId) else { return }
        if !forzar, let ultima = ultimaSincronizacion[publicId], Date.now.timeIntervalSince(ultima) < 20 { return }
        ultimaSincronizacion[publicId] = .now
        pasesEnCurso.insert(publicId)
        defer { pasesEnCurso.remove(publicId) }

        var pagada = o.pagada
        if !pagada {
            let estado: EstadoOrden
            do {
                estado = try await api.estadoOrden(publicId)
            } catch {
                pasesFallaron[publicId] = Self.esSinRed(error)
                return
            }
            actualizar(publicId) { $0.estado = estado.status }
            pagada = estado.pagada
            if pagada { actualizar(publicId) { $0.nueva = true } }
        }
        guard pagada else { return }
        do {
            let r = try await api.pases(publicId, token: o.token)
            let guardable = r.guardable()
            actualizar(publicId) { orden in
                orden.pases = guardable
                if let t = r.eventTitle, !t.isEmpty { orden.titulo = t }
            }
            pasesFallaron[publicId] = nil
        } catch {
            pasesFallaron[publicId] = Self.esSinRed(error)
        }
    }

    /// `true` si el error fue por falta de red (no por el servidor ni por una respuesta rara).
    private static func esSinRed(_ error: Error) -> Bool {
        if let e = error as? ApiError { return e.sinRed }
        return error is URLError
    }

    /// Al entrar a «Mis boletos» o abrir un boleto se apaga el punto rosa.
    func marcarVistas() {
        guard ordenes.contains(where: { $0.nueva == true }) else { return }
        for i in ordenes.indices where ordenes[i].nueva == true { ordenes[i].nueva = false }
        cartera.escribir(ordenes)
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

    /// Al volver del cobro: consulta el estado unas veces antes de darlo por pendiente.
    func revisar(_ publicId: String) async {
        compra = .revisando(publicId)
        for intento in 0..<6 {
            if let estado = try? await api.estadoOrden(publicId) {
                if estado.pagada {
                    actualizar(publicId) { $0.estado = estado.status; $0.nueva = true }
                    await sincronizar(publicId, forzar: true)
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
        Task { await sincronizar(id, forzar: true) }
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

    /// Cambia una orden en su lugar (sin reordenar la cartera) y la escribe al disco.
    private func actualizar(_ publicId: String, _ cambio: (inout OrdenGuardada) -> Void) {
        guard let i = ordenes.firstIndex(where: { $0.publicId == publicId }) else { return }
        cambio(&ordenes[i])
        cartera.escribir(ordenes)
    }
}
