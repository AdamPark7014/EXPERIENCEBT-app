import SwiftUI

struct TeamUiState: Equatable, Sendable {
    var loading = true
    var refreshing = false
    var error: String?
    var forbidden = false
    var offline = false
    var members: [TeamMember] = []
    var query = ""
    var canWrite = false
    var organizations: [OrgRef] = []
    var organizationId: String?
    var scopedToEvent = false

    var filtered: [TeamMember] {
        let clean = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !clean.isEmpty else { return members }
        return members.filter { member in
            member.displayName.lowercased().contains(clean)
                || member.email.lowercased().contains(clean)
                || (member.roleLabel ?? member.role).lowercased().contains(clean)
        }
    }

    /// Agrupado por rol, respetando el orden en que la API los manda.
    var grouped: [TeamRoleGroup] {
        var order: [String] = []
        var buckets: [String: [TeamMember]] = [:]
        for member in filtered {
            let label = member.roleLabel?.isEmpty == false ? (member.roleLabel ?? member.role) : member.role
            if buckets[label] == nil {
                buckets[label] = []
                order.append(label)
            }
            buckets[label]?.append(member)
        }
        return order.map { TeamRoleGroup(label: $0, members: buckets[$0] ?? []) }
    }
}

struct TeamRoleGroup: Identifiable, Equatable, Sendable {
    let label: String
    let members: [TeamMember]
    var id: String { label }
}

final class TeamViewModel: ObservableObject {

    @Published private(set) var state = TeamUiState()

    private let repository = TeamRepository.shared
    private var startedKey: String?
    private var eventId: String?

    @MainActor
    func start(eventId: String?) async {
        let key = eventId ?? ""
        if startedKey == key { return }
        startedKey = key
        self.eventId = eventId
        let bootstrap = AuthRepository.shared.bootstrap
        let organizationId = TeamScope.resolveOrganizationId(bootstrap, eventId: eventId)
        TeamOrgSelection.shared.select(organizationId)
        state.canWrite = TeamScope.canManage(bootstrap)
        state.organizations = TeamScope.organizations(bootstrap)
        state.organizationId = organizationId
        state.scopedToEvent = eventId != nil
        await load(refreshing: false)
    }

    @MainActor
    func selectOrganization(_ id: String) async {
        guard id != state.organizationId else { return }
        TeamOrgSelection.shared.select(id)
        state.organizationId = id
        state.members = []
        await load(refreshing: false)
    }

    func setQuery(_ value: String) {
        state.query = value
    }

    @MainActor
    func load(refreshing: Bool) async {
        guard let organizationId = state.organizationId else {
            state.loading = false
            state.refreshing = false
            return
        }
        let clave = "equipo:\(organizationId):\(eventId ?? "")"
        if state.members.isEmpty { state.members = Memoria.shared.leer(clave) ?? [] }
        state.loading = !refreshing && state.members.isEmpty
        state.refreshing = refreshing
        state.error = nil
        state.forbidden = false
        state.offline = false
        do {
            let members = try await repository.list(organizationId: organizationId, eventId: eventId)
            state.loading = false
            state.refreshing = false
            state.members = members
            Memoria.shared.guardar(members, en: clave)
        } catch {
            state.loading = false
            state.refreshing = false
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = error.toUserMessage(fallback: "No se pudo cargar el equipo.")
        }
    }
}

/// Roster de la organización. Con `eventId` solo aparece quien alcanza ese
/// evento: es la respuesta a «que entren y vean solo lo de su evento» vista
/// desde el otro lado, la de quien administra.
///
/// La navegación a la ficha, al alta y a los roles la resuelve esta pantalla con
/// su propia pila, y ADEMÁS avisa al anfitrión por si quiere reflejarlo. Así un
/// enlace profundo que aterrice aquí sin anfitrión sigue teniendo salida: ningún
/// botón se queda sin destino.
struct TeamListView: View {

    let eventId: String?
    let onOpenMember: (String) -> Void
    let onCreate: () -> Void
    let onOpenRoles: () -> Void

    @StateObject private var viewModel = TeamViewModel()
    @ObservedObject private var network = NetworkMonitor.shared
    @Environment(\.dismiss) private var dismiss

    /// En iPad la lista es un destino del menú lateral.
    private let enMenu: Bool

    @State private var path: [String] = []
    @State private var showCreate = false
    @State private var showRoles = false

    init(
        eventId: String?,
        onOpenMember: @escaping (String) -> Void,
        onCreate: @escaping () -> Void,
        onOpenRoles: @escaping () -> Void,
        enMenu: Bool = false
    ) {
        self.enMenu = enMenu
        self.eventId = eventId
        self.onOpenMember = onOpenMember
        self.onCreate = onCreate
        self.onOpenRoles = onOpenRoles
    }

    private var state: TeamUiState { viewModel.state }
    private var canCreate: Bool { state.canWrite && network.isOnline && state.organizationId != nil }

    var body: some View {
        NavigationStack(path: $path) {
            scaffold
                .environment(\.enMenu, enMenu)
                .navigationDestination(for: String.self) { userId in
                    MemberDetailView(userId: userId, eventId: eventId)
                }
        }
        .fullScreenCover(isPresented: $showCreate) {
            CreateMemberView(eventId: eventId) {
                showCreate = false
                Task { await viewModel.load(refreshing: true) }
            }
        }
        .fullScreenCover(isPresented: $showRoles) {
            RolesView { _ in }
        }
        .task(id: eventId) {
            await viewModel.start(eventId: eventId)
        }
    }

    private var scaffold: some View {
        EbtModuleScaffold(
            title: "Equipo",
            onBack: { dismiss() }
        ) {
            content
        }
        .actions {
            Button {
                onOpenRoles()
                showRoles = true
            } label: {
                Image(systemName: "person.text.rectangle")
                    .foregroundStyle(EbtColors.muted)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Roles personalizados")
        }
        .topExtra {
            VStack(spacing: 0) {
                if !network.isOnline {
                    EbtSyncBar("Sin conexión: solo lectura.", tone: .warning)
                }
                OrgSelectorBar(
                    organizations: state.organizations,
                    selectedId: state.organizationId,
                    onSelect: { id in Task { await viewModel.selectOrganization(id) } }
                )
            }
        }
        .bottomBar {
            if state.canWrite {
                EbtPrimaryButton("Nuevo usuario", isEnabled: canCreate) {
                    onCreate()
                    showCreate = true
                }
                .padding(EbtDimens.gutter)
                .columna()
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        if state.organizationId == nil && !state.loading {
            EbtEmpty(
                "Sin organización",
                body: "Tu cuenta no tiene una organización asignada y no hay eventos desde los que deducirla. Entra desde la consola de un evento.",
                actionLabel: "Reintentar",
                onAction: { Task { await viewModel.load(refreshing: false) } }
            )
        } else {
            TeamStateHost(
                loading: state.loading,
                forbidden: state.forbidden,
                offline: state.offline,
                error: state.error,
                isEmpty: state.members.isEmpty,
                loadingMessage: "Cargando el equipo…",
                forbiddenWhat: "el equipo de esta organización",
                emptyTitle: state.scopedToEvent ? "Nadie asignado a este evento" : "Todavía no hay equipo",
                emptyBody: state.scopedToEvent
                    ? "Ningún usuario de la organización alcanza este evento. Crea uno y limítalo a él."
                    : "Crea la primera cuenta y elige exactamente qué puede hacer.",
                emptyActionLabel: canCreate ? "Nuevo usuario" : nil,
                onEmptyAction: canCreate ? { onCreate(); showCreate = true } : nil,
                onRetry: { Task { await viewModel.load(refreshing: false) } }
            ) {
                roster
            }
        }
    }

    private var roster: some View {
        ScrollView {
            EbtTablero(desdeTableta: true) {
                EbtBuscador(
                    "Buscar por nombre o correo",
                    text: Binding(get: { viewModel.state.query }, set: { viewModel.setQuery($0) })
                )
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, 8)

                if state.filtered.isEmpty {
                    EbtEyebrow("Sin coincidencias para «\(state.query.trimmingCharacters(in: .whitespacesAndNewlines))»")
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.vertical, 16)
                }

                ForEach(state.grouped) { group in
                    EbtEyebrow(group.members.count == 1 ? group.label : "\(group.label) (\(group.members.count))")
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.vertical, 8)
                    ForEach(group.members) { member in
                        TeamMemberRow(member: member) {
                            onOpenMember(member.id)
                            path.append(member.id)
                        }
                        .celda()
                    }
                }
            }
            .padding(.bottom, 24)
        }
        .refreshable { await viewModel.load(refreshing: true) }
    }
}

private struct TeamMemberRow: View {

    let member: TeamMember
    let onOpen: () -> Void

    /// El rol ya lo dice el título del grupo; aquí solo lo que distingue a la persona.
    private var alcance: String? {
        if !member.events.isEmpty { return member.events.count == 1 ? "1 evento" : "\(member.events.count) eventos" }
        return member.eventScoped ? "Sin eventos asignados" : nil
    }

    var body: some View {
        VStack(spacing: 0) {
            EbtRow(
                title: member.displayName,
                subtitle: member.email,
                meta: [alcance, EbtFormat.day(member.lastLogin).map { "Último acceso: \($0)" } ?? "Nunca ha entrado"].joinedNonEmpty(),
                avatar: member.displayName,
                action: onOpen,
                showsChevron: true
            ) {
                if !member.active { EbtChip("Inactivo", tone: .danger) }
            }
            EbtRowDivider()
        }
    }
}
