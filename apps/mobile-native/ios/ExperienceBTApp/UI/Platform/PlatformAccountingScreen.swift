import SwiftUI

// MARK: - Datos

/// Un evento dentro de la cuenta de su cliente. Sin saldo: los pagos se
/// registran por cliente. Espejo de `PlatformAccountingScreen.kt`.
struct LedgerEvent: Identifiable, Equatable, Sendable {
    let id: String
    let title: String
    let image: String?
    let startsAt: String?
    let orders: Int
    let total: Double
    let margin: Double

    init?(_ row: JsonObject) {
        guard let id = JsonMaps.optionalStr(row, "eventId") else { return nil }
        self.id = id
        title = JsonMaps.optionalStr(row, "title") ?? "Evento"
        image = JsonMaps.optionalStr(row, "image")
        startsAt = JsonMaps.optionalStr(row, "startsAt")
        orders = JsonMaps.int(row, "orders") ?? 0
        total = JsonMaps.num(row, "total") ?? 0
        margin = JsonMaps.num(row, "margin") ?? 0
    }
}

struct LedgerClient: Identifiable, Equatable, Sendable {
    let id: String
    let name: String
    let total: Double
    let margin: Double
    let paid: Double
    let inFlight: Double
    let balance: Double
    let events: [LedgerEvent]

    init?(_ row: JsonObject) {
        guard let id = JsonMaps.optionalStr(row, "organizationId") else { return nil }
        self.id = id
        name = JsonMaps.optionalStr(row, "name") ?? "Cliente"
        total = JsonMaps.num(row, "total") ?? 0
        margin = JsonMaps.num(row, "margin") ?? 0
        paid = JsonMaps.num(row, "paid") ?? 0
        inFlight = JsonMaps.num(row, "inFlight") ?? 0
        balance = JsonMaps.num(row, "balance") ?? 0
        events = JsonMaps.list(row, "events").compactMap(LedgerEvent.init)
    }
}

struct LedgerMove: Identifiable, Equatable, Sendable {
    let id: String
    let buyer: String
    let event: String?
    let client: String?
    let method: String?
    let refunded: Bool
    let total: Double
    let margin: Double
    let createdAt: String?

    init?(_ row: JsonObject) {
        guard let id = JsonMaps.optionalStr(row, "id") else { return nil }
        self.id = id
        buyer = JsonMaps.optionalStr(row, "buyerName") ?? "Sin nombre"
        event = JsonMaps.optionalStr(JsonMaps.object(row, "event"), "title")
        client = JsonMaps.optionalStr(JsonMaps.object(row, "organization"), "name")
        method = JsonMaps.optionalStr(row, "paymentMethod")
        refunded = JsonMaps.optionalStr(row, "status") == "REFUNDED"
        total = JsonMaps.num(row, "total") ?? 0
        margin = (JsonMaps.num(row, "serviceFees") ?? 0) + (JsonMaps.num(row, "commission") ?? 0)
        createdAt = JsonMaps.optionalStr(row, "createdAt")
    }
}

struct LedgerView: Equatable, Sendable {
    let orders: Int
    let collected: Double
    let serviceFees: Double
    let commission: Double
    let margin: Double
    let net: Double
    let owed: Double
    let refunds: Double
    let clients: [LedgerClient]
    let moves: [LedgerMove]

    init(_ body: JsonObject) {
        let totals = JsonMaps.object(body, "totals")
        orders = JsonMaps.int(totals, "orders") ?? 0
        collected = JsonMaps.num(totals, "collected") ?? 0
        serviceFees = JsonMaps.num(totals, "serviceFees") ?? 0
        commission = JsonMaps.num(totals, "commission") ?? 0
        margin = JsonMaps.num(totals, "margin") ?? 0
        net = JsonMaps.num(totals, "net") ?? 0
        owed = JsonMaps.num(totals, "owedToClients") ?? 0
        refunds = JsonMaps.num(totals, "refunds") ?? 0
        clients = JsonMaps.list(body, "clients").compactMap(LedgerClient.init)
        moves = JsonMaps.list(body, "movements").compactMap(LedgerMove.init)
    }
}

/// Qué cuenta se está viendo: todas, la de un cliente o la de uno de sus
/// eventos. `dias` 0 = desde siempre.
private struct LedgerScope: Hashable {
    var clientId: String?
    var clientName: String?
    var eventId: String?
    var eventName: String?
    var dias = 30
}

// MARK: - Pantalla

/// Contabilidad en tres niveles, igual que el panel: todos los clientes con sus
/// eventos, un cliente, o uno de sus eventos. El paso entre niveles vive aquí.
struct PlatformAccountingScreen: View {

    @StateObject private var loader = PlatformLoader<LedgerView>()
    @State private var scope = LedgerScope()
    @State private var todosLosCobros = false

    private static let periodos: [(dias: Int, nombre: String)] = [(7, "7 días"), (30, "30 días"), (90, "90 días"), (0, "Todo")]
    private static let eventosALaVista = 4
    private static let cobrosALaVista = 10

    /// En el teléfono la pantalla lleva su propio marco: una sola flecha, que sube un nivel o sale.
    private let onBack: (() -> Void)?

    init(onBack: (() -> Void)? = nil) { self.onBack = onBack }

    private var titulo: String {
        scope.eventId != nil ? scope.eventName ?? "Evento" : scope.clientId != nil ? scope.clientName ?? "Cliente" : "Contabilidad"
    }

    var body: some View {
        if let onBack {
            EbtModuleScaffold(title: titulo, context: nil, onBack: { if scope.clientId == nil { onBack() } else { subir() } }) { contenido }
        } else {
            contenido
        }
    }

    private var contenido: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            if scope.clientId != nil, onBack == nil { encabezado }
            periodo
            if let data = loader.value {
                ScrollView {
                    EbtTablero(espacio: EbtDimens.gap, separacion: EbtDimens.gap) { cuentas(data) }
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.bottom, 32)
                }
                .refreshable { await reload(clearing: false) }
            } else if let error = loader.error {
                PlatformFailure(error: error, what: "las cuentas", onRetry: { Task { await reload(clearing: true) } })
                Spacer(minLength: 0)
            } else {
                EbtLoading("Cargando cuentas…")
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .task(id: scope) { await reload(clearing: true) }
    }

    private var encabezado: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button(action: subir) {
                HStack(spacing: 6) {
                    Image(systemName: "chevron.left")
                    Text(scope.eventId == nil ? "Todos los clientes" : (scope.clientName ?? "Cliente"))
                }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(EbtColors.muted)
                .frame(minHeight: EbtDimens.touch)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            Text((scope.eventId == nil ? scope.clientName : scope.eventName) ?? "Cuenta")
                .font(EbtTipo.pantalla)
                .foregroundStyle(EbtColors.paper)
                .accessibilityAddTraits(.isHeader)
        }
        .padding(.horizontal, EbtDimens.gutter)
    }

    private var periodo: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: EbtDimens.gapSmall) {
                ForEach(Self.periodos, id: \.dias) { opcion in
                    EbtFilterChip(opcion.nombre, isSelected: scope.dias == opcion.dias) { scope.dias = opcion.dias }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    // MARK: Contenido

    @ViewBuilder
    private func cuentas(_ data: LedgerView) -> some View {
        EbtCifraPrincipal(
            label: "Cobrado",
            value: pesos(data.collected),
            detalle: compras(data.orders),
            datos: [
                EbtDato("Nuestro margen", pesos(data.margin)),
                scope.eventId == nil
                    ? EbtDato("Por liquidar", pesos(data.owed))
                    : EbtDato("Para el cliente", pesos(data.net)),
                EbtDato("Reembolsos", pesos(data.refunds))
            ]
        )
        if scope.clientId == nil {
            EbtEyebrow("Por cliente y evento")
            if data.clients.isEmpty {
                EbtEmpty("Sin ventas todavía", body: "Aquí verás a cada cliente con sus eventos.")
            }
            ForEach(data.clients) { tarjetaCliente($0).celda() }
        } else if scope.eventId == nil, let client = data.clients.first {
            tarjetaEventos(client).celda()
            tarjetaSaldo(client).celda()
        }
        if data.collected > 0 { reparto(data).celda() }
        cobros(data.moves).celda()
    }

    private func tarjetaCliente(_ client: LedgerClient) -> some View {
        EbtCard(padding: 0) {
            VStack(spacing: 0) {
                EbtRow(
                    title: client.name,
                    subtitle: client.balance > 0 ? "Por liquidar \(pesos(client.balance))" : "Sin saldo pendiente",
                    action: { abrir(client) }
                ) { montos(client.total, client.margin) }
                ForEach(client.events.prefix(Self.eventosALaVista)) { event in
                    EbtDivider()
                    filaEvento(event, de: client)
                }
                if client.events.count > Self.eventosALaVista {
                    EbtDivider()
                    verMas("Ver sus \(client.events.count) eventos") { abrir(client) }
                }
            }
        }
    }

    private func tarjetaEventos(_ client: LedgerClient) -> some View {
        EbtCard(padding: 0) {
            VStack(spacing: 0) {
                EbtSectionHeader("Por evento").padding(EbtDimens.gutter)
                if client.events.isEmpty {
                    PlatformCardEmpty("Este cliente todavía no tiene eventos.")
                        .padding([.horizontal, .bottom], EbtDimens.gutter)
                }
                ForEach(client.events) { event in
                    EbtDivider()
                    filaEvento(event, de: client)
                }
            }
        }
    }

    private func tarjetaSaldo(_ client: LedgerClient) -> some View {
        EbtCard {
            EbtSectionHeader("Lo que se le debe", subtitle: "Con todas sus ventas, no solo el periodo")
            PlatformField("Por liquidar", pesos(client.balance))
            PlatformField("Ya pagado", pesos(client.paid))
            PlatformField("En proceso", client.inFlight > 0 ? pesos(client.inFlight) : nil)
        }
    }

    private func reparto(_ data: LedgerView) -> some View {
        EbtCard {
            EbtSectionHeader("A dónde va cada peso")
            EbtBarra(
                nombre: scope.clientId == nil ? "Para los clientes" : "Para el cliente",
                valor: pesos(data.net),
                ratio: data.net / data.collected
            )
            EbtBarra(nombre: "Comisión", valor: pesos(data.commission), ratio: data.commission / data.collected)
            EbtBarra(nombre: "Cargo por servicio", valor: pesos(data.serviceFees), ratio: data.serviceFees / data.collected)
        }
    }

    private func cobros(_ moves: [LedgerMove]) -> some View {
        let visibles = todosLosCobros ? moves : Array(moves.prefix(Self.cobrosALaVista))
        return EbtCard(padding: 0) {
            VStack(spacing: 0) {
                EbtSectionHeader("Cobros", subtitle: "Los más recientes").padding(EbtDimens.gutter)
                if moves.isEmpty {
                    PlatformCardEmpty("No hubo cobros en este periodo.")
                        .padding([.horizontal, .bottom], EbtDimens.gutter)
                }
                ForEach(visibles) { move in
                    EbtDivider()
                    filaCobro(move)
                }
                if visibles.count < moves.count {
                    EbtDivider()
                    verMas("Ver los \(moves.count) cobros") { todosLosCobros = true }
                }
            }
        }
    }

    // MARK: Filas

    private func filaEvento(_ event: LedgerEvent, de client: LedgerClient) -> some View {
        EbtRow(
            title: event.title,
            subtitle: [EbtFormat.day(event.startsAt), event.orders > 0 ? compras(event.orders) : "Sin ventas"]
                .joinedNonEmpty(separator: " · "),
            foto: event.image ?? "",
            action: { abrir(client, event) }
        ) { montos(event.total, event.margin) }
    }

    private func filaCobro(_ move: LedgerMove) -> some View {
        let partes: [String?] = [
            scope.clientId == nil ? move.client : nil,
            scope.eventId == nil ? move.buyer : nil,
            EbtFormat.paymentMethodLabel(move.method)
        ]
        let cuando: [String?] = [EbtFormat.day(move.createdAt), EbtFormat.time(move.createdAt)]
        let signo = move.refunded && move.total > 0 ? "−" : ""
        return EbtRow(
            title: scope.eventId == nil ? (move.event ?? "Evento") : move.buyer,
            subtitle: partes.joinedNonEmpty(separator: " · "),
            meta: cuando.joinedNonEmpty(separator: ", ")
        ) {
            VStack(alignment: .trailing, spacing: 2) {
                Text(signo + EbtFormat.money(move.total))
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(move.refunded ? EbtColors.danger : EbtColors.paper)
                Text(move.refunded ? "Reembolsado" : "margen \(EbtFormat.money(move.margin))")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
            }
            .fixedSize()
        }
    }

    private func montos(_ total: Double, _ margin: Double) -> some View {
        VStack(alignment: .trailing, spacing: 2) {
            Text(pesos(total))
                .font(.headline)
                .foregroundStyle(EbtColors.paper)
            Text("margen \(pesos(margin))")
                .font(.footnote)
                .foregroundStyle(EbtColors.muted)
        }
        .fixedSize()
    }

    private func verMas(_ texto: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(texto)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(EbtColors.paper)
                .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func pesos(_ amount: Double) -> String { EbtFormat.moneyCorto(amount.rounded()) }

    private func compras(_ count: Int) -> String { "\(EbtFormat.int(count))\u{00A0}\(count == 1 ? "compra" : "compras")" }

    // MARK: Pasos

    private func abrir(_ client: LedgerClient, _ event: LedgerEvent? = nil) {
        todosLosCobros = false
        scope = LedgerScope(
            clientId: client.id, clientName: client.name,
            eventId: event?.id, eventName: event?.title,
            dias: scope.dias
        )
    }

    private func subir() {
        todosLosCobros = false
        if scope.eventId != nil {
            scope.eventId = nil
            scope.eventName = nil
        } else {
            scope = LedgerScope(dias: scope.dias)
        }
    }

    @MainActor
    private func reload(clearing: Bool) async {
        let actual = scope
        await loader.load(clearing: clearing, clave: "cuentas:\(actual.clientId ?? ""):\(actual.eventId ?? ""):\(actual.dias)") {
            let from = actual.dias == 0 ? "2020-01-01T00:00:00Z" : PlatformRepository.range(days: actual.dias).from
            let data = try await ApiClient.shared.get(
                "admin/platform/ledger",
                query: ["from": from, "organizationId": actual.clientId, "eventId": actual.eventId, "limit": "80"]
            )
            return LedgerView(JsonMaps.toObject(data))
        }
    }
}
