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

    @StateObject private var viewModel = AforoViewModel()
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
            EbtForbidden("el aforo en vivo, que requiere permiso de reportes")
        } else if state.forbidden {
            EbtForbidden("el aforo en vivo, que requiere permiso de reportes")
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
                kpis(data)
                if state.offline || state.error != nil { staleNote }
                if !data.zones.isEmpty { zoneSection(data.zones) }
                if let samples = data.latencySamples, samples > 0 { latencyCard(data, samples: samples) }
                if !data.recent.isEmpty { recentSection(data.recent) }
                footer
            }
            .padding(.bottom, 24)
        }
        .refreshable { await viewModel.load(silent: false) }
    }

    private func kpis(_ data: AforoSnapshot) -> some View {
        VStack(spacing: EbtDimens.gapSmall) {
            HStack(spacing: EbtDimens.gapSmall) {
                EbtKpi(label: "Dentro ahora", value: EbtFormat.int(data.insideNow), tone: .success)
                EbtKpi(
                    label: "Rechazos hoy",
                    value: EbtFormat.int(data.deniesToday),
                    hint: data.denyRatePercent.map { "\(EbtFormat.percent($0 / 100)) de las decisiones" },
                    tone: .danger
                )
            }
            HStack(spacing: EbtDimens.gapSmall) {
                EbtKpi(label: "Entradas hoy", value: EbtFormat.int(data.entriesToday))
                EbtKpi(label: "Salidas hoy", value: EbtFormat.int(data.exitsToday))
            }
            if data.reentriesToday != nil {
                EbtKpi(
                    label: "Reingresos hoy",
                    value: EbtFormat.int(data.reentriesToday),
                    hint: "Boletos que salieron y volvieron a entrar"
                )
            }
        }
        .padding(EbtDimens.gutter)
    }

    private var staleNote: some View {
        VStack(spacing: 0) {
            EbtCard {
                Text(state.offline
                     ? "Sin conexión: estos números son los últimos que se leyeron."
                     : "No se pudo actualizar.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                Text("Última lectura \(state.updatedAt.map(EbtFormat.time) ?? "—")")
                    .font(.caption2)
                    .foregroundStyle(EbtColors.faint)
            }
            .padding(.horizontal, EbtDimens.gutter)
            Spacer(minLength: EbtDimens.gap)
        }
    }

    private func zoneSection(_ zones: [AforoZone]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            EbtEyebrow("Por zona")
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, 8)
            ForEach(zones) { zone in
                EbtRow(
                    title: zone.name,
                    subtitle: zoneSubtitle(zone),
                    meta: zoneMeta(zone)
                ) {
                    if let ratio = zoneRatio(zone) {
                        EbtChip(EbtFormat.percent(ratio), tone: occupancyTone(ratio))
                    }
                }
                EbtDivider()
            }
        }
    }

    private func zoneSubtitle(_ zone: AforoZone) -> String {
        if let inside = zone.inside, let capacity = zone.capacity {
            return "\(EbtFormat.int(inside)) de \(EbtFormat.int(capacity)) de aforo"
        }
        if let inside = zone.inside {
            return "\(EbtFormat.int(inside)) dentro"
        }
        return "Sin lecturas todavía"
    }

    private func zoneMeta(_ zone: AforoZone) -> String? {
        [
            zone.entries.map { "Entradas \(EbtFormat.int($0))" },
            zone.exits.map { "Salidas \(EbtFormat.int($0))" },
            zone.denies.flatMap { $0 > 0 ? "Rechazos \(EbtFormat.int($0))" : nil }
        ].joinedNonEmpty()
    }

    private func zoneRatio(_ zone: AforoZone) -> Double? {
        guard let inside = zone.inside, let capacity = zone.capacity, capacity > 0 else { return nil }
        return Double(inside) / Double(capacity)
    }

    private func occupancyTone(_ ratio: Double) -> EbtTone {
        if ratio >= 1 { return .danger }
        if ratio >= 0.85 { return .warning }
        return .success
    }

    private func latencyCard(_ data: AforoSnapshot, samples: Int) -> some View {
        VStack(spacing: 0) {
            Spacer(minLength: EbtDimens.gap)
            EbtCard {
                Text("Latencia de escaneo")
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                Text(
                    "Promedio \(data.latencyAvgMs.map { "\(Int($0)) ms" } ?? "—") · "
                    + "p95 \(data.latencyP95Ms.map { "\(Int($0)) ms" } ?? "—") · "
                    + "\(EbtFormat.int(samples)) muestras hoy"
                )
                .font(.caption)
                .foregroundStyle(EbtColors.muted)
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private func recentSection(_ rows: [AforoScanRow]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            EbtEyebrow("Últimos escaneos")
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, 8)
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
                EbtDivider()
            }
        }
    }

    private var footer: some View {
        HStack(spacing: EbtDimens.gapSmall) {
            Text("Actualizado \(state.updatedAt.map(EbtFormat.time) ?? "—") · se refresca solo cada 30 s")
                .font(.caption2)
                .foregroundStyle(EbtColors.faint)
            Spacer(minLength: 0)
            EbtTextButton("Actualizar") {
                Task { await viewModel.load(silent: false) }
            }
        }
        .padding(EbtDimens.gutter)
    }
}
