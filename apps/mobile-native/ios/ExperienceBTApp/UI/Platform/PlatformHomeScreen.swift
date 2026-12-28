import SwiftUI

struct PlatformHomeUiState: Sendable {
    var loading = true
    var refreshing = false
    var overview: PlatformOverview?
    var overviewError: String?
    var overviewNeedsClient = false
    var executive: ExecutiveMetrics?
    var executiveError: String?
    var executiveNeedsClient = false
    var alerts: [PlatformAlert] = []
    var alertsError: String?
    /// Lo cobrado cada día del mes y en qué quedaron las compras. Si no llegan, su parte no se pinta.
    var dias: [EbtPunto] = []
    var compras: ResumenCompras?
    var porDevolver: [PorDevolver] = []

    var anyData: Bool { overview != nil || executive != nil || !alerts.isEmpty }
}

/// Tablero de entrada. Tres fuentes independientes (resumen del cliente, resumen
/// ejecutivo y alertas) que se piden a la vez y fallan por separado: que la API
/// niegue una no puede dejar la pantalla en blanco.
final class PlatformHomeViewModel: ObservableObject {

    @Published private(set) var state = PlatformHomeUiState()

    private let repository = PlatformRepository()
    private var loadedScope: String?
    private var started = false

    @MainActor
    func load(organizationId: String?, force: Bool = false) async {
        if started && loadedScope == organizationId && !force { return }
        started = true
        loadedScope = organizationId
        state.loading = !state.anyData
        state.refreshing = state.anyData

        // Las tres a la vez; cada una puede fallar sin tirar a las demás.
        let api = repository
        async let resumen = Self.probar { try await api.overview(organizationId: organizationId) }
        async let mes = Self.probar { try await api.executive(organizationId: organizationId) }
        let mesActual = PlatformRepository.inicioDeMes()
        async let dias = try? api.ventaPorDia(organizationId: organizationId, desde: mesActual)
        async let compras = try? api.compras(organizationId: organizationId, desde: mesActual)
        // Es de todos los clientes: con uno elegido no se sabe cuál es suyo.
        async let deudas = organizationId == nil ? (try? api.porDevolver()) : nil
        async let avisos = Self.probar { try await api.alerts(organizationId: organizationId) }

        var next = PlatformHomeUiState(loading: false, refreshing: false)
        switch await resumen {
        case .success(let valor): next.overview = valor
        case .failure(let error):
            next.overviewError = error.toUserMessage()
            next.overviewNeedsClient = needsClient(error)
        }
        switch await mes {
        case .success(let valor): next.executive = valor
        case .failure(let error):
            next.executiveError = error.toUserMessage()
            next.executiveNeedsClient = needsClient(error)
        }
        switch await avisos {
        case .success(let valor): next.alerts = valor
        case .failure(let error): next.alertsError = error.toUserMessage()
        }
        next.dias = await dias ?? []
        next.compras = await compras
        next.porDevolver = await deudas ?? []
        // Mientras llegaba, se eligió otro cliente: esto ya no se enseña.
        guard loadedScope == organizationId else { return }
        state = next
    }

    private static func probar<T: Sendable>(_ pedir: @Sendable () async throws -> T) async -> Result<T, Error> {
        do { return .success(try await pedir()) } catch { return .failure(error) }
    }

    @MainActor
    func refresh() async {
        await load(organizationId: loadedScope, force: true)
    }
}

struct PlatformHomeScreen: View {

    @ObservedObject var viewModel: PlatformHomeViewModel
    let onOpenEvent: (String) -> Void
    let onOpenOrder: (String) -> Void
    let onOpenClients: () -> Void
    /// Un módulo por su clave.
    let onOpenModule: (String) -> Void
    let onNewEvent: () -> Void
    let onExit: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared
    @ObservedObject private var network = NetworkMonitor.shared
    @Environment(\.ancho) private var ancho
    @Environment(\.cuenta) private var cuenta
    @Environment(\.colorScheme) private var tema

    private var altoFicha = AltoFicha()

    /// La portada ya subió: los controles necesitan fondo.
    @State private var sinFoto = false

    init(
        viewModel: PlatformHomeViewModel, onOpenEvent: @escaping (String) -> Void, onOpenOrder: @escaping (String) -> Void, onOpenClients: @escaping () -> Void,
        onOpenModule: @escaping (String) -> Void, onNewEvent: @escaping () -> Void, onExit: @escaping () -> Void
    ) {
        self.viewModel = viewModel
        self.onOpenEvent = onOpenEvent
        self.onOpenOrder = onOpenOrder
        self.onOpenClients = onOpenClients
        self.onOpenModule = onOpenModule
        self.onNewEvent = onNewEvent
        self.onExit = onExit
    }

    private var state: PlatformHomeUiState { viewModel.state }
    private var events: [EventCard] { auth.bootstrap?.events ?? [] }
    private var hitos: [HitoEvento] { HitoEvento.proximos(events, organizationId: scope.selected) }

    var body: some View {
        Group {
            if ancho.grande { tablero } else { telefono }
        }
        .task(id: scope.selected) { await viewModel.load(organizationId: scope.selected) }
    }

    // MARK: Teléfono

    private var telefono: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                portada
                    .background {
                        GeometryReader { geo in
                            Color.clear.onChange(of: geo.frame(in: .global).minY < -56) { _, subio in sinFoto = subio }
                        }
                    }
                VStack(alignment: .leading, spacing: 18) {
                    aviso
                    accesos
                    venta
                    porAtender
                    loQueSigue
                }
                .padding(.top, 20)
                .padding(.bottom, 32)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(EbtColors.ink, in: UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous))
                .padding(.top, -24)
            }
        }
        .ignoresSafeArea(edges: .top)
        .refreshable { await viewModel.refresh() }
        .overlay(alignment: .top) { controles }
        // En claro, la hora iría en negro sobre la foto.
        .statusBarHidden(tema == .light && !sinFoto)
    }

    @ViewBuilder
    private var portada: some View {
        if let hito = hitos.first {
            PortadaHito(hito: hito) { onOpenEvent(hito.evento.id) }
        } else {
            sinEventos.frame(minHeight: 340, alignment: .bottomLeading).background(EbtColors.cta)
        }
    }

    private var sinEventos: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(events.isEmpty ? "Tu primer evento\nempieza aquí" : "Nada en puerta").font(EbtTipo.pantalla)
            Text("Sube el cartel y la IA llena los datos.").font(.subheadline)
            Button(action: onNewEvent) {
                Text("Nuevo evento")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Color.black)
                    .padding(.horizontal, 22)
                    .frame(minHeight: 48)
                    .background(Color.white, in: Capsule())
            }
            .buttonStyle(.plain)
            .padding(.top, 6)
        }
        .foregroundStyle(.white)
        .padding(20)
        .padding(.bottom, 26)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var controles: some View {
        HStack(spacing: 8) {
            PildoraCliente(sobreFoto: !sinFoto, lado: .leading)
            Spacer(minLength: 0)
            circulo("Mis eventos", accion: onExit) {
                Image(systemName: "ticket").font(.system(size: 17, weight: .semibold))
            }
            if let cuenta {
                circulo("Tu cuenta", accion: cuenta.abrir) {
                    Text(cuenta.iniciales).font(.subheadline.weight(.semibold))
                }
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 6)
        .background { if sinFoto { EbtColors.ink.ignoresSafeArea(edges: .top) } }
        .overlay(alignment: .bottom) { if sinFoto { EbtDivider() } }
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }

    private func circulo<Icono: View>(_ nombre: String, accion: @escaping () -> Void, @ViewBuilder icono: () -> Icono) -> some View {
        Button(action: accion) {
            icono()
                .foregroundStyle(sinFoto ? EbtColors.paper : Color.white)
                .frame(width: 44, height: 44)
                .background(sinFoto ? EbtColors.surfaceHigh : Color.black.opacity(0.5), in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(nombre)
    }

    // MARK: iPad

    private var tablero: some View {
        ScrollView {
            EbtTablero(espacio: 18) {
                HStack {
                    PildoraCliente(lado: .leading)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, EbtDimens.gutter)
                aviso
                Group {
                    if let hito = hitos.first {
                        PortadaHito(hito: hito, arriba: 60) { onOpenEvent(hito.evento.id) }
                    } else {
                        sinEventos.background(EbtColors.cta)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                .padding(.horizontal, EbtDimens.gutter)
                .celda()
                VStack(alignment: .leading, spacing: 18) {
                    accesos
                    venta
                    porAtender
                    loQueSigue
                }
                .celda()
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.refresh() }
    }

    // MARK: Piezas

    @ViewBuilder
    private var aviso: some View {
        if !network.isOnline {
            EbtSyncBar("Sin conexión. Estás viendo la última carga.", tone: .warning) {
                Task { await viewModel.refresh() }
            }
        }
    }

    private var accesos: some View {
        HStack(alignment: .top, spacing: 4) {
            EbtLanzador(nombre: "Ventas", icono: "mod-ventas") { onOpenModule("orders") }
            EbtLanzador(nombre: "Reportes", icono: "mod-reportes") { onOpenModule("reports") }
            EbtLanzador(nombre: "Contabilidad", icono: "mod-pago") { onOpenModule("accounting") }
            EbtLanzador(nombre: "Nuevo evento", icono: "mod-calendario", abrir: onNewEvent)
        }
        .padding(.horizontal, EbtDimens.gapSmall)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    @ViewBuilder
    private var venta: some View {
        if let mes = state.executive, let cobrado = mes.revenue {
            Button { onOpenModule("reports") } label: {
                TarjetaVenta(
                    titulo: "Cobrado en \(EbtFormat.mes())",
                    cifra: EbtFormat.moneyCorto(cobrado),
                    fuerte: mes.ticketsSold.map { $0 == 1 ? "1 boleto" : "\(EbtFormat.int($0)) boletos" },
                    suave: hoy.map { "Hoy \(EbtFormat.moneyCorto($0))" },
                    puntos: state.dias
                )
            }
            .buttonStyle(.plain)
            .padding(.horizontal, EbtDimens.gutter)
        } else if state.loading {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(EbtColors.surfaceHigh)
                .frame(height: 146)
                .padding(.horizontal, EbtDimens.gutter)
                .accessibilityLabel("Cargando la venta")
        } else if let error = state.executiveError {
            VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                Text(error).font(.footnote).foregroundStyle(EbtColors.muted)
                EbtSecondaryButton("Reintentar") { Task { await viewModel.refresh() } }
                if state.executiveNeedsClient { EbtTextButton("Elegir cliente", action: onOpenClients) }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private var hoy: Double? { state.overview?.revenueToday ?? state.dias.last?.valor }

    // MARK: Por atender

    private struct Pendiente: Identifiable {
        let id: String
        let icono: String
        let tono: EbtTone
        let titulo: String
        let linea: String?
        let accion: (() -> Void)?
    }

    private var pendientes: [Pendiente] {
        var lista: [Pendiente] = state.porDevolver.map { deuda in
            Pendiente(id: deuda.id, icono: "arrow.uturn.backward", tono: deuda.urgente ? .danger : .warning, titulo: deuda.titulo, linea: deuda.linea) {
                if let orden = deuda.orden {
                    onOpenOrder(orden)
                } else if let evento = deuda.evento {
                    onOpenEvent(evento)
                } else {
                    onOpenModule("orders")
                }
            }
        }
        lista += state.alerts.prefix(3).map { alerta -> Pendiente in
            // La alerta trae el nombre del evento (con su cliente o su zona), no su id: se abre solo si no hay duda de cuál es.
            let suyos = events.filter { !$0.title.isEmpty && (alerta.entityLabel ?? "").contains($0.title) }
            let abrir: (() -> Void)? = suyos.count == 1 ? { onOpenEvent(suyos[0].id) } : nil
            return Pendiente(
                id: alerta.id, icono: "exclamationmark.triangle", tono: severityTone(alerta.severity), titulo: alerta.title,
                linea: [alerta.entityLabel, alerta.suggestedAction ?? alerta.explanation].joinedNonEmpty(), accion: abrir
            )
        }
        if let flags = state.overview?.fraudFlags, flags > 0 {
            lista.append(Pendiente(id: "fraude", icono: "shield", tono: .danger, titulo: flags == 1 ? "1 compra sospechosa" : "\(flags) compras sospechosas", linea: "Revísalas en Ventas", accion: { onOpenModule("orders") }))
        }
        if let sin = state.compras?.sinTerminar, sin > 0 {
            lista.append(Pendiente(id: "sin-terminar", icono: "clock", tono: .warning, titulo: sin == 1 ? "1 compra sin terminar" : "\(EbtFormat.int(sin)) compras sin terminar", linea: "Este mes", accion: { onOpenModule("orders") }))
        }
        let borradores = events.filter { $0.status.uppercased() == "DRAFT" && (scope.selected == nil || $0.organization.id == scope.selected) }
        if let primero = borradores.first {
            lista.append(Pendiente(id: "borrador", icono: "pencil", tono: .info, titulo: borradores.count == 1 ? "1 evento en borrador" : "\(borradores.count) eventos en borrador", linea: primero.title, accion: { borradores.count == 1 ? onOpenEvent(primero.id) : onOpenModule("events") }))
        }
        return lista
    }

    @ViewBuilder
    private var porAtender: some View {
        let lista = pendientes
        if !lista.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
                Text("Por atender").font(EbtTipo.modulo).foregroundStyle(EbtColors.paper).padding(.horizontal, EbtDimens.gutter)
                ForEach(lista) { pendiente in
                    if let accion = pendiente.accion {
                        Button(action: accion) { renglon(pendiente) }.buttonStyle(.plain)
                    } else {
                        renglon(pendiente)
                    }
                }
            }
        }
    }

    private func renglon(_ pendiente: Pendiente) -> some View {
        HStack(spacing: EbtDimens.gap) {
            Image(systemName: pendiente.icono)
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(pendiente.tono.fg)
                .frame(width: 44, height: 44)
                .background(pendiente.tono.bg, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text(pendiente.titulo).font(.body.weight(.semibold)).foregroundStyle(EbtColors.paper)
                if let linea = pendiente.linea { Text(linea).font(.footnote).foregroundStyle(EbtColors.muted).lineLimit(2) }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading)
            if pendiente.accion != nil {
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(EbtColors.faint)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 7)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    /// Los demás eventos por fecha, cada uno con su cartel y el color de su cliente.
    @ViewBuilder
    private var loQueSigue: some View {
        let otros = Array(hitos.dropFirst().prefix(8))
        if !otros.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text("Lo que sigue").font(EbtTipo.modulo).foregroundStyle(EbtColors.paper).padding(.horizontal, EbtDimens.gutter)
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 10) {
                        ForEach(otros) { hito in
                            CartelEvento(hito: hito) { onOpenEvent(hito.evento.id) }
                                .frame(width: otros.count == 1 ? 300 : 196, height: altoFicha.valor * 2)
                        }
                    }
                    .padding(.horizontal, EbtDimens.gutter)
                }
                .frame(height: altoFicha.valor * 2)
            }
        }
    }
}
