import SwiftUI

/// Historial de acciones de un cliente. Se guarda por organización: no hay una
/// vista global, así que primero se elige cliente.
struct PlatformAuditScreen: View {

    @StateObject private var loader = PlatformLoader<[AuditEntry]>()
    @ObservedObject private var scope = PlatformScope.shared

    @State private var extra: [AuditEntry] = []
    @State private var hasMore = false
    @State private var loadingMore = false
    @State private var moreError: String?

    private let repository = PlatformRepository()

    init() {}

    var body: some View {
        content
            .task(id: scope.selected) { await reload(clearing: true) }
    }

    @ViewBuilder
    private var content: some View {
        if scope.selected == nil {
            picker
        } else {
            PlatformScoped(loader, what: "la auditoría de este cliente", retry: { Task { await reload() } }) { first in
                list(first + extra)
            }
        }
    }

    private var picker: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if scope.orgs.isEmpty {
                    EbtEmpty("Sin clientes", body: "Abre Clientes para cargarlos y vuelve aquí.")
                } else {
                    Text("Elige el cliente cuya auditoría quieres ver.")
                        .font(.subheadline)
                        .foregroundStyle(EbtColors.paper)
                        .padding(EbtDimens.gutter)
                    ForEach(scope.orgs) { org in
                        EbtRow(title: org.name, icon: "mod-clientes", action: { scope.select(org.id) })
                        EbtRowDivider()
                    }
                }
            }
            .padding(.bottom, 32)
        }
    }

    private func list(_ entries: [AuditEntry]) -> some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if entries.isEmpty {
                    EbtEmpty("Sin registros", body: "Este cliente todavía no tiene acciones auditadas.")
                } else {
                    ForEach(entries) { entry in
                        row(entry)
                        EbtRowDivider()
                    }
                    PlatformMoreFooter(hasMore: hasMore, loading: loadingMore, error: moreError) {
                        Task { await more(after: entries.last?.id) }
                    }
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
    }

    private func row(_ entry: AuditEntry) -> some View {
        let who: String? = entry.userId.map { "por \($0)" }
        return EbtRow(
            title: platformAuditActionLabel(entry.action),
            subtitle: [EbtFormat.auditEntityLabel(entry.entityType), entry.entityId].joinedNonEmpty(),
            meta: [EbtFormat.eventDate(entry.createdAt), who, entry.ipAddress].joinedNonEmpty()
        )
    }

    @MainActor
    private func reload(clearing: Bool = false) async {
        guard let organizationId = scope.selected else { return }
        await loader.load(clearing: clearing) {
            try await repository.audit(organizationId: organizationId, cursor: nil)
        }
        extra = []
        moreError = nil
        hasMore = (loader.value?.count ?? 0) >= PlatformRepository.auditPage
    }

    @MainActor
    private func more(after cursor: String?) async {
        guard !loadingMore, let cursor, let organizationId = scope.selected else { return }
        loadingMore = true
        moreError = nil
        defer { loadingMore = false }
        do {
            let next = try await repository.audit(organizationId: organizationId, cursor: cursor)
            guard scope.selected == organizationId else { return }
            let known = Set(((loader.value ?? []) + extra).map(\.id))
            extra += next.filter { !known.contains($0.id) }
            hasMore = next.count >= PlatformRepository.auditPage
        } catch {
            moreError = error.toUserMessage()
        }
    }
}
