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

    private var visible: [AuditEntry] {
        let filas = state.rows.compactMap(AuditEntry.init)
        return onlyThisEvent ? filas.filter { $0.entityId == event.id } : filas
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
        ListaAuditoria(
            filas: visible, hayMas: !state.endReached, cargando: state.loadingMore, error: state.moreError,
            vacio: onlyThisEvent
                ? "En las \(EbtFormat.int(state.rows.count)) acciones más recientes no hay ninguna de este evento."
                : "Aquí verás quién hizo cada cambio y cuándo.",
            onMas: { Task { await viewModel.loadMore(organizationId: organizationId) } },
            cabecera: {
                EbtSegmentos(
                    opciones: [(valor: true, nombre: "Este evento"), (valor: false, nombre: "Todas")],
                    elegida: $onlyThisEvent
                )
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.bottom, EbtDimens.gap)
            }
        )
        .refreshable { await viewModel.load(organizationId: organizationId, initial: false) }
    }
}
