import SwiftUI

struct RolesUiState: Equatable, Sendable {
    var loading = true
    var refreshing = false
    var error: String?
    var forbidden = false
    var offline = false
    var roles: [CustomRole] = []
    var canWrite = false
    var organizations: [OrgRef] = []
    var organizationId: String?
    var organizationName: String?
}

final class RolesViewModel: ObservableObject {

    @Published private(set) var state = RolesUiState()

    private let repository = TeamRepository.shared
    private var started = false

    @MainActor
    func start() async {
        guard !started else { return }
        started = true
        let bootstrap = AuthRepository.shared.bootstrap
        let organizationId = TeamScope.resolveOrganizationId(bootstrap, eventId: nil)
        TeamOrgSelection.shared.select(organizationId)
        state.canWrite = TeamScope.canManage(bootstrap)
        state.organizations = TeamScope.organizations(bootstrap)
        state.organizationId = organizationId
        state.organizationName = TeamScope.organizationName(bootstrap, organizationId: organizationId)
        await load(refreshing: false)
    }

    @MainActor
    func selectOrganization(_ id: String) async {
        guard id != state.organizationId else { return }
        TeamOrgSelection.shared.select(id)
        state.organizationId = id
        state.organizationName = TeamScope.organizationName(AuthRepository.shared.bootstrap, organizationId: id)
        state.roles = []
        await load(refreshing: false)
    }

    @MainActor
    func load(refreshing: Bool) async {
        state.loading = !refreshing && state.roles.isEmpty
        state.refreshing = refreshing
        state.error = nil
        state.forbidden = false
        state.offline = false
        do {
            let roles = try await repository.roles(organizationId: state.organizationId)
            state.loading = false
            state.refreshing = false
            state.roles = roles
        } catch {
            state.loading = false
            state.refreshing = false
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = error.toUserMessage(fallback: "No se pudieron cargar los roles.")
        }
    }
}

/// Destino del editor. Se envuelve el identificador opcional porque
/// `navigationDestination` necesita un valor con identidad, y «rol nuevo» es un
/// destino tan real como «rol existente».
struct RoleEditorTarget: Hashable {
    let roleId: String?
}

/// Roles personalizados: conjuntos de permisos reutilizables de la organización.
///
/// Como `TeamListView`, resuelve su propia navegación al editor y además avisa
/// al anfitrión: así funciona igual dentro de la consola del evento que abierta
/// por un enlace profundo.
struct RolesView: View {

    let onEdit: (String?) -> Void

    @StateObject private var viewModel = RolesViewModel()
    @ObservedObject private var network = NetworkMonitor.shared
    @Environment(\.dismiss) private var dismiss

    @State private var path: [RoleEditorTarget] = []

    /// En iPad la lista es un destino del menú lateral.
    private let enMenu: Bool

    init(enMenu: Bool = false, onEdit: @escaping (String?) -> Void) {
        self.enMenu = enMenu
        self.onEdit = onEdit
    }

    private var state: RolesUiState { viewModel.state }
    private var canCreate: Bool { state.canWrite && network.isOnline && state.organizationId != nil }

    var body: some View {
        NavigationStack(path: $path) {
            scaffold
                .environment(\.enMenu, enMenu)
                .navigationDestination(for: RoleEditorTarget.self) { target in
                    RoleEditorView(roleId: target.roleId)
                        .onDisappear {
                            Task { await viewModel.load(refreshing: true) }
                        }
                }
        }
        .task { await viewModel.start() }
    }

    private var scaffold: some View {
        EbtModuleScaffold(
            title: "Roles personalizados",
            context: state.organizationName,
            onBack: { dismiss() }
        ) {
            content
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
                EbtPrimaryButton("Nuevo rol", isEnabled: canCreate) { open(nil) }
                    .padding(EbtDimens.gutter)
                    .columna()
            }
        }
    }

    private var content: some View {
        TeamStateHost(
            loading: state.loading,
            forbidden: state.forbidden,
            offline: state.offline,
            error: state.error,
            isEmpty: state.roles.isEmpty,
            loadingMessage: "Cargando los roles…",
            forbiddenWhat: "los roles de esta organización",
            emptyTitle: "Sin roles personalizados",
            emptyBody: "Un rol junta los permisos que repites: «cajero de barra», «supervisor de puerta». Después se los pones a quien quieras.",
            emptyActionLabel: canCreate ? "Nuevo rol" : nil,
            onEmptyAction: canCreate ? { open(nil) } : nil,
            onRetry: { Task { await viewModel.load(refreshing: false) } }
        ) {
            list
        }
    }

    private var list: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                EbtEyebrow(state.roles.count == 1 ? "1 rol" : "\(state.roles.count) roles")
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.vertical, 8)
                ForEach(state.roles) { role in
                    EbtRow(
                        title: role.name,
                        subtitle: role.description,
                        meta: role.permissions.count == 1 ? "1 permiso" : "\(role.permissions.count) permisos",
                        icon: "mod-escudo",
                        action: { open(role.id) }
                    ) {
                        EbtChip(usersLabel(role.usersCount), tone: role.usersCount == 0 ? .neutral : .info)
                    }
                    EbtRowDivider()
                }
            }
            .padding(.bottom, 24)
        }
        .refreshable { await viewModel.load(refreshing: true) }
    }

    private func usersLabel(_ count: Int) -> String {
        switch count {
        case 0: return "Sin usuarios"
        case 1: return "1 usuario"
        default: return "\(count) usuarios"
        }
    }

    private func open(_ roleId: String?) {
        onEdit(roleId)
        path.append(RoleEditorTarget(roleId: roleId))
    }
}
