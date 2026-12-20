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
    /// La API va a cobrar un total distinto al mostrado: se confirma antes de abrir el cobro.
    case totalCambio(publicId: String, url: URL?, total: Double, apartados: [String], sesion: String)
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
    var api: Api { Api(evento: catalogo) }
    private let cartera = Cartera()

    var carga: Carga = .cargando
    var compra: Compra = .quieta
    var ordenes: [OrdenGuardada] = []
    var pestana: Pestana = .inicio
    var boletoAbierto: String?
    /// Recibo abierto desde la cartera (desde el boleto abierto, lo presenta el propio boleto).
    var detalleAbierto: String?
    /// Hoja «Agregar / Recuperar mis boletos».
    var recuperarAbierto = false
    /// Mensaje flotante breve («Folio copiado», «Activa las notificaciones…»).
    var aviso: String?
    /// Órdenes cuyos pases se están pidiendo ahora mismo (el pase muestra «Activando…»).
    var pasesEnCurso: Set<String> = []
    /// Órdenes cuyo último intento de bajar pases falló, y si fue por falta de red (`true`) u otro error (`false`):
    /// «Sin conexión» solo se dice cuando de verdad no hubo red.
    var pasesFallaron: [String: Bool] = [:]
    /// Último error al pedir el recibo por orden (404 = «No encontramos esta compra»).
    var detalleError: [String: Int] = [:]
    /// Última sincronización por orden: evita pedir dos veces al abrir y volver a primer plano a la vez.
    @ObservationIgnored private var ultimaSincronizacion: [String: Date] = [:]

    // MARK: Total real (`POST /pricing/calculate-cart`)

    /// Totales ya calculados por «oferta:cantidad»: el último válido se reusa sin señal.
    var totales: [String: TotalCarrito] = [:]
    var totalCargando = false

    // MARK: Fila virtual

    var fila: EstadoEnFila = .fuera
    /// Pantalla completa de la fila (la presenta Comprar).
    var filaVisible = false
    /// Comprar debe cerrar la hoja de datos y formar al comprador (la API pidió fila o el pase venció).
    var filaPendiente = false
    /// Comprar debe abrir la hoja de datos (admitido en la fila, o el evento no tenía fila).
    var pedirDatos = false
    @ObservationIgnored var filaFrenoHasta: Date?
    @ObservationIgnored var filaDemo = false

    // MARK: Aviso de apertura (notificaciones locales)

    /// Los tres avisos están programados. Se guarda la apertura con la que se programaron.
    var avisoActivo = false

    /// Escribir la cartera al disco (las pantallas de muestra de las capturas no la tocan).
    @ObservationIgnored private var escribirCartera = true

    /// Punto rosa de «Mis boletos»: hay un boleto pagado que el comprador aún no abre.
    var hayNuevo: Bool { ordenes.contains { $0.pagada && $0.nueva == true } }
    /// Órdenes pagadas, para la tarjeta «Tu acceso» del Inicio.
    var pagadas: [OrdenGuardada] { ordenes.filter(\.pagada) }
    /// Fecha de apertura de la venta: la de la API, o la del catálogo si aún no carga.
    var aperturaVenta: Date { carga.evento?.salesStartAt ?? catalogo.aperturaPorOmision }
    var nombreEvento: String { "\(catalogo.nombre) \(catalogo.edicion)" }

    init() {
        ordenes = cartera.leer()
        avisoActivo = UserDefaults.standard.double(forKey: "avisoApertura") > 0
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
        // Pantallas nuevas de la ronda 8: `-pantalla fila-espera|fila-turno|detalle-compra|recuperar|aviso-activo|
        // orden-fallida|orden-reembolsada|comprar-desglose`. No escriben nada al disco.
        if let pantalla = d.string(forKey: "pantalla") { prepararPantalla(pantalla) }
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

    /// Recibo de muestra (folio y montos de ejemplo, sin datos reales).
    private static func detalleDemo(_ publicId: String, estado: String, total: Double) -> DetalleOrden {
        let creada = ISO8601DateFormatter().date(from: "2027-01-15T16:03:00Z")
        return DetalleOrden(
            publicId: publicId, status: estado, createdAt: creada, completedAt: creada,
            buyerName: "Ana López", buyerEmail: "ana@example.com",
            subtotal: Monto(100), fees: Monto(10), discountAmount: nil, taxAmount: Monto(total - 110), totalAmount: Monto(total),
            currency: "MXN", paymentMethod: "CARD", channel: "WEB",
            items: [.init(quantity: 2, unitPrice: Monto(50), unitFees: Monto(5), subtotal: Monto(100),
                          offer: .init(name: "Entrada General", zone: nil))],
            event: .init(title: "Feria de Puebla 2027", startsAt: ISO8601DateFormatter().date(from: "2027-04-22T16:00:00Z"),
                         endsAt: ISO8601DateFormatter().date(from: "2027-05-10T08:00:00Z"),
                         venue: .init(name: "Centro Expositor de Puebla", city: "Puebla", address: "Los Fuertes")),
            payment: .init(status: "COMPLETED", method: "CARD", gateway: "CENTUMPAY", processedAt: creada),
            posOps: nil, capabilityToken: nil
        )
    }

    private func prepararPantalla(_ pantalla: String) {
        escribirCartera = false
        switch pantalla {
        case "fila-espera":
            filaDemo = true
            pestana = .comprar
            fila = .esperando(turno: 2_000, delante: 1_284, segundos: 250)
            filaVisible = true
        case "fila-turno":
            filaDemo = true
            pestana = .comprar
            fila = .turno(vence: .now.addingTimeInterval(9 * 60 + 41))
            filaVisible = true
        case "detalle-compra":
            pestana = .cartera
            if let i = ordenes.indices.first {
                ordenes[i].detalle = Self.detalleDemo(ordenes[i].publicId, estado: "COMPLETED", total: 127.6)
                ordenes[i].detalleEn = .now.addingTimeInterval(-3 * 3600)
                detalleAbierto = ordenes[i].publicId
            }
        case "recuperar":
            pestana = .cartera
            recuperarAbierto = true
        case "aviso-activo":
            pestana = .inicio
            avisoActivo = true
        case "orden-fallida":
            let id = "EBT-F4L1D0"
            ordenes.insert(OrdenGuardada(host: catalogo.host, publicId: id, token: "", titulo: "Feria de Puebla 2027",
                                         estado: "FAILED", codigos: [], guardadaEn: .now.addingTimeInterval(-3600)), at: 0)
            pestana = .cartera
            boletoAbierto = id
        case "orden-reembolsada":
            let id = "EBT-R3MB0L"
            ordenes.insert(OrdenGuardada(host: catalogo.host, publicId: id, token: "", titulo: "Feria de Puebla 2027",
                                         estado: "REFUNDED", codigos: [], guardadaEn: .now.addingTimeInterval(-86_400)), at: 0)
            pestana = .cartera
            boletoAbierto = id
        case "comprar-desglose":
            pestana = .comprar
            totalDemo = true
        default:
            escribirCartera = true
        }
    }
    #endif

    /// Capturas: el desglose de muestra (cargo e IVA) en lugar del total de la API, que hoy no tiene cargos.
    @ObservationIgnored var totalDemo = false

    func recargar() async {
        if carga.evento == nil { carga = .cargando }
        do {
            let evento = try await api.cargarEvento()
            let pago = try? await api.configPago()
            carga = .listo(evento, pago)
            await revisarAvisos(evento)
        } catch let e as ApiError {
            if carga.evento == nil { carga = .error(e.mensaje, sinRed: e.sinRed) }
        } catch let e as URLError where [.notConnectedToInternet, .networkConnectionLost, .timedOut, .cannotFindHost, .cannotConnectToHost, .dataNotAllowed].contains(e.code) {
            if carga.evento == nil { carga = .error("Revisa tu señal e inténtalo de nuevo. Tus boletos guardados siguen abriendo.", sinRed: true) }
        } catch {
            if carga.evento == nil { carga = .error("Intenta de nuevo en un momento.", sinRed: false) }
        }
        await sincronizarTodo()
    }

    /// Al abrir la app y al volver a primer plano: recibo (estado y llave nueva) y pases frescos, en segundo plano.
    func sincronizarTodo() async {
        for o in ordenes where !o.token.isEmpty { await sincronizar(o.publicId) }
    }

    /// Tarea semanal en segundo plano (`BGAppRefreshTask`): renueva la llave de cada orden antes de que caduque.
    func renovarLlaves() async {
        for o in ordenes where !o.token.isEmpty { await sincronizar(o.publicId, forzar: true) }
    }

    /// Recibo de la orden (estado real, `posOps` y llave nueva: pagada, hasta el fin del evento) y, si está pagada,
    /// sus pases del QR dinámico. Sin señal no pasa nada: la copia guardada sigue. `forzar` salta el freno de 20 s
    /// («Reintentar»).
    func sincronizar(_ publicId: String, forzar: Bool = false) async {
        guard let o = ordenes.first(where: { $0.publicId == publicId }), !o.token.isEmpty,
              !pasesEnCurso.contains(publicId) else { return }
        if !forzar, let ultima = ultimaSincronizacion[publicId], Date.now.timeIntervalSince(ultima) < 20 { return }
        ultimaSincronizacion[publicId] = .now
        pasesEnCurso.insert(publicId)
        defer { pasesEnCurso.remove(publicId) }

        let antesPagada = o.pagada
        do {
            let d = try await api.detalleOrden(publicId, token: o.token)
            detalleError[publicId] = nil
            actualizar(publicId) { orden in
                orden.estado = d.status
                var copia = d
                copia.capabilityToken = nil
                orden.detalle = copia
                orden.detalleEn = .now
                orden.enlaceVencido = nil
                if let t = d.capabilityToken, !t.isEmpty {
                    orden.token = t
                    orden.llaveRenovadaEn = .now
                }
                if let t = d.event?.title, !t.isEmpty { orden.titulo = t }
                if d.status != "PENDING" { orden.urlPago = nil }
                if orden.pagada && !antesPagada { orden.nueva = true }
            }
        } catch let e as ApiError where e.llaveVencida {
            // Llave vencida: se conservan los pases (el QR guardado sigue entrando) y se pide el enlace del correo.
            actualizar(publicId) { $0.enlaceVencido = true }
            if !antesPagada, let estado = try? await api.estadoOrden(publicId) {
                actualizar(publicId) { orden in
                    orden.estado = estado.status
                    if orden.pagada { orden.nueva = true }
                }
            }
            return
        } catch let e as ApiError where e.status == 404 {
            detalleError[publicId] = 404
            return
        } catch {
            // Sin recibo (red o servidor): al menos el estado público, si aún no está pagada.
            if !antesPagada {
                do {
                    let estado = try await api.estadoOrden(publicId)
                    actualizar(publicId) { orden in
                        orden.estado = estado.status
                        if orden.pagada { orden.nueva = true }
                    }
                } catch {
                    pasesFallaron[publicId] = Self.esSinRed(error)
                    return
                }
            }
        }

        guard let actual = ordenes.first(where: { $0.publicId == publicId }), actual.pagada, !actual.vencida else { return }
        do {
            let r = try await api.pases(publicId, token: actual.token)
            // Reemplaza la copia entera: un pase reembolsado o transferido ya no viene y sale de la cartera.
            let guardable = r.guardable()
            actualizar(publicId) { orden in
                orden.pases = guardable
                if let t = r.eventTitle, !t.isEmpty { orden.titulo = t }
            }
            pasesFallaron[publicId] = nil
        } catch let e as ApiError where e.llaveVencida {
            actualizar(publicId) { $0.enlaceVencido = true }
        } catch {
            pasesFallaron[publicId] = Self.esSinRed(error)
        }
    }

    /// `true` si el error fue por falta de red (no por el servidor ni por una respuesta rara).
    static func esSinRed(_ error: Error) -> Bool {
        if let e = error as? ApiError { return e.sinRed }
        return error is URLError
    }

    /// Al entrar a «Mis boletos» o abrir un boleto se apaga el punto rosa.
    func marcarVistas() {
        guard ordenes.contains(where: { $0.nueva == true }) else { return }
        for i in ordenes.indices where ordenes[i].nueva == true { ordenes[i].nueva = false }
        persistir()
    }

    // MARK: Total

    static func claveTotal(_ ofertaId: String, _ cantidad: Int) -> String { "\(ofertaId):\(cantidad)" }

    /// El total exacto de la API para esa cantidad, si ya se calculó alguna vez.
    func totalExacto(_ oferta: Oferta?, _ cantidad: Int) -> TotalCarrito? {
        guard let oferta else { return nil }
        return totales[Self.claveTotal(oferta.id, cantidad)]
    }

    /// Pide el total real. Lo llama Comprar con un freno de 300 ms (`.task(id:)` cancela el anterior).
    func calcularTotal(cantidad: Int) async {
        guard let evento = carga.evento, let oferta = evento.ofertas.first(where: \.disponible) else { return }
        if totalDemo {
            totales[Self.claveTotal(oferta.id, cantidad)] = Self.totalMuestra(precio: oferta.precio, cantidad: cantidad)
            return
        }
        totalCargando = true
        defer { totalCargando = false }
        guard let t = try? await api.calcularTotal(eventId: evento.id, ofertaId: oferta.id, cantidad: cantidad),
              !Task.isCancelled else { return }
        totales[Self.claveTotal(oferta.id, cantidad)] = t
    }

    /// Cargo por servicio de 10 % e IVA del 16 % sobre el cargo: solo para la captura `comprar-desglose`.
    private static func totalMuestra(precio: Double, cantidad: Int) -> TotalCarrito {
        let subtotal = precio * Double(cantidad)
        let cargos = (subtotal * 0.10 * 100).rounded() / 100
        let iva = (cargos * 0.16 * 100).rounded() / 100
        return TotalCarrito(subtotal: Monto(subtotal), fees: Monto(cargos), taxes: Monto(iva),
                            total: Monto(subtotal + cargos + iva), discount: nil)
    }

    // MARK: Compra

    func comprar(cantidad: Int, nombre: String, correo: String) async {
        guard let evento = carga.evento, let oferta = evento.ofertas.first(where: \.disponible), compra != .apartando else { return }
        compra = .apartando
        let mostrado = totalExacto(oferta, cantidad)?.total.valor ?? oferta.precio * Double(cantidad)
        let sesion = UUID().uuidString
        var apartados: [String] = []
        do {
            apartados = try await api.apartar(eventId: evento.id, ofertaId: oferta.id, cantidad: cantidad, sesion: sesion,
                                              paseFila: paseFila(evento.id))
            let orden = try await api.crearOrden(eventId: evento.id, ofertaId: oferta.id, apartados: apartados, nombre: nombre, correo: correo, llave: UUID().uuidString)
            guardar(OrdenGuardada(host: catalogo.host, publicId: orden.publicId, token: orden.token, titulo: evento.title,
                                  estado: "PENDING", codigos: [], guardadaEn: .now, urlPago: orden.urlPago?.absoluteString))
            if let cobrado = orden.total, abs(cobrado - mostrado) > 0.01 {
                compra = .totalCambio(publicId: orden.publicId, url: orden.urlPago, total: cobrado, apartados: apartados, sesion: sesion)
                return
            }
            if let url = orden.urlPago {
                compra = .enPago(publicId: orden.publicId, url: url)
            } else {
                await revisar(orden.publicId)
            }
        } catch let e as ApiError where ["QUEUE_REQUIRED", "QUEUE_PASS_EXPIRED", "QUEUE_PASS_USED"].contains(e.codigo ?? "") {
            // Fila encendida (aunque `queueEnabled` viniera falso en caché) o turno vencido: a la fila, sin error.
            if e.codigo == "QUEUE_REQUIRED" {
                fila = .fuera
            } else {
                olvidarTurno(evento.id)
                fila = .vencida
            }
            compra = .quieta
            filaPendiente = true
        } catch {
            if !apartados.isEmpty { await api.liberar(apartados, sesion: sesion) }
            compra = .fallo((error as? ApiError)?.mensaje ?? "No pudimos apartar tus accesos.")
        }
    }

    /// «Pagar $X» en la hoja «El total cambió».
    func aceptarTotalNuevo() async {
        guard case let .totalCambio(id, url, _, _, _) = compra else { return }
        if let url {
            compra = .enPago(publicId: id, url: url)
        } else {
            await revisar(id)
        }
    }

    /// «Cancelar» en la hoja «El total cambió»: libera los apartados y quita la orden sin pagar.
    func cancelarTotalNuevo() async {
        guard case let .totalCambio(id, _, _, apartados, sesion) = compra else { return }
        compra = .quieta
        quitar(id)
        await api.liberar(apartados, sesion: sesion)
    }

    /// Al volver del cobro: consulta el estado unas veces antes de darlo por pendiente.
    func revisar(_ publicId: String) async {
        compra = .revisando(publicId)
        for intento in 0..<6 {
            if let estado = try? await api.estadoOrden(publicId) {
                if estado.pagada {
                    actualizar(publicId) { $0.estado = estado.status; $0.nueva = true; $0.urlPago = nil }
                    await sincronizar(publicId, forzar: true)
                    compra = .lista(publicId)
                    return
                }
                if estado.cancelada {
                    actualizar(publicId) { $0.estado = estado.status; $0.urlPago = nil }
                    // El recibo dice si el pago llegó sin lugar (`posOps.paidUnfulfilled`): esa orden no se quita.
                    await sincronizar(publicId, forzar: true)
                    if ordenes.first(where: { $0.publicId == publicId })?.situacion() == .atencion {
                        compra = .fallo("Tu pago llegó cuando ya no había lugar. Te contactaremos para devolverlo; la compra queda en Mis boletos.")
                    } else {
                        quitar(publicId)
                        compra = .fallo("El pago no se completó. No se hizo ningún cargo; puedes intentarlo de nuevo.")
                    }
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
        if let i = ordenes.firstIndex(where: { $0.publicId == id }) {
            // El enlace del correo reactiva una orden con la llave vencida.
            ordenes[i].token = enlace.token
            ordenes[i].enlaceVencido = nil
            persistir()
        } else {
            guardar(OrdenGuardada(host: enlace.host, publicId: id, token: enlace.token, titulo: nombreEvento, estado: "PENDING", codigos: [], guardadaEn: .now))
        }
        Task { await sincronizar(id, forzar: true) }
        return id
    }

    func quitar(_ publicId: String) {
        ordenes.removeAll { $0.publicId == publicId }
        persistir()
    }

    private func guardar(_ o: OrdenGuardada) {
        ordenes.removeAll { $0.publicId == o.publicId }
        ordenes.insert(o, at: 0)
        persistir()
    }

    /// Cambia una orden en su lugar (sin reordenar la cartera) y la escribe al disco.
    private func actualizar(_ publicId: String, _ cambio: (inout OrdenGuardada) -> Void) {
        guard let i = ordenes.firstIndex(where: { $0.publicId == publicId }) else { return }
        cambio(&ordenes[i])
        persistir()
    }

    private func persistir() {
        guard escribirCartera else { return }
        cartera.escribir(ordenes)
    }

    // MARK: Aviso de apertura

    /// Programa los tres avisos. `false` si el comprador negó el permiso (la vista abre el calendario de respaldo).
    func activarAviso() async -> Bool {
        let apertura = aperturaVenta
        guard await Avisos.activar(apertura: apertura, evento: nombreEvento) else { return false }
        UserDefaults.standard.set(apertura.timeIntervalSince1970, forKey: "avisoApertura")
        avisoActivo = true
        return true
    }

    func desactivarAviso() {
        Avisos.cancelar()
        UserDefaults.standard.removeObject(forKey: "avisoApertura")
        avisoActivo = false
    }

    /// En cada carga: si la venta ya abrió se cancelan los avisos; si la API movió la apertura, se reprograman.
    private func revisarAvisos(_ evento: Evento) async {
        guard avisoActivo, escribirCartera else { return }
        if evento.puedeComprar {
            desactivarAviso()
            return
        }
        guard let apertura = evento.salesStartAt else { return }
        let guardada = UserDefaults.standard.double(forKey: "avisoApertura")
        if abs(guardada - apertura.timeIntervalSince1970) > 1 {
            await Avisos.programar(apertura: apertura, evento: nombreEvento)
            UserDefaults.standard.set(apertura.timeIntervalSince1970, forKey: "avisoApertura")
        }
    }
}
