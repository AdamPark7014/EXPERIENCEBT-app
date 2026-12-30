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

/// `buscar` y `cuenta` solo están en la app ExperienceBT; `comprar` e `info`, en las de un solo cliente.
enum Pestana: Hashable { case inicio, buscar, comprar, cartera, guardados, info, cuenta }

/// Inicio de un evento (la Feria) o cartelera de varios (ronda 9 §1.3).
enum ModoInicio: String { case evento, cartelera }

/// Pantallas que se apilan sobre el Inicio (`NavigationStack`).
enum Ruta: Hashable {
    case evento(host: String, slug: String)
    /// Comprar del evento que está en `carga` (modo cartelera: no hay pestaña Comprar).
    case comprar
    /// «Tu día» del evento abierto (app ExperienceBT).
    case dia
}

/// Selección de la compra: cantidad por oferta (`ofertaId → n`).
typealias Seleccion = [String: Int]

@MainActor
@Observable
final class Modelo {
    private let cartera = Cartera()

    // MARK: Cliente (ronda 9)

    /// La app ExperienceBT, con los eventos de todos los clientes; `false` en una app de marca blanca.
    let plataforma: Bool
    /// Marca, ficha IA y datos del cliente de esta build (cache o copia empaquetada). En la app ExperienceBT, los del
    /// cliente del último evento abierto: el casco no los usa, solo lo que va dentro del evento.
    var cliente: ConfigCliente
    /// Clientes ya leídos, por host (app ExperienceBT).
    @ObservationIgnored var clientes: [String: ConfigCliente] = [:]
    /// Filtro de Buscar: una categoría, `Modelo.guardados` o nada.
    var filtroBuscar: String?
    /// Lo asignado a una cuenta de trabajo.
    var trabajo: Trabajo?
    /// Una cuenta del equipo mirando la cartelera y sus boletos. No se guarda: al abrir la app manda su trabajo.
    var verComoPublico = false
    /// Se ven los módulos del puesto en lugar de la app del comprador.
    var enTrabajo: Bool { plataforma && !verComoPublico && cuenta?.puesto.trabaja == true }
    var modoInicio: ModoInicio = .evento
    var cartelera: EstadoCartelera = .cargando
    /// Host del evento que está en `carga` (la compra, el apartado, la orden y la fila van por ese host).
    var hostCompra: String
    var rutas: [Ruta] = [] {
        didSet { if plataforma { alinearCliente() } }
    }
    /// Cartelera: «Esta semana», chips de categoría (solo las que tienen eventos) y paginación por `cursor`.
    var semana: [Evento] = []
    var categorias: [Facetas.Categoria] = []
    var categoria = "ALL"
    var hayMasEventos = false
    var cargandoMas = false
    /// Campos por boleto de cada evento (`GET /discovery/checkout-fields/:slug`), por `eventId`.
    var campos: [String: CamposCompra] = [:]
    @ObservationIgnored var refrescandoCliente = false
    /// Detalles ya vistos (`host|slug`): al volver a un evento se pinta sin esperar.
    @ObservationIgnored var detalles: [String: Evento] = [:]
    @ObservationIgnored var pidiendoDetalle: [String: Task<Evento, Error>] = [:]
    /// Capturas: cliente de muestra sin red (`-cliente demo`, `-inicio cartelera`).
    @ObservationIgnored var demoCliente = false

    var api: Api { Api(host: hostCompra) }
    func apiDe(_ host: String) -> Api { Api(host: host) }

    var carga: Carga = .cargando
    var compra: Compra = .quieta
    /// Ya había una compra sin pagar con estos boletos: lo que dijo la API, para terminarla en vez de hacer otra.
    var compraPendiente: String?
    var ordenes: [OrdenGuardada] = []
    var pestana: Pestana = .inicio {
        // Ir a una pestaña cierra el evento que estuviera abierto encima.
        didSet { if plataforma, !rutas.isEmpty { rutas = [] } }
    }
    var boletoAbierto: String?
    /// Recibo abierto desde la cartera (desde el boleto abierto, lo presenta el propio boleto).
    var detalleAbierto: String?
    /// Hoja «Agregar / Recuperar mis boletos».
    var recuperarAbierto = false
    /// Lo que sigue cuando termine de cerrarse el boleto o el detalle de la compra (dos hojas no se presentan a la vez).
    @ObservationIgnored var alCerrar: (() -> Void)?

    func seguirTrasCerrar() {
        let paso = alCerrar
        alCerrar = nil
        paso?()
    }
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

    /// Totales ya calculados por selección («oferta:cantidad,…»): el último válido se reusa sin señal.
    var totales: [String: TotalCarrito] = [:]
    var totalCargando = false

    // MARK: Apartado y códigos (ronda 9, Ola 2 §2.3 y §2.4)

    /// Boletos apartados de la compra en curso, con su vencimiento (`expiresAt`). Se sueltan al salir de la compra.
    var apartado: Apartado?
    /// El apartado venció con la hoja de datos abierta: «Se liberaron tus boletos».
    var apartadoVencido = false
    /// Código de preventa (`saleCode` al apartar) cuando la venta lo pide.
    var codigoPreventa = ""
    /// Código de promoción aplicado (`promotionCode` en el total y en la orden).
    var codigoPromo = ""
    /// Error del código, bajo su campo («El código no es válido para esta preventa.»).
    var errorCodigo: String?
    /// Ofertas de zonas con butacas numeradas (mapa del evento): se apartan con «Mejores lugares disponibles».
    var ofertasSentadas: Set<String> = []
    /// El mapa del evento tal cual llegó: lo pinta el recinto 3D y de ahí salen las butacas.
    @ObservationIgnored var mapaCrudo: Data?
    /// Lugares que la persona eligió en el plano, por oferta. Solo cuentan si son tantos como sus boletos.
    var butacas: [String: [Butaca]] = [:]
    /// Veces que alguien ganó un lugar elegido: se vuelve a leer la disponibilidad.
    var lugaresPerdidos = 0

    // MARK: Guardados (ronda 9, Ola 2 §2.6)

    /// Eventos guardados en este teléfono (`host|slug`).
    var favoritos: Set<String> = Favoritos.leer()
    /// Cartelera filtrada a «Guardados».
    var soloGuardados = false

    /// Lo elegido y el paso de la compra en curso.
    let flujo = FlujoCompra()

    /// Esperan la apertura (o el cierre) de la venta del evento abierto y de la cartelera (`VigiaVenta`).
    @ObservationIgnored var vigia: Task<Void, Never>?
    @ObservationIgnored var vigiaCartelera: Task<Void, Never>?
    @ObservationIgnored var eventoVistoEn: ContinuousClock.Instant?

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
    @ObservationIgnored var escribirCartera = true

    // MARK: Cuenta entre teléfonos (ola 3 §3.1)

    /// Sesión abierta (correo y nombre), o nil. Comprar no la necesita.
    var cuenta: Sesion? = BovedaSesion.leer()
    var cuentaAbierta = false
    var sincronizandoCuenta = false
    /// Capturas con sesión de muestra: no se toca la red ni el llavero.
    @ObservationIgnored var cuentaDemo = false
    /// Boletos enviados y recibidos por esta cuenta.
    var buzon = BuzonTransferencias()
    @ObservationIgnored var accesoCuenta: (token: String, vence: Date)?
    @ObservationIgnored var ultimaSincroniaCuenta: Date?
    @ObservationIgnored var renovandoSesion: Task<String?, Never>?

    /// Punto rosa de «Mis boletos»: hay un boleto pagado que el comprador aún no abre.
    var hayNuevo: Bool { ordenes.contains { $0.pagada && $0.nueva == true } }
    /// Órdenes pagadas de eventos que no han pasado, para la tarjeta «Tu acceso» del Inicio.
    var pagadas: [OrdenGuardada] { ordenes.filter { $0.pagada && !$0.pasada() } }
    /// Fecha de apertura de la venta del evento en compra: la de la API, o la de la build si aún no carga.
    var aperturaVenta: Date {
        if let e = carga.evento {
            if let d = e.salesStartAt ?? e.sale?.nextChangeAt ?? e.sale?.countdownTo { return d }
        }
        return presentacion.apertura ?? .now.addingTimeInterval(24 * 3600)
    }
    var nombreEvento: String { presentacion.titulo }

    init() {
        var general = Build.marketplace
        var host = Build.hostFijo
        #if DEBUG
        // Capturas de la app de un cliente desde esta misma build: `-cliente feria` o `-cliente demo`.
        if general, UserDefaults.standard.string(forKey: "cliente") != nil {
            general = false
            host = Catalogo.hostFeria
        }
        #endif
        plataforma = general
        cliente = general ? Self.configPlataforma : RepositorioCliente.local(host)
        hostCompra = host
        ordenes = cartera.leer()
        avisoActivo = !general && UserDefaults.standard.double(forKey: "avisoApertura") > 0
        if general {
            modoInicio = .cartelera
        } else if let guardado = UserDefaults.standard.string(forKey: "inicio.\(host)"), let modo = ModoInicio(rawValue: guardado) {
            modoInicio = modo
        }
        if let forzado = cliente.inicioForzado { modoInicio = ModoInicio(rawValue: forzado) ?? .evento }
        #if DEBUG
        assert(QrDinamico.autoprueba(), "La receta del QR dinámico no coincide con la del servidor")
        assert(MarcaCliente.autoprueba(), "El contraste automático de la marca no coincide con el de la web")
        assert(EncuadreImagen.autoprueba(), "El encuadre de las imágenes no coincide con el de la web")
        let d = UserDefaults.standard
        // Cliente de muestra (marca y eventos falsos, sin red): `-cliente demo [-marca amarilla|negra|roja]`,
        // `-inicio cartelera` (varios eventos) y `-evento <slug>` (detalle abierto).
        if general, ProcessInfo.processInfo.arguments.contains("-demo") {
            prepararPlataformaDemo(d)
            return
        }
        prepararClienteDemo(d)
        if ProcessInfo.processInfo.arguments.contains("-demo"), !d.bool(forKey: "vacio") {
            sembrarDemo()
        }
        // Capturas en CI: `-pestana comprar|cartera|info` y `-boleto YES` (argumentos de lanzamiento = UserDefaults).
        switch d.string(forKey: "pestana") {
        case "comprar": pestana = modoInicio == .cartelera ? .inicio : .comprar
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
            guardar(OrdenGuardada(host: Catalogo.hostFeria, publicId: id, token: "", titulo: "Feria de Puebla 2027",
                                  estado: "COMPLETED", codigos: [], guardadaEn: .now, pases: pases))
        }
    }

    /// Recibo de muestra (folio y montos de ejemplo, sin datos reales).
    static func detalleDemo(_ publicId: String, estado: String, total: Double) -> DetalleOrden {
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
        case "asistente":
            pestana = .info
        case "cuenta", "cuenta-correo":
            pestana = .cartera
            cuentaAbierta = true
        case "cuenta-sesion", "transferir-sesion":
            // Cuenta de muestra, sin red ni llavero.
            cuentaDemo = true
            cuenta = Sesion(correo: "prueba@ejemplo.com", nombre: "Persona de Prueba", refresh: "demo", verificada: true, conClave: true)
            buzon = BuzonTransferencias(
                enviadas: [Transferencia(id: "d1", ticketId: "demo-tk-4n7xw1", correo: "ana@ejemplo.com", codigo: nil, estado: "PENDING",
                                         evento: "Feria de Puebla 2027", lugar: nil, vence: nil)],
                recibidas: [Transferencia(id: "d2", ticketId: "demo-recibido", correo: "prueba@ejemplo.com", codigo: "TRF-0000000000000000",
                                          estado: "PENDING", evento: "Gala de Primavera", lugar: "VIP · Fila A · Asiento 4", vence: nil)])
            pestana = .cartera
            if pantalla == "cuenta-sesion" { cuentaAbierta = true }
        case "aviso-activo":
            pestana = .inicio
            avisoActivo = true
        case "orden-fallida":
            let id = "EBT-F4L1D0"
            ordenes.insert(OrdenGuardada(host: Catalogo.hostFeria, publicId: id, token: "", titulo: "Feria de Puebla 2027",
                                         estado: "FAILED", codigos: [], guardadaEn: .now.addingTimeInterval(-3600)), at: 0)
            pestana = .cartera
            boletoAbierto = id
        case "orden-reembolsada":
            let id = "EBT-R3MB0L"
            ordenes.insert(OrdenGuardada(host: Catalogo.hostFeria, publicId: id, token: "", titulo: "Feria de Puebla 2027",
                                         estado: "REFUNDED", codigos: [], guardadaEn: .now.addingTimeInterval(-86_400)), at: 0)
            pestana = .cartera
            boletoAbierto = id
        case "orden-cancelada", "orden-movida":
            // La de muestra, con sus pases, y el evento cancelado o con otra fecha.
            if let i = ordenes.firstIndex(where: \.pagada) {
                ordenes[i].eventoEstado = pantalla == "orden-cancelada" ? "CANCELLED" : "RESCHEDULED"
                ordenes[i].detalle = Self.detalleDemo(ordenes[i].publicId, estado: "COMPLETED", total: 127.6)
                ordenes[i].inicia = ordenes[i].detalle?.event?.startsAt
                ordenes[i].termina = ordenes[i].detalle?.event?.endsAt
                pestana = .cartera
                boletoAbierto = ordenes[i].publicId
            }
        case "comprar-desglose":
            pestana = .comprar
            totalDemo = true
        default:
            // `comprar-evento` y demás pantallas del cliente de muestra: tampoco escriben (lo decide `demoCliente`).
            escribirCartera = !demoCliente
        }
    }
    #endif

    /// Capturas: el desglose de muestra (cargo e IVA) en lugar del total de la API, que hoy no tiene cargos.
    @ObservationIgnored var totalDemo = false

    /// Al abrir y al jalar para actualizar: marca y ficha del cliente, cartelera, el evento principal y la cartera.
    func recargar() async {
        await refrescarCliente(forzar: true)
        await cargarCartelera()
        await cargarPrincipal()
        await sincronizarTodo()
        await sincronizarCuenta()
    }

    /// De vuelta a primer plano: pases frescos y, si la copia del cliente tiene más de 30 min, su marca y ficha.
    func alVolverAPrimerPlano() async {
        // La espera pudo quedarse a medias: se retoma, y si la copia ya tiene un minuto se pregunta de una vez.
        vigilarVenta(ya: eventoVistoEn.map { $0.duration(to: .now) > .seconds(60) } ?? true)
        vigilarCartelera()
        if plataforma {
            if carteleraVencida { await cargarCartelera() }
            if !esPlataforma(cliente) { await bajarCliente(cliente.host, primerPlano: true) }
        } else if RepositorioCliente.vencida(cliente, primerPlano: true) {
            await refrescarCliente(forzar: false)
        }
        await sincronizarTodo()
        if let u = ultimaSincroniaCuenta, Date.now.timeIntervalSince(u) < 600 { return }
        await sincronizarCuenta()
    }

    /// El evento principal en `carga` (modo evento y la pestaña Comprar). No pisa una compra de otro evento.
    func cargarPrincipal() async {
        if demoCliente || plataforma { return }
        let slug = cliente.slugPrincipal ?? cartelera.eventos.first?.slug
        // Una compra de otro evento (desde su detalle) no se pisa.
        if let actual = carga.evento, actual.slug != slug { return }
        guard let slug else {
            if carga.evento == nil { carga = .error("Aún no hay eventos a la venta.", sinRed: false) }
            return
        }
        if carga.evento == nil { carga = .cargando }
        let api = self.apiDe(cliente.host)
        do {
            let evento = try await api.cargarEvento(slug)
            let pago = try? await api.configPago(eventId: evento.id)
            hostCompra = cliente.host
            carga = .listo(evento, pago)
            eventoVistoEn = .now
            vigilarVenta()
            await revisarAvisos(evento)
        } catch let e as ApiError {
            if carga.evento == nil { carga = .error(e.sinRed ? "Revisa tu señal e inténtalo de nuevo. Tus boletos guardados siguen abriendo." : e.mensaje, sinRed: e.sinRed) }
        } catch {
            if carga.evento == nil { carga = .error("Intenta de nuevo en un momento.", sinRed: false) }
        }
    }

    /// Pone un evento (del detalle) en `carga` para comprarlo: su host, su pasarela y su total.
    func prepararCompra(_ evento: Evento, host: String) async {
        let mismo = carga.evento?.id == evento.id && hostCompra == host
        if !mismo {
            // Otro evento: totales, lugares, códigos y apartado de cero.
            totales = [:]
            fila = .fuera
            butacas = [:]
            flujo.vaciar()
            reiniciarCodigos()
            Task { await soltarApartado() }
        }
        hostCompra = host
        carga = .listo(evento, mismo ? pagoActual : nil)
        if plataforma { revisarAvisoEvento() }
        #if DEBUG
        if demoCliente {
            carga = .listo(evento, Self.pagoDemo)
            return
        }
        #endif
        let pago = try? await apiDe(host).configPago(eventId: evento.id)
        guard carga.evento?.id == evento.id, hostCompra == host else { return }
        carga = .listo(evento, pago ?? pagoActual)
        eventoVistoEn = .now
        vigilarVenta()
    }

    func pagoOPedirlo(_ evento: Evento, host: String) async -> ConfigPago? {
        if let pagoActual { return pagoActual }
        return try? await apiDe(host).configPago(eventId: evento.id)
    }

    private var pagoActual: ConfigPago? { if case let .listo(_, p) = carga { return p }; return nil }

    /// Campos por boleto del evento en compra (una vez por evento; sin red, la compra sigue sin ellos).
    func cargarCampos() async {
        guard let e = carga.evento, campos[e.id] == nil, !demoCliente else { return }
        if let c = try? await api.camposCompra(e.slug) { campos[e.id] = c }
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
    /// («Reintentar»). Cada orden se pide a **su** host.
    func sincronizar(_ publicId: String, forzar: Bool = false) async {
        guard let o = ordenes.first(where: { $0.publicId == publicId }), !o.token.isEmpty,
              !pasesEnCurso.contains(publicId) else { return }
        if !forzar, let ultima = ultimaSincronizacion[publicId], Date.now.timeIntervalSince(ultima) < 20 { return }
        ultimaSincronizacion[publicId] = .now
        pasesEnCurso.insert(publicId)
        defer { pasesEnCurso.remove(publicId) }

        let api = self.apiDe(o.host)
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
                if let i = d.event?.startsAt { orden.inicia = i }
                if let f = d.event?.endsAt { orden.termina = f }
                if let e = d.event?.status { orden.eventoEstado = e }
                if let z = d.event?.timezone, !z.isEmpty { orden.zona = z }
                if orden.sede == nil, let s = d.event?.venue?.name, !s.isEmpty { orden.sede = s }
                if d.status != "PENDING" { orden.urlPago = nil } else if let liga = d.urlPago { orden.urlPago = liga }
                orden.detalle?.pendingPayment = nil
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

    /// «oferta:cantidad» ordenado, sin las ofertas en cero.
    static func claveTotal(_ seleccion: Seleccion) -> String {
        seleccion.filter { $0.value > 0 }.sorted { $0.key < $1.key }.map { "\($0.key):\($0.value)" }.joined(separator: ",")
    }

    /// El total exacto de la API para esa selección, si ya se calculó alguna vez.
    func totalExacto(_ seleccion: Seleccion) -> TotalCarrito? {
        let clave = Self.claveTotal(seleccion)
        return clave.isEmpty ? nil : totales[clave + sufijoPromo]
    }

    /// Pide el total real. Lo llama Comprar con un freno de 300 ms (`.task(id:)` cancela el anterior).
    func calcularTotal(_ seleccion: Seleccion) async {
        guard let evento = carga.evento else { return }
        let lineas = evento.ofertas.compactMap { o -> (ofertaId: String, cantidad: Int)? in
            guard let n = seleccion[o.id], n > 0 else { return nil }
            return (o.id, n)
        }
        guard !lineas.isEmpty else { return }
        let clave = Self.claveTotal(seleccion) + sufijoPromo
        if totalDemo || demoCliente {
            let subtotal = evento.ofertas.reduce(0.0) { $0 + $1.precio * Double(seleccion[$1.id] ?? 0) }
            totales[clave] = Self.totalMuestra(subtotal: subtotal)
            return
        }
        totalCargando = true
        defer { totalCargando = false }
        let promo = codigoPromo.isEmpty ? nil : codigoPromo
        guard let t = try? await api.calcularTotal(eventId: evento.id, lineas: lineas, promo: promo), !Task.isCancelled else { return }
        totales[clave] = t
    }

    /// Cargo por servicio de 10 % e IVA del 16 % sobre el cargo: solo para capturas (`comprar-desglose`, cliente demo).
    static func totalMuestra(subtotal: Double) -> TotalCarrito {
        let cargos = (subtotal * 0.10 * 100).rounded() / 100
        let iva = (cargos * 0.16 * 100).rounded() / 100
        return TotalCarrito(subtotal: Monto(subtotal), fees: Monto(cargos), taxes: Monto(iva),
                            total: Monto(subtotal + cargos + iva), discount: nil)
    }

    // MARK: Compra

    /// Aparta cada oferta elegida (todas por el host del evento), crea la orden con `items[]` y, si el evento lo pide,
    /// `attendees[]` en el orden de los boletos. Si algo falla, libera lo apartado.
    func comprar(seleccion: Seleccion, nombre: String, correo: String, asistentes: [Asistente] = []) async {
        guard let evento = carga.evento, compra != .apartando else { return }
        let elegidas = evento.ofertas.compactMap { o -> (Oferta, Int)? in
            guard let n = seleccion[o.id], n > 0 else { return nil }
            return (o, n)
        }
        guard !elegidas.isEmpty else { return }
        compra = .apartando
        compraPendiente = nil
        let host = hostCompra
        let api = self.apiDe(host)
        let mostrado = totalExacto(seleccion)?.total.valor ?? elegidas.reduce(0.0) { $0 + $1.0.precio * Double($1.1) }
        // El apartado de la hoja de datos (con su reloj) si sigue vigente para esta selección; si no, se aparta aquí.
        let vigente = apartadoVigente(evento: evento, seleccion: seleccion)
        apartado = nil
        let sesion = vigente?.sesion ?? UUID().uuidString
        var apartados: [String] = vigente?.lineas.flatMap(\.apartados) ?? []
        do {
            var lineas: [(ofertaId: String, apartados: [String])] = []
            for l in vigente?.lineas ?? [] { lineas.append((l.ofertaId, l.apartados)) }
            if vigente == nil {
                for (oferta, n) in elegidas {
                    let r = try await api.apartar(eventId: evento.id, ofertaId: oferta.id, cantidad: n, sesion: sesion,
                                                  paseFila: paseFila(evento.id), codigo: codigoParaApartar(evento))
                    apartados += r.ids
                    lineas.append((oferta.id, r.ids))
                }
            }
            let promo = codigoPromo.isEmpty ? nil : codigoPromo
            let orden = try await api.crearOrden(eventId: evento.id, lineas: lineas, nombre: nombre, correo: correo,
                                                 asistentes: asistentes, promo: promo, origen: Origen.de(host: host), llave: UUID().uuidString)
            guardar(nuevaOrden(orden, evento: evento, host: host))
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
            if !apartados.isEmpty { await api.liberar(apartados, sesion: sesion) }
            if e.codigo == "QUEUE_REQUIRED" {
                fila = .fuera
            } else {
                olvidarTurno(evento.id)
                fila = .vencida
            }
            compra = .quieta
            filaPendiente = true
        } catch {
            let e = error as? ApiError
            // La señal se cortó al pagar y la orden sí se había creado: se termina esa, no se cobra dos veces.
            if let otra = e?.pendiente, let d = try? await api.detalleOrden(otra.publicId, token: otra.token), let liga = d.urlPago.flatMap(URL.init(string:)) {
                let total = d.totalAmount?.valor ?? 0
                guardar(nuevaOrden(OrdenCreada(publicId: otra.publicId, token: otra.token, urlPago: liga, total: total), evento: evento, host: host))
                compraPendiente = e?.mensaje
                compra = .totalCambio(publicId: otra.publicId, url: liga, total: total, apartados: apartados, sesion: sesion)
                return
            }
            if vigente != nil, e?.sinApartado != true {
                // Un tropiezo (sin señal, servidor ocupado, un dato mal escrito) no quita los lugares: siguen apartados
                // para intentarlo otra vez. El reloj de la hoja los suelta si se acaba el tiempo.
                apartado = vigente
            } else if !apartados.isEmpty {
                await api.liberar(apartados, sesion: sesion)
            }
            compra = .fallo(mensajeApartado(error, evento: evento))
        }
    }

    /// La orden recién creada, con lo necesario para agruparla y pintarla sin red en la cartera.
    private func nuevaOrden(_ orden: OrdenCreada, evento: Evento, host: String) -> OrdenGuardada {
        var o = OrdenGuardada(host: host, publicId: orden.publicId, token: orden.token, titulo: evento.title,
                              estado: "PENDING", codigos: [], guardadaEn: .now, urlPago: orden.urlPago?.absoluteString)
        o.eventoSlug = evento.slug
        o.inicia = evento.startsAt
        o.termina = evento.endsAt
        o.zona = evento.timezone
        o.sede = evento.venue?.name
        o.imagen = imagenEvento(evento, host: host)
        o.marca = marcaGuardada(host)
        return o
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
        let api = self.apiDe(ordenes.first { $0.publicId == publicId }?.host ?? hostCompra)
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
            let propio = !plataforma && enlace.host.caseInsensitiveCompare(cliente.host) == .orderedSame
            var o = OrdenGuardada(host: enlace.host, publicId: id, token: enlace.token,
                                  titulo: propio ? nombreEvento : "Tu boleto", estado: "PENDING", codigos: [], guardadaEn: .now)
            if propio {
                o.eventoSlug = cliente.slugPrincipal
                o.imagen = presentacion.portada
                o.marca = marcaGuardada(enlace.host)
            }
            guardar(o)
        }
        Task { await sincronizar(id, forzar: true) }
        return id
    }

    func quitar(_ publicId: String) {
        ordenes.removeAll { $0.publicId == publicId }
        persistir()
    }

    func guardar(_ o: OrdenGuardada) {
        ordenes.removeAll { $0.publicId == o.publicId }
        ordenes.insert(o, at: 0)
        persistir()
    }

    /// Cambia una orden en su lugar (sin reordenar la cartera) y la escribe al disco.
    func actualizar(_ publicId: String, _ cambio: (inout OrdenGuardada) -> Void) {
        guard let i = ordenes.firstIndex(where: { $0.publicId == publicId }) else { return }
        cambio(&ordenes[i])
        persistir()
    }

    private func persistir() {
        guard escribirCartera else { return }
        cartera.escribir(ordenes)
    }

    // MARK: Aviso de apertura

    /// Programa los tres avisos del evento en compra. `false` si el comprador negó el permiso (la vista abre el
    /// calendario de respaldo).
    func activarAviso() async -> Bool {
        if plataforma { return await activarAvisoEvento() }
        let apertura = aperturaVenta
        guard await Avisos.activar(apertura: apertura, evento: nombreEventoEnCompra) else { return false }
        UserDefaults.standard.set(apertura.timeIntervalSince1970, forKey: "avisoApertura")
        avisoActivo = true
        return true
    }

    func desactivarAviso() {
        if plataforma {
            if let e = carga.evento, esFavorito(host: hostCompra, slug: e.slug) { alternarFavorito(e, host: hostCompra) }
            return
        }
        Avisos.cancelar()
        UserDefaults.standard.removeObject(forKey: "avisoApertura")
        avisoActivo = false
    }

    /// En cada carga: si la venta ya abrió se cancelan los avisos; si la API movió la apertura, se reprograman.
    func revisarAvisos(_ evento: Evento) async {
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
