import SwiftUI

struct AforoUiState: Equatable, Sendable {
    var loading = true
    var refreshing = false
    var forbidden = false
    var offline = false
    var error: String?
    var data: AforoSnapshot?
    var updatedAt: Date?
}

/// Lectura del aforo en vivo, con su propio ciclo de recarga.
final class AforoViewModel: ObservableObject {

    @Published private(set) var state = AforoUiState()

    private let repository = AccessRepository()
    private var eventId = ""
    private var organizationId: String?
    private var bound = false

    @MainActor
    func bind(eventId: String, organizationId: String?) async {
        if bound && self.eventId == eventId { return }
        bound = true
        self.eventId = eventId
        self.organizationId = organizationId
        await load(silent: false)
    }

    /// La persona que acaba de pasar se cuenta al instante; la siguiente lectura
    /// del servidor pone el número exacto.
    @MainActor
    func sumar(_ cuantos: Int, zona: String?) {
        guard var data = state.data else { return }
        data.insideNow = data.insideNow.map { max($0 + cuantos, 0) }
        if let zona, let i = data.zones.firstIndex(where: { $0.zoneId == zona }) {
            data.zones[i].inside = data.zones[i].inside.map { max($0 + cuantos, 0) }
        }
        state.data = data
    }

    @MainActor
    func load(silent: Bool) async {
        guard bound, !state.refreshing else { return }
        state.refreshing = true
        state.loading = state.data == nil && !silent
        do {
            let snapshot = try await repository.live(organizationId: organizationId, eventId: eventId)
            state.loading = false
            state.refreshing = false
            state.forbidden = false
            state.offline = false
            state.error = nil
            state.data = snapshot
            state.updatedAt = Date()
        } catch {
            state.loading = false
            state.refreshing = false
            if error.isForbidden {
                state.forbidden = true
            } else if error.isOffline {
                state.offline = true
            } else {
                state.error = error.toUserMessage(fallback: "No se pudo leer el aforo.")
            }
        }
    }
}

/// Aforo en vivo del evento.
///
/// Exige permiso de reportes: un escáner puro no lo tiene y recibe 403. Eso no
/// es un fallo de la app, así que la pantalla lo explica en vez de enseñar un
/// error.
struct AccessAforoScreen: View {

    let eventId: String
    let organizationId: String?
    let canReadReports: Bool

    /// El mismo que lee el panel del escáner: al abrir ya trae el último dato.
    @ObservedObject var viewModel: AforoViewModel
    @State private var pending = 0

    private static let refreshSeconds: UInt64 = 30_000_000_000

    private var state: AforoUiState { viewModel.state }

    var body: some View {
        EbtScreen {
            content
        }
        .task {
            guard canReadReports else { return }
            await viewModel.bind(eventId: eventId, organizationId: organizationId)
            pending = OfflineQueue.shared.pendingCount
        }
        .task(id: eventId) {
            guard canReadReports else { return }
            // Refresco de fondo: el aforo se mira de reojo entre boleto y
            // boleto, y treinta segundos es lo que aguanta antes de mentir.
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: Self.refreshSeconds)
                guard !Task.isCancelled else { return }
                await viewModel.load(silent: true)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: OfflineQueue.changed)) { _ in
            pending = OfflineQueue.shared.pendingCount
        }
    }

    @ViewBuilder
    private var content: some View {
        if !canReadReports {
            EbtForbidden("el aforo en vivo")
        } else if state.forbidden {
            EbtForbidden("el aforo en vivo")
        } else if state.loading && state.data == nil {
            EbtLoading("Leyendo el aforo…")
        } else if state.offline && state.data == nil {
            EbtOffline(pending: pending) { Task { await viewModel.load(silent: false) } }
        } else if let error = state.error, state.data == nil {
            EbtError(error) { Task { await viewModel.load(silent: false) } }
        } else if state.data == nil || state.data?.isEmpty == true {
            EbtEmpty(
                "Sin movimiento todavía",
                body: "En cuanto se registre la primera entrada verás aquí el aforo del recinto.",
                actionLabel: "Actualizar",
                onAction: { Task { await viewModel.load(silent: false) } }
            )
        } else if let data = state.data {
            loaded(data)
        }
    }

    private func loaded(_ data: AforoSnapshot) -> some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                principal(data)
                if state.offline || state.error != nil { staleNote }
                if !data.zones.isEmpty { zoneSection(data.zones) }
                if let rechazos = data.deniesToday { rechazosCard(rechazos, data) }
                if !data.recent.isEmpty { recentSection(data.recent) }
                footer
            }
            .padding(.bottom, 24)
        }
        .refreshable { await viewModel.load(silent: false) }
    }

    private func principal(_ data: AforoSnapshot) -> some View {
        let lugares = data.zones.reduce(0) { $0 + ($1.capacity ?? 0) }
        return EbtCifraPrincipal(
            label: "Dentro ahora",
            value: EbtFormat.int(data.insideNow),
            detalle: lugares > 0 ? "de \(EbtFormat.int(lugares)) lugares" : nil,
            oscura: true,
            datos: [
                EbtDato("Entradas", EbtFormat.int(data.entriesToday)),
                EbtDato("Salidas", EbtFormat.int(data.exitsToday)),
                data.reentriesToday.map { EbtDato("Reingresos", EbtFormat.int($0)) }
            ]
        )
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, EbtDimens.gap)
    }

    private var staleNote: some View {
        VStack(spacing: 0) {
            EbtCard {
                Text(state.offline
                     ? "Sin conexión: estos números son los últimos que se leyeron."
                     : "No se pudo actualizar.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                Text("Última lectura \(state.updatedAt.map(EbtFormat.time) ?? "—")")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.faint)
            }
            .padding(.horizontal, EbtDimens.gutter)
            Spacer(minLength: EbtDimens.gap)
        }
    }

    private func zoneSection(_ zones: [AforoZone]) -> some View {
        EbtCard {
            EbtSectionHeader("Por zona", subtitle: "Qué tan llena va cada una")
            ForEach(zones) { zone in
                let ratio = zoneRatio(zone)
                EbtBarra(
                    nombre: zone.name,
                    valor: ratio.map { EbtFormat.percent($0) } ?? zone.inside.map { EbtFormat.int($0) } ?? "Sin lecturas",
                    ratio: ratio ?? 0,
                    detalle: zoneDetail(zone),
                    color: tonoDeAforo(ratio ?? 0).fg
                )
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.bottom, EbtDimens.gap)
    }

    private func zoneDetail(_ zone: AforoZone) -> String? {
        var partes: [String?] = []
        if let inside = zone.inside, let capacity = zone.capacity, capacity > 0 {
            partes.append("\(EbtFormat.int(inside)) de \(EbtFormat.int(capacity)) lugares")
        }
        if let denies = zone.denies, denies > 0 { partes.append("\(EbtFormat.int(denies)) rechazos") }
        return partes.joinedNonEmpty()
    }

    private func zoneRatio(_ zone: AforoZone) -> Double? {
        guard let inside = zone.inside, let capacity = zone.capacity, capacity > 0 else { return nil }
        return Double(inside) / Double(capacity)
    }

    private func rechazosCard(_ rechazos: Int, _ data: AforoSnapshot) -> some View {
        EbtCard {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Rechazos de hoy")
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                    if let parte = data.denyRatePercent {
                        Text("\(EbtFormat.percent(parte / 100)) de los escaneos")
                            .font(.footnote)
                            .foregroundStyle(EbtColors.muted)
                    }
                }
                Spacer(minLength: 0)
                Text(EbtFormat.int(rechazos))
                    .font(EbtTipo.cifra)
                    .foregroundStyle(rechazos > 0 ? EbtColors.danger : EbtColors.paper)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
    }

    private func recentSection(_ rows: [AforoScanRow]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            EbtSectionHeader("Últimos escaneos")
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.top, 20)
                .padding(.bottom, 4)
            ForEach(rows) { scan in
                EbtRow(
                    title: scan.ticketCode ?? "Boleto sin código",
                    subtitle: scan.reason
                        ?? (scan.direction == AccessDirection.exit ? "Salida registrada" : "Entrada registrada"),
                    meta: [EbtFormat.time(scan.scannedAt), scan.zoneName].joinedNonEmpty()
                ) {
                    EbtChip(
                        scan.success ? accessDirectionLabel(scan.direction) : "Rechazado",
                        tone: scan.success ? .success : .danger
                    )
                }
                EbtRowDivider()
            }
        }
    }

    private var footer: some View {
        HStack(spacing: EbtDimens.gapSmall) {
            Text("Actualizado \(state.updatedAt.map(EbtFormat.time) ?? "—")")
                .font(.footnote)
                .foregroundStyle(EbtColors.faint)
            Spacer(minLength: 0)
            EbtTextButton("Actualizar") {
                Task { await viewModel.load(silent: false) }
            }
        }
        .padding(EbtDimens.gutter)
    }
}
