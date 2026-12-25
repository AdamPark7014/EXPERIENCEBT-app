import SwiftUI

struct RoleEditorUiState: Equatable, Sendable {
    var loading = true
    var error: String?
    var forbidden = false
    var offline = false
    var notFound = false
    var catalog: PermissionCatalog?
    var roleId: String?
    var isNew = true
    var name = ""
    var roleDescription = ""
    var permissions: Set<String> = []
    var usersCount = 0
    var canWrite = false
    var organizationId: String?
    var organizationName: String?
    var saving = false
    var deleting = false
    var actionError: String?
    var nameError: String?
    var permissionsError: String?
    var askingDelete = false
}

final class RoleEditorViewModel: ObservableObject {

    @Published private(set) var state = RoleEditorUiState()

    private let repository = TeamRepository.shared
    private var startedKey: String?

    @MainActor
    func start(roleId: String?) async {
        let key = roleId ?? ""
        if startedKey == key { return }
        startedKey = key
        let bootstrap = AuthRepository.shared.bootstrap
        let organizationId = TeamScope.resolveOrganizationId(bootstrap, eventId: nil)
        state.roleId = roleId
        state.isNew = roleId == nil
        state.canWrite = TeamScope.canManage(bootstrap)
        state.organizationId = organizationId
        state.organizationName = TeamScope.organizationName(bootstrap, organizationId: organizationId)
        await load()
    }

    @MainActor
    func load() async {
        state.loading = true
        state.error = nil
        state.forbidden = false
        state.offline = false
        state.notFound = false
        do {
            let catalog = try await repository.catalog()
            guard let roleId = state.roleId else {
                state.loading = false
                state.catalog = catalog
                return
            }
            let role = try await repository.roles(organizationId: state.organizationId).first { $0.id == roleId }
            guard let role else {
                state.loading = false
                state.catalog = catalog
                state.notFound = true
                return
            }
            state.loading = false
            state.catalog = catalog
            state.name = role.name
            state.roleDescription = role.description ?? ""
            state.permissions = Set(role.permissions)
            state.usersCount = role.usersCount
        } catch {
            state.loading = false
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = error.toUserMessage(fallback: "No se pudo cargar el rol.")
        }
    }

    func setName(_ value: String) {
        state.name = value
        state.nameError = nil
        state.actionError = nil
    }

    func setDescription(_ value: String) {
        state.roleDescription = value
        state.actionError = nil
    }

    func togglePermission(_ key: String) {
        if state.permissions.contains(key) {
            state.permissions.remove(key)
        } else {
            state.permissions.insert(key)
        }
        state.permissionsError = nil
        state.actionError = nil
    }

    func askDelete() {
        state.askingDelete = true
        state.actionError = nil
    }

    func dismissDelete() {
        guard !state.deleting else { return }
        state.askingDelete = false
    }

    /// - Returns: `true` si quedó guardado y la pantalla puede cerrarse.
    @MainActor
    func save() async -> Bool {
        guard !state.saving, !state.deleting else { return false }
        let name = state.name.trimmingCharacters(in: .whitespacesAndNewlines)
        if name.count < 2 {
            state.nameError = "El nombre tiene al menos 2 caracteres."
            return false
        }
        if name.count > 80 {
            state.nameError = "Máximo 80 caracteres."
            return false
        }
        if state.roleDescription.trimmingCharacters(in: .whitespacesAndNewlines).count > 300 {
            state.actionError = "La descripción no puede pasar de 300 caracteres."
            return false
        }
        if state.permissions.isEmpty {
            state.permissionsError = "Elige al menos un permiso: un rol vacío no sirve de nada."
            return false
        }
        state.saving = true
        state.actionError = nil
        do {
            let permissions = state.permissions.sorted()
            if let roleId = state.roleId {
                _ = try await repository.updateRole(
                    roleId: roleId,
                    name: name,
                    description: state.roleDescription,
                    permissions: permissions,
                    organizationId: state.organizationId
                )
            } else {
                _ = try await repository.createRole(
                    name: name,
                    description: state.roleDescription,
                    permissions: permissions,
                    organizationId: state.organizationId
                )
            }
            state.saving = false
            return true
        } catch {
            state.saving = false
            state.actionError = error.toUserMessage(fallback: "No se pudo guardar el rol.")
            return false
        }
    }

    /// - Returns: `true` si el rol dejó de existir.
    @MainActor
    func delete() async -> Bool {
        guard let roleId = state.roleId, !state.deleting, !state.saving else { return false }
        state.deleting = true
        state.actionError = nil
        do {
            try await repository.deleteRole(roleId: roleId, organizationId: state.organizationId)
            state.deleting = false
            state.askingDelete = false
            return true
        } catch {
            state.deleting = false
            state.actionError = error.toUserMessage(fallback: "No se pudo borrar el rol.")
            return false
        }
    }
}

/// Alta y edición de un rol personalizado. El borrado lo decide el servidor: si
/// el rol lo usa alguien, responde con su propio motivo y aquí se enseña tal cual.
struct RoleEditorView: View {

    let roleId: String?

    @StateObject private var viewModel = RoleEditorViewModel()
    @ObservedObject private var network = NetworkMonitor.shared
    @Environment(\.dismiss) private var dismiss

    init(roleId: String?) {
        self.roleId = roleId
    }

    private var state: RoleEditorUiState { viewModel.state }

    private var isEditable: Bool {
        state.canWrite && network.isOnline && !state.saving && !state.deleting
    }

    var body: some View {
        EbtModuleScaffold(
            title: state.isNew ? "Nuevo rol" : (state.name.isEmpty ? "Rol" : state.name),
            context: state.organizationName,
            onBack: { dismiss() }
        ) {
            content
        }
        .topExtra {
            if !network.isOnline {
                EbtSyncBar("Sin conexión: solo lectura.", tone: .warning)
            }
        }
        .bottomBar {
            if state.catalog != nil && state.canWrite && !state.notFound {
                VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                    if let error = state.actionError, !error.isEmpty {
                        Text(error)
                            .font(.caption)
                            .foregroundStyle(EbtColors.danger)
                    }
                    EbtPrimaryButton(
                        state.isNew ? "Crear rol" : "Guardar cambios",
                        isEnabled: network.isOnline && !state.saving && !state.deleting,
                        isLoading: state.saving
                    ) {
                        Task { if await viewModel.save() { dismiss() } }
                    }
                }
                .padding(EbtDimens.gutter)
                .columna()
            }
        }
        .task(id: roleId) {
            await viewModel.start(roleId: roleId)
        }
        .alert("Eliminar el rol", isPresented: deleteBinding) {
            Button("Eliminar", role: .destructive) {
                Task { if await viewModel.delete() { dismiss() } }
            }
            Button("Cancelar", role: .cancel) { viewModel.dismissDelete() }
        } message: {
            Text("«\(state.name)» dejará de existir. Esta acción no se puede deshacer.")
        }
    }

    private var deleteBinding: Binding<Bool> {
        Binding(
            get: { viewModel.state.askingDelete },
            set: { showing in if !showing { viewModel.dismissDelete() } }
        )
    }

    @ViewBuilder
    private var content: some View {
        TeamStateHost(
            loading: state.loading,
            forbidden: state.forbidden || (!state.canWrite && !state.loading),
            offline: state.offline,
            error: state.error,
            isEmpty: state.catalog == nil || state.notFound,
            loadingMessage: "Cargando el rol…",
            forbiddenWhat: "los roles de esta organización",
            emptyTitle: state.notFound ? "El rol ya no existe" : "Sin catálogo de permisos",
            emptyBody: state.notFound
                ? "Alguien lo borró mientras lo abrías."
                : "No se pudo leer qué permisos existen.",
            emptyActionLabel: state.notFound ? "Volver" : "Reintentar",
            onEmptyAction: state.notFound ? { dismiss() } : { Task { await viewModel.load() } },
            onRetry: { Task { await viewModel.load() } }
        ) {
            if let catalog = state.catalog {
                form(catalog)
            }
        }
    }

    private func form(_ catalog: PermissionCatalog) -> some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                TeamSectionCard(title: "Identidad", subtitle: "Cómo lo verá quien asigne permisos.") {
                    EbtTextField(
                        "Nombre del rol",
                        text: Binding(get: { viewModel.state.name }, set: { viewModel.setName($0) }),
                        error: state.nameError,
                        hint: "Cajero de barra, Supervisor de puerta…",
                        isEnabled: isEditable
                    )
                    EbtTextField(
                        "Descripción (opcional)",
                        text: Binding(get: { viewModel.state.roleDescription }, set: { viewModel.setDescription($0) }),
                        hint: "Máximo 300 caracteres.",
                        isEnabled: isEditable,
                        submitLabel: .done
                    )
                }

                TeamSectionCard(title: "Permisos del rol", subtitle: "Es la base que tendrá quien lo lleve puesto.") {
                    if let error = state.permissionsError {
                        Text(error)
                            .font(.caption)
                            .foregroundStyle(EbtColors.danger)
                    }
                    PermissionStateList(
                        catalog: catalog,
                        base: [],
                        draft: PolicyDraft(grants: state.permissions),
                        isEditable: isEditable,
                        showsOrigin: false,
                        onToggle: { viewModel.togglePermission($0) }
                    )
                }

                if !state.isNew {
                    TeamSectionCard(title: "Uso", subtitle: usageSubtitle) {
                        if state.usersCount == 0 {
                            EbtDangerButton("Eliminar rol", isEnabled: isEditable) {
                                viewModel.askDelete()
                            }
                        } else {
                            Text("Para borrarlo, primero cambia de rol a quien lo tenga: el servidor no deja dejar cuentas sin alcance.")
                                .font(.caption)
                                .foregroundStyle(EbtColors.muted)
                        }
                    }
                }
            }
            .padding(.top, 8)
            .padding(.bottom, 32)
            .columna()
        }
    }

    private var usageSubtitle: String {
        switch state.usersCount {
        case 0: return "Nadie lo lleva puesto."
        case 1: return "Lo lleva 1 usuario."
        default: return "Lo llevan \(state.usersCount) usuarios."
        }
    }
}
