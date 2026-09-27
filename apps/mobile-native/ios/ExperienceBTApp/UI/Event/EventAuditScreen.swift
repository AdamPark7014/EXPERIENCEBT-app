import SwiftUI

private let auditPageSize = 50

struct AuditUiState: Equatable, Sendable {
    var load = LoadState()
    var rows: [JsonObject] = []
    var cursor: String?
    var endReached = false
    var loadingMore = false
    var moreError: String?
}

/// Auditoría de la organización.
///
/// `GET /organization/{orgId}/audit` es por organización y pagina por cursor. El
/// filtro «solo este evento» se aplica sobre las filas ya traídas comparando
/// `entityId` con el id del evento: no hay filtro por evento en la API.
final class EventAuditViewModel: ObservableObject {

    @Published private(set) var state = AuditUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(organizationId: String) async {
        guard bound != organizationId else { return }
        bound = organizationId
        await load(organizationId: organizationId, initial: true)
    }

    @MainActor
    func load(organizationId: String, initial: Bool) async {
        state.load = LoadState(loading: initial, refreshing: !initial)
        state.moreError = nil
        do {
            let rows = try await repository.audit(organizationId: organizationId, cursor: nil, limit: auditPageSize)
            state.load = .idle
            state.rows = rows
            state.cursor = rows.last.flatMap { JsonMaps.optionalStr($0, "id") }
            state.endReached = rows.count < auditPageSize
            state.loadingMore = false
        } catch {
            state.load = LoadState(error)
            state.loadingMore = false
        }
    }

    @MainActor
    func loadMore(organizationId: String) async {
        guard !state.loadingMore, !state.endReached, let cursor = state.cursor else { return }
        state.loadingMore = true
        state.moreError = nil
        do {
            let next = try await repository.audit(organizationId: organizationId, cursor: cursor, limit: auditPageSize)
            state.rows += next
            state.cursor = next.last.flatMap { JsonMaps.optionalStr($0, "id") }
            state.endReached = next.count < auditPageSize
            state.loadingMore = false
        } catch {
            state.loadingMore = false
            state.moreError = error.toUserMessage()
        }
    }
}

struct EventAuditScreen: View {

    let event: EventCard

    @StateObject private var viewModel = EventAuditViewModel()
    @State private var onlyThisEvent = false

    private var state: AuditUiState { viewModel.state }
    private var organizationId: String { event.organization.id }

    private var visible: [JsonObject] {
        guard onlyThisEvent else { return state.rows }
        return state.rows.filter { JsonMaps.str($0, "entityId") == event.id }
    }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: !state.rows.isEmpty,
            what: "la auditoría de esta organización",
            onRetry: { Task { await viewModel.load(organizationId: organizationId, initial: false) } }
        ) {
            content
        }
        .task(id: organizationId) { await viewModel.bind(organizationId: organizationId) }
    }

    private var content: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                filterBar

                EbtSectionHeader(
                    onlyThisEvent ? "Acciones sobre este evento" : "Acciones de \(event.organization.name)",
                    subtitle: "\(EbtFormat.int(visible.count)) de \(EbtFormat.int(state.rows.count)) cargadas"
                )
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, 8)

                if visible.isEmpty {
                    EbtEmpty(
                        onlyThisEvent ? "Sin acciones de este evento" : "Sin acciones registradas",
                        body: onlyThisEvent
                            ? "En las \(EbtFormat.int(state.rows.count)) entradas cargadas no hay ninguna que apunte a este evento. Carga más páginas o quita el filtro."
                            : "La auditoría de esta organización está vacía.",
                        actionLabel: state.endReached ? nil : "Cargar más",
                        onAction: state.endReached ? nil : {
                            Task { await viewModel.loadMore(organizationId: organizationId) }
                        }
                    )
                } else {
                    ForEach(Array(visible.enumerated()), id: \.offset) { _, row in
                        EbtRow(
                            title: auditActionLabel(JsonMaps.str(row, "action")),
                            subtitle: entityLine(row),
                            meta: metaLine(row)
                        )
                        EbtDivider()
                    }
                }

                if let moreError = state.moreError {
                    ConsoleNote(moreError, tone: .danger)
                        .padding(.horizontal, EbtDimens.gutter)
                }

                if !state.endReached && !state.rows.isEmpty {
                    EbtSecondaryButton(
                        state.loadingMore ? "Cargando…" : "Cargar más",
                        isEnabled: !state.loadingMore
                    ) {
                        Task { await viewModel.loadMore(organizationId: organizationId) }
                    }
                    .padding(EbtDimens.gutter)
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(organizationId: organizationId, initial: false) }
    }

    private var filterBar: some View {
        HStack(spacing: EbtDimens.gapSmall) {
            if onlyThisEvent {
                EbtSecondaryButton("Toda la organización") { onlyThisEvent = false }
                EbtPrimaryButton("Solo este evento") { onlyThisEvent = true }
            } else {
                EbtPrimaryButton("Toda la organización") { onlyThisEvent = false }
                EbtSecondaryButton("Solo este evento") { onlyThisEvent = true }
            }
        }
        .padding(EbtDimens.gutter)
    }

    private func entityLine(_ row: JsonObject) -> String {
        let parts = [JsonMaps.optionalStr(row, "entityType"), JsonMaps.optionalStr(row, "entityId")]
            .compactMap { $0 }
        return parts.isEmpty ? "Sin entidad" : parts.joined(separator: " · ")
    }

    private func metaLine(_ row: JsonObject) -> String? {
        let metadata = JsonMaps.object(row, "metadata")
        let keys = metadata.keys.sorted().prefix(3).joined(separator: ", ")
        return [
            EbtFormat.eventDate(JsonMaps.optionalStr(row, "createdAt")),
            JsonMaps.optionalStr(row, "userId").map { "Usuario \($0)" },
            JsonMaps.optionalStr(row, "ipAddress"),
            keys.isEmpty ? nil : keys
        ].joinedNonEmpty()
    }

    private func auditActionLabel(_ action: String) -> String {
        guard !action.isEmpty else { return "Acción" }
        let clean = action
            .replacingOccurrences(of: ".", with: " ")
            .replacingOccurrences(of: "_", with: " ")
            .lowercased()
        guard let first = clean.first else { return clean }
        return String(first).uppercased() + clean.dropFirst()
    }
}
