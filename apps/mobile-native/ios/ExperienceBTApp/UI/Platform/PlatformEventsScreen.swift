import SwiftUI

/// Todos los eventos de la plataforma, filtrados en el dispositivo.
///
/// El bootstrap ya trae la lista completa que esta cuenta puede ver, así que
/// buscar aquí no pega a la red: funciona sin conexión y responde al instante.
struct PlatformEventsScreen: View {

    let onOpenEvent: (String) -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared

    @State private var query = ""
    @State private var status: String?
    @State private var loading = false
    @State private var loadError: Error?
    @FocusState private var searchFocused: Bool

    private var events: [EventCard] { auth.bootstrap?.events ?? [] }
    private var statuses: [String] { Array(Set(events.map(\.status))).sorted() }
    private var filtered: [EventCard] {
        filterEvents(events, query: query, status: status, organizationId: scope.selected)
    }

    var body: some View {
        content
            .task {
                if auth.bootstrap == nil { await reload() }
            }
    }

    @ViewBuilder
    private var content: some View {
        if auth.bootstrap == nil && loading {
            EbtLoading("Cargando eventos…")
        } else if auth.bootstrap == nil, let loadError {
            PlatformFailure(error: loadError, what: "los eventos") { Task { await reload() } }
        } else if auth.bootstrap == nil {
            EbtEmpty(
                "Sin datos",
                body: "No se pudo cargar la lista de eventos.",
                actionLabel: "Reintentar",
                onAction: { Task { await reload() } }
            )
        } else {
            list
        }
    }

    private var list: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                EbtTextField(
                    "Buscar por evento, recinto o cliente",
                    text: $query,
                    submitLabel: .done,
                    focused: $searchFocused
                )
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, EbtDimens.gapSmall)

                if !statuses.isEmpty { statusBar }
                if !scope.orgs.isEmpty {
                    PlatformScopeBar(orgs: scope.orgs, selected: scope.selected) { scope.select($0) }
                        .padding(.top, EbtDimens.gap)
                }

                EbtEyebrow("Resultados · \(filtered.count)")
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.vertical, EbtDimens.gap)

                if filtered.isEmpty {
                    if events.isEmpty {
                        EbtEmpty("Sin eventos", body: "Todavía no hay eventos en la plataforma.")
                    } else {
                        EbtEmpty(
                            "Sin resultados",
                            body: "Ningún evento coincide con lo que buscas.",
                            actionLabel: "Quitar filtros",
                            onAction: {
                                query = ""
                                status = nil
                                scope.select(nil)
                            }
                        )
                    }
                } else {
                    ForEach(filtered) { event in
                        EbtRow(
                            title: event.title,
                            subtitle: [EbtFormat.eventDate(event.startsAt), event.venue?.name].joinedNonEmpty(),
                            meta: event.organization.name,
                            action: { onOpenEvent(event.id) }
                        ) {
                            EbtChip(EbtFormat.eventStatusLabel(event.status), tone: EbtFormat.statusTone(event.status))
                        }
                        EbtDivider()
                    }
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
    }

    private var statusBar: some View {
        VStack(alignment: .leading, spacing: 6) {
            EbtEyebrow("Estado")
                .padding(.horizontal, EbtDimens.gutter)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: EbtDimens.gapSmall) {
                    Button {
                        status = nil
                    } label: {
                        EbtChip("Todos", tone: status == nil ? .brand : .neutral)
                            .contentShape(Capsule())
                    }
                    .buttonStyle(.plain)
                    ForEach(statuses, id: \.self) { value in
                        Button {
                            status = (status == value) ? nil : value
                        } label: {
                            EbtChip(
                                EbtFormat.eventStatusLabel(value),
                                tone: status == value ? .brand : EbtFormat.statusTone(value)
                            )
                            .contentShape(Capsule())
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @MainActor
    private func reload() async {
        loading = true
        loadError = nil
        do {
            try await auth.loadBootstrap()
        } catch {
            loadError = error
        }
        loading = false
    }
}
