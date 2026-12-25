import SwiftUI

private enum CreateMemberField {
    static let firstName = "firstName"
    static let lastName = "lastName"
    static let email = "email"
    static let password = "password"
    static let role = "role"
    static let events = "events"
}

struct CreateMemberUiState: Equatable, Sendable {
    var loading = true
    var error: String?
    var forbidden = false
    var offline = false
    var catalog: PermissionCatalog?
    var roles: [CustomRole] = []
    var orgEvents: [EventCard] = []
    var organizationId: String?
    var organizationName: String?
    var canWrite = false
    var firstName = ""
    var lastName = ""
    var email = ""
    var password = ""
    var showPassword = false
    var role: String?
    var eventScoped = false
    var selectedEvents: Set<String> = []
    var stations: [String: String] = [:]
    var draft: PolicyDraft = .empty
    var submitting = false
    var submitError: String?
    var fieldErrors: [String: String] = [:]

    var base: Set<String> {
        guard let role, let catalog else { return [] }
        return catalog.base(of: role) ?? []
    }
}

final class CreateMemberViewModel: ObservableObject {

    @Published private(set) var state = CreateMemberUiState()

    private let repository = TeamRepository.shared
    private var startedKey: String?

    @MainActor
    func start(eventId: String?) async {
        let key = eventId ?? ""
        if startedKey == key { return }
        startedKey = key
        let bootstrap = AuthRepository.shared.bootstrap
        let organizationId = TeamScope.resolveOrganizationId(bootstrap, eventId: eventId)
        let events = TeamScope.events(bootstrap, organizationId: organizationId)
        let preselected = events.first { $0.id == eventId }?.id
        state.canWrite = TeamScope.canManage(bootstrap)
        state.organizationId = organizationId
        state.organizationName = TeamScope.organizationName(bootstrap, organizationId: organizationId)
        state.orgEvents = events
        state.selectedEvents = preselected.map { Set([$0]) } ?? []
        state.eventScoped = preselected != nil
        await load()
    }

    @MainActor
    func load() async {
        state.loading = true
        state.error = nil
        state.forbidden = false
        state.offline = false
        do {
            let catalog = try await repository.catalog()
            let roles = (try? await repository.roles(organizationId: state.organizationId)) ?? []
            state.loading = false
            state.catalog = catalog
            state.roles = roles
            state.role = state.role ?? catalog.roles.first?.role
        } catch {
            state.loading = false
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = error.toUserMessage(fallback: "No se pudo cargar el catálogo de permisos.")
        }
    }

    // MARK: Campos

    func setFirstName(_ value: String) { edit { $0.firstName = value } }
    func setLastName(_ value: String) { edit { $0.lastName = value } }
    func setEmail(_ value: String) { edit { $0.email = value } }
    func setPassword(_ value: String) { edit { $0.password = value } }

    func toggleShowPassword() {
        state.showPassword.toggle()
    }

    /// Contraseña generada con el generador criptográfico del sistema. El
    /// alfabeto excluye caracteres que se confunden al dictarla por teléfono
    /// (l, I, 1, O, 0), que es como llega de verdad al cajero.
    func generatePassword() {
        let alphabet = Array("abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789@#%+=")
        var generated = ""
        for _ in 0..<14 {
            generated.append(alphabet[Int.random(in: 0..<alphabet.count)])
        }
        edit {
            $0.password = generated
            $0.showPassword = true
        }
    }

    /// Cambiar de rol cambia la base: la política afinada se reinicia a propósito.
    func setRole(_ role: String) {
        edit {
            $0.role = role
            $0.draft = .empty
        }
    }

    func setEventScoped(_ value: Bool) { edit { $0.eventScoped = value } }

    func toggleEvent(_ eventId: String) {
        edit { current in
            if current.selectedEvents.contains(eventId) {
                current.selectedEvents.remove(eventId)
                current.stations.removeValue(forKey: eventId)
            } else {
                current.selectedEvents.insert(eventId)
            }
        }
    }

    func setStation(eventId: String, station: String) {
        edit { $0.stations[eventId] = station }
    }

    func togglePermission(_ key: String) {
        edit { current in
            current.draft = current.draft.toggling(key, base: current.base)
        }
    }

    func applyRolePreset(_ role: CustomRole) {
        edit { current in
            current.draft = current.draft.matching(role.permissions, base: current.base)
        }
    }

    private func edit(_ transform: (inout CreateMemberUiState) -> Void) {
        var next = state
        transform(&next)
        next.submitError = nil
        state = next
    }

    // MARK: Alta

    /// - Returns: `true` si la cuenta quedó creada.
    @MainActor
    func submit() async -> Bool {
        guard !state.submitting else { return false }
        let errors = validate()
        if !errors.isEmpty {
            state.fieldErrors = errors
            state.submitError = "Revisa los datos marcados."
            return false
        }
        state.submitting = true
        state.submitError = nil
        state.fieldErrors = [:]
        do {
            _ = try await repository.create(
                CreateTeamMemberRequest(
                    email: state.email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
                    password: state.password,
                    firstName: state.firstName.trimmingCharacters(in: .whitespacesAndNewlines),
                    lastName: state.lastName.trimmingCharacters(in: .whitespacesAndNewlines),
                    role: state.role ?? "",
                    eventScoped: state.eventScoped,
                    policy: state.draft.isEmpty ? nil : state.draft.toPolicy(),
                    events: state.selectedEvents.isEmpty ? nil : state.selectedEvents.sorted().map { id in
                        let station = state.stations[id]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                        return EventAssignmentInput(eventId: id, station: station.isEmpty ? nil : station)
                    },
                    organizationId: state.organizationId
                )
            )
            state.submitting = false
            return true
        } catch {
            state.submitting = false
            state.submitError = error.toUserMessage(fallback: "No se pudo crear el usuario.")
            return false
        }
    }

    private func validate() -> [String: String] {
        var errors: [String: String] = [:]
        let firstName = state.firstName.trimmingCharacters(in: .whitespacesAndNewlines)
        if firstName.isEmpty {
            errors[CreateMemberField.firstName] = "Escribe el nombre."
        } else if firstName.count > 100 {
            errors[CreateMemberField.firstName] = "Máximo 100 caracteres."
        }
        let lastName = state.lastName.trimmingCharacters(in: .whitespacesAndNewlines)
        if lastName.isEmpty {
            errors[CreateMemberField.lastName] = "Escribe el apellido."
        } else if lastName.count > 100 {
            errors[CreateMemberField.lastName] = "Máximo 100 caracteres."
        }
        let email = state.email.trimmingCharacters(in: .whitespacesAndNewlines)
        let domain = email.split(separator: "@").last.map(String.init) ?? ""
        if !email.contains("@") || !domain.contains(".") || email.count > 255 {
            errors[CreateMemberField.email] = "Escribe un correo válido."
        }
        if state.password.count < 8 {
            errors[CreateMemberField.password] = "Mínimo 8 caracteres."
        } else if state.password.count > 128 {
            errors[CreateMemberField.password] = "Máximo 128 caracteres."
        }
        if (state.role ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            errors[CreateMemberField.role] = "Elige un rol."
        }
        if state.eventScoped && state.selectedEvents.isEmpty {
            errors[CreateMemberField.events] = "Un usuario limitado necesita al menos un evento; si no, no vería nada."
        }
        if state.stations.values.contains(where: { $0.trimmingCharacters(in: .whitespacesAndNewlines).count > 120 }) {
            errors[CreateMemberField.events] = "El nombre de una estación no puede pasar de 120 caracteres."
        }
        return errors
    }
}

/// Alta de una cuenta con su alcance completo en una sola pantalla: rol, si
/// queda limitada a eventos, cuáles, con qué estación y qué permisos se le
/// añaden o quitan. Es literalmente «elegir qué puede y qué no puede hacer».
struct CreateMemberView: View {

    let eventId: String?
    let onCreated: () -> Void

    @StateObject private var viewModel = CreateMemberViewModel()
    @ObservedObject private var network = NetworkMonitor.shared
    @Environment(\.dismiss) private var dismiss

    init(eventId: String?, onCreated: @escaping () -> Void) {
        self.eventId = eventId
        self.onCreated = onCreated
    }

    private var state: CreateMemberUiState { viewModel.state }
    private var isEnabled: Bool { !state.submitting }

    var body: some View {
        EbtModuleScaffold(
            title: "Nuevo usuario",
            context: state.organizationName,
            onBack: { dismiss() }
        ) {
            content
        }
        .topExtra {
            if !network.isOnline {
                EbtSyncBar("Sin conexión: no se puede crear la cuenta.", tone: .warning)
            }
        }
        .bottomBar {
            if state.catalog != nil && state.canWrite {
                VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                    if let error = state.submitError, !error.isEmpty {
                        Text(error)
                            .font(.caption)
                            .foregroundStyle(EbtColors.danger)
                    }
                    EbtPrimaryButton(
                        "Crear usuario",
                        isEnabled: network.isOnline && !state.submitting,
                        isLoading: state.submitting
                    ) {
                        Task { if await viewModel.submit() { onCreated() } }
                    }
                }
                .padding(EbtDimens.gutter)
                .columna()
            }
        }
        .task(id: eventId) {
            await viewModel.start(eventId: eventId)
        }
    }

    @ViewBuilder
    private var content: some View {
        TeamStateHost(
            loading: state.loading,
            forbidden: state.forbidden || (!state.canWrite && !state.loading),
            offline: state.offline,
            error: state.error,
            isEmpty: state.catalog == nil,
            loadingMessage: "Cargando el catálogo de permisos…",
            forbiddenWhat: "el alta de usuarios",
            emptyTitle: "Sin catálogo de permisos",
            emptyBody: "No se pudo leer qué permisos existen, así que no se puede crear una cuenta con criterio.",
            emptyActionLabel: "Reintentar",
            onEmptyAction: { Task { await viewModel.load() } },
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
                accountCard
                roleCard(catalog)
                eventsCard
                permissionsCard(catalog)
            }
            .padding(.top, 8)
            .padding(.bottom, 32)
            .columna()
        }
    }

    // MARK: Datos de la cuenta

    private var accountCard: some View {
        TeamSectionCard(title: "Datos de la cuenta", subtitle: "Con esto entra a la app.") {
            EbtTextField(
                "Nombre",
                text: Binding(get: { viewModel.state.firstName }, set: { viewModel.setFirstName($0) }),
                error: state.fieldErrors[CreateMemberField.firstName],
                isEnabled: isEnabled
            )
            EbtTextField(
                "Apellido",
                text: Binding(get: { viewModel.state.lastName }, set: { viewModel.setLastName($0) }),
                error: state.fieldErrors[CreateMemberField.lastName],
                isEnabled: isEnabled
            )
            EbtTextField(
                "Correo",
                text: Binding(get: { viewModel.state.email }, set: { viewModel.setEmail($0) }),
                error: state.fieldErrors[CreateMemberField.email],
                isEnabled: isEnabled,
                keyboard: .emailAddress,
                contentType: .username
            )
            EbtTextField(
                "Contraseña",
                text: Binding(get: { viewModel.state.password }, set: { viewModel.setPassword($0) }),
                error: state.fieldErrors[CreateMemberField.password],
                hint: "Mínimo 8 caracteres. Compártesela por un canal seguro.",
                isSecure: !state.showPassword,
                isEnabled: isEnabled,
                submitLabel: .done
            )
            HStack(spacing: EbtDimens.gap) {
                EbtTextButton(state.showPassword ? "Ocultar contraseña" : "Mostrar contraseña") {
                    viewModel.toggleShowPassword()
                }
                EbtTextButton("Generar una contraseña") {
                    viewModel.generatePassword()
                }
                Spacer(minLength: 0)
            }
        }
    }

    // MARK: Rol

    private func roleCard(_ catalog: PermissionCatalog) -> some View {
        TeamSectionCard(title: "Rol", subtitle: "Fija la base de permisos y hasta dónde puede llegar.") {
            ForEach(catalog.roles) { role in
                TeamRadioRow(
                    title: role.label,
                    subtitle: "\(role.basePermissions.count) permisos de base",
                    isSelected: state.role == role.role,
                    onTap: { viewModel.setRole(role.role) }
                )
            }
            if let error = state.fieldErrors[CreateMemberField.role] {
                Text(error)
                    .font(.caption)
                    .foregroundStyle(EbtColors.danger)
            }
            if !state.base.isEmpty {
                EbtEyebrow("Trae de base")
                    .padding(.top, EbtDimens.gapSmall)
                Text(state.base.map { catalog.label(of: $0) }.sorted().joined(separator: " · "))
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
            }
        }
    }

    // MARK: Eventos

    private var eventsCard: some View {
        TeamSectionCard(title: "Eventos", subtitle: "A qué entra y con qué estación.") {
            TeamSwitchRow(
                title: "Limitar a eventos",
                subtitle: "Activado, solo verá los que marques abajo.",
                isOn: state.eventScoped,
                isEnabled: isEnabled,
                onChange: { viewModel.setEventScoped($0) }
            )
            if let error = state.fieldErrors[CreateMemberField.events] {
                Text(error)
                    .font(.caption)
                    .foregroundStyle(EbtColors.danger)
            }
            if state.orgEvents.isEmpty {
                Text("La organización todavía no tiene eventos que asignar.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
            } else {
                ForEach(state.orgEvents) { event in
                    TeamCheckRow(
                        title: event.title,
                        subtitle: EbtFormat.eventDate(event.startsAt),
                        isOn: state.selectedEvents.contains(event.id),
                        isEnabled: isEnabled,
                        onChange: { _ in viewModel.toggleEvent(event.id) }
                    )
                    if state.selectedEvents.contains(event.id) {
                        EbtTextField(
                            "Estación en \(event.title)",
                            text: Binding(
                                get: { viewModel.state.stations[event.id] ?? "" },
                                set: { viewModel.setStation(eventId: event.id, station: $0) }
                            ),
                            hint: "Opcional: Puerta 3, Taquilla 1…",
                            isEnabled: isEnabled,
                            submitLabel: .done
                        )
                        .padding(.leading, 32)
                        .padding(.bottom, EbtDimens.gapSmall)
                    }
                }
            }
        }
    }

    // MARK: Permisos

    private func permissionsCard(_ catalog: PermissionCatalog) -> some View {
        TeamSectionCard(
            title: "Permisos",
            subtitle: "Sobre la base del rol: enciende para conceder, apaga para retirar."
        ) {
            if !state.roles.isEmpty {
                EbtEyebrow("Igualar a un rol personalizado")
                Text("Copia los permisos de ese rol a esta cuenta; luego puedes afinar uno a uno.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                ForEach(state.roles) { role in
                    TeamRadioRow(
                        title: role.name,
                        subtitle: role.description
                            ?? (role.permissions.count == 1 ? "1 permiso" : "\(role.permissions.count) permisos"),
                        isSelected: state.draft.effective(base: state.base) == Set(role.permissions),
                        onTap: { viewModel.applyRolePreset(role) }
                    )
                }
            }
            PermissionStateList(
                catalog: catalog,
                base: state.base,
                draft: state.draft,
                isEditable: isEnabled && state.role != nil,
                onToggle: { viewModel.togglePermission($0) }
            )
            .padding(.top, state.roles.isEmpty ? 0 : EbtDimens.gap)
        }
    }
}
