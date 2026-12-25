import SwiftUI

/// Lo que hay abierto encima del detalle. Vive en el estado para sobrevivir a
/// giros y recomposiciones.
enum MemberDialog: Equatable, Sendable {
    case none
    case scope(enable: Bool)
    case policy(draft: PolicyDraft)
    case pickEvent
    case assignment(eventId: String, title: String, station: String, draft: PolicyDraft, isNew: Bool)
    case removeEvent(eventId: String, title: String)

    var isConfirm: Bool {
        switch self {
        case .scope, .removeEvent: return true
        default: return false
        }
    }

    var isSheet: Bool {
        switch self {
        case .policy, .pickEvent, .assignment: return true
        default: return false
        }
    }
}

struct MemberDetailUiState: Equatable, Sendable {
    var loading = true
    var refreshing = false
    var error: String?
    var forbidden = false
    var offline = false
    var member: TeamMember?
    var catalog: PermissionCatalog?
    var roles: [CustomRole] = []
    var orgEvents: [EventCard] = []
    var canWrite = false
    var organizationId: String?
    var organizationName: String?
    var focusedEventId: String?
    var saving = false
    var actionError: String?
    var dialog: MemberDialog = .none

    /// Eventos de la organización que el miembro todavía no tiene.
    var assignableEvents: [EventCard] {
        let taken = Set((member?.events ?? []).map(\.eventId))
        return orgEvents.filter { !taken.contains($0.id) }
    }

    /// Los asignados, con el evento desde el que entramos primero.
    var memberEvents: [MemberEvent] {
        (member?.events ?? []).sorted { left, right in
            (left.eventId == focusedEventId ? 1 : 0) > (right.eventId == focusedEventId ? 1 : 0)
        }
    }
}

final class MemberDetailViewModel: ObservableObject {

    @Published private(set) var state = MemberDetailUiState()

    private let repository = TeamRepository.shared
    private var startedKey: String?
    private var userId = ""
    private var eventId: String?

    @MainActor
    func start(userId: String, eventId: String?) async {
        let key = "\(userId)|\(eventId ?? "")"
        if startedKey == key { return }
        startedKey = key
        self.userId = userId
        self.eventId = eventId
        let bootstrap = AuthRepository.shared.bootstrap
        let organizationId = TeamScope.resolveOrganizationId(bootstrap, eventId: eventId)
        state.canWrite = TeamScope.canManage(bootstrap)
        state.organizationId = organizationId
        state.organizationName = TeamScope.organizationName(bootstrap, organizationId: organizationId)
        state.orgEvents = TeamScope.events(bootstrap, organizationId: organizationId)
        state.focusedEventId = eventId
        await load(refreshing: false)
    }

    @MainActor
    func load(refreshing: Bool) async {
        state.loading = !refreshing && state.member == nil
        state.refreshing = refreshing
        state.error = nil
        state.forbidden = false
        state.offline = false
        do {
            let catalog = try await repository.catalog()
            let member = try await repository.member(
                organizationId: state.organizationId,
                eventId: nil,
                userId: userId
            )
            let roles = (try? await repository.roles(organizationId: state.organizationId)) ?? []
            state.loading = false
            state.refreshing = false
            state.catalog = catalog
            state.member = member
            state.roles = roles
            state.error = member == nil ? "Este usuario ya no está en el equipo de la organización." : nil
        } catch {
            state.loading = false
            state.refreshing = false
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = error.toUserMessage(fallback: "No se pudo cargar el usuario.")
        }
    }

    // MARK: Diálogos

    func dismissDialog() {
        guard !state.saving else { return }
        state.dialog = .none
        state.actionError = nil
    }

    func askScope(enable: Bool) {
        state.dialog = .scope(enable: enable)
        state.actionError = nil
    }

    func openPolicyEditor() {
        guard let member = state.member else { return }
        state.dialog = .policy(draft: PolicyDraft(policy: member.policy))
        state.actionError = nil
    }

    func setPolicyDraft(_ draft: PolicyDraft) {
        guard case .policy = state.dialog else { return }
        state.dialog = .policy(draft: draft)
    }

    func openEventPicker() {
        state.dialog = .pickEvent
        state.actionError = nil
    }

    func openNewAssignment(_ event: EventCard) {
        state.dialog = .assignment(
            eventId: event.id,
            title: event.title,
            station: "",
            draft: .empty,
            isNew: true
        )
        state.actionError = nil
    }

    func openAssignment(_ assignment: MemberEvent) {
        state.dialog = .assignment(
            eventId: assignment.eventId,
            title: assignment.title ?? assignment.eventId,
            station: assignment.station ?? "",
            draft: PolicyDraft(grants: assignment.grants, revokes: assignment.revokes),
            isNew: false
        )
        state.actionError = nil
    }

    func setAssignmentStation(_ station: String) {
        guard case .assignment(let eventId, let title, _, let draft, let isNew) = state.dialog else { return }
        state.dialog = .assignment(eventId: eventId, title: title, station: station, draft: draft, isNew: isNew)
    }

    func setAssignmentDraft(_ draft: PolicyDraft) {
        guard case .assignment(let eventId, let title, let station, _, let isNew) = state.dialog else { return }
        state.dialog = .assignment(eventId: eventId, title: title, station: station, draft: draft, isNew: isNew)
    }

    func askRemoveEvent(_ assignment: MemberEvent) {
        state.dialog = .removeEvent(eventId: assignment.eventId, title: assignment.title ?? assignment.eventId)
        state.actionError = nil
    }

    // MARK: Acciones

    @MainActor
    func confirmScope() async {
        guard case .scope(let enable) = state.dialog else { return }
        await mutate {
            try await self.repository.updateScope(
                userId: self.userId,
                body: UpdateScopeRequest(eventScoped: enable, organizationId: self.state.organizationId)
            )
        }
    }

    @MainActor
    func savePolicy() async {
        guard case .policy(let draft) = state.dialog else { return }
        await mutate {
            try await self.repository.updateScope(
                userId: self.userId,
                body: UpdateScopeRequest(policy: draft.toPolicy(), organizationId: self.state.organizationId)
            )
        }
    }

    @MainActor
    func saveAssignment() async {
        guard case .assignment(let eventId, _, let station, let draft, _) = state.dialog else { return }
        let clean = station.trimmingCharacters(in: .whitespacesAndNewlines)
        await mutate {
            try await self.repository.upsertAssignment(
                userId: self.userId,
                eventId: eventId,
                body: UpsertAssignmentRequest(
                    station: clean.isEmpty ? nil : clean,
                    grants: draft.grants.sorted(),
                    revokes: draft.revokes.sorted(),
                    organizationId: self.state.organizationId
                )
            )
        }
    }

    @MainActor
    func confirmRemoveEvent() async {
        guard case .removeEvent(let eventId, _) = state.dialog else { return }
        await mutate {
            try await self.repository.removeAssignment(
                userId: self.userId,
                eventId: eventId,
                organizationId: self.state.organizationId
            )
        }
    }

    /// Toda acción de escritura: mismo guardado, mismo error del servidor tal cual.
    @MainActor
    private func mutate(_ block: @escaping () async throws -> TeamMember) async {
        guard !state.saving else { return }
        state.saving = true
        state.actionError = nil
        do {
            let updated = try await block()
            state.saving = false
            state.member = updated
            state.dialog = .none
            state.actionError = nil
        } catch {
            state.saving = false
            state.actionError = error.toUserMessage(fallback: "No se pudo guardar el cambio.")
        }
    }
}

/// Ficha de un usuario: de dónde sale cada permiso que tiene, a qué eventos
/// llega y con qué estación. Todo lo que se edita aquí lo vuelve a resolver la
/// API; la pantalla solo enseña el resultado antes de mandarlo.
struct MemberDetailView: View {

    let userId: String
    let eventId: String?

    @StateObject private var viewModel = MemberDetailViewModel()
    @ObservedObject private var network = NetworkMonitor.shared
    @Environment(\.dismiss) private var dismiss

    init(userId: String, eventId: String?) {
        self.userId = userId
        self.eventId = eventId
    }

    private var state: MemberDetailUiState { viewModel.state }
    private var isEditable: Bool { state.canWrite && network.isOnline }

    var body: some View {
        EbtModuleScaffold(
            title: state.member?.displayName ?? "Usuario",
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
        .task(id: userId) {
            await viewModel.start(userId: userId, eventId: eventId)
        }
        .alert(confirmTitle, isPresented: confirmBinding) {
            Button(confirmLabel, role: confirmIsDanger ? .destructive : nil) {
                Task { await runConfirm() }
            }
            Button("Cancelar", role: .cancel) { viewModel.dismissDialog() }
        } message: {
            Text(confirmMessage)
        }
        .fullScreenCover(isPresented: sheetBinding) {
            dialogSheet
        }
    }

    @ViewBuilder
    private var content: some View {
        TeamStateHost(
            loading: state.loading,
            forbidden: state.forbidden,
            offline: state.offline,
            error: state.error,
            isEmpty: state.member == nil || state.catalog == nil,
            loadingMessage: "Cargando el usuario…",
            forbiddenWhat: "la ficha de este usuario",
            emptyTitle: "Usuario no disponible",
            emptyBody: "No aparece en el equipo de esta organización.",
            emptyActionLabel: "Volver",
            onEmptyAction: { dismiss() },
            onRetry: { Task { await viewModel.load(refreshing: false) } }
        ) {
            if let member = state.member, let catalog = state.catalog {
                memberBody(member: member, catalog: catalog)
            }
        }
    }

    private func memberBody(member: TeamMember, catalog: PermissionCatalog) -> some View {
        let base = Set(member.basePermissions)
        let draft = PolicyDraft(policy: member.policy)
        let origin = baseOrigin(of: member, catalog: catalog, roles: state.roles)

        return ScrollView {
            EbtTablero {
                MemberHeaderCard(member: member)

                TeamSectionCard(
                    title: "Alcance",
                    subtitle: member.eventScoped
                        ? "Solo ve los eventos que tiene asignados."
                        : "Ve todos los eventos de la organización."
                ) {
                    TeamSwitchRow(
                        title: "Limitar a eventos",
                        subtitle: "Con esto activado, entra y solo ve lo de sus eventos.",
                        isOn: member.eventScoped,
                        isEnabled: isEditable && !state.saving,
                        onChange: { viewModel.askScope(enable: $0) }
                    )
                    if member.eventScoped && member.events.isEmpty {
                        Text("Está limitado y no tiene ningún evento: no verá nada hasta que le asignes uno.")
                            .font(.caption)
                            .foregroundStyle(EbtColors.warning)
                    }
                }
                .celda()

                TeamSectionCard(
                    title: "Permisos en la organización",
                    subtitle: baseSubtitle(origin: origin, member: member)
                ) {
                    PermissionStateList(catalog: catalog, base: base, draft: draft, isEditable: false)
                    if isEditable {
                        EbtSecondaryButton("Editar permisos", isEnabled: !state.saving) {
                            viewModel.openPolicyEditor()
                        }
                        .padding(.top, EbtDimens.gap)
                    }
                }
                .celda()

                TeamSectionCard(
                    title: "Eventos asignados",
                    subtitle: member.events.isEmpty
                        ? "Sin eventos propios."
                        : "\(member.events.count) con su estación y sus permisos."
                ) {
                    if member.events.isEmpty {
                        Text("Todavía no tiene ningún evento asignado.")
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                    }
                }
                .celda()

                ForEach(state.memberEvents) { assignment in
                    AssignmentCard(
                        assignment: assignment,
                        catalog: catalog,
                        isHighlighted: assignment.eventId == state.focusedEventId,
                        isEditable: isEditable && !state.saving,
                        onOpen: { viewModel.openAssignment(assignment) },
                        onRemove: { viewModel.askRemoveEvent(assignment) }
                    )
                    .celda()
                }

                if isEditable {
                    VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                        EbtSecondaryButton(
                            "Asignar evento",
                            isEnabled: !state.saving && !state.assignableEvents.isEmpty
                        ) {
                            viewModel.openEventPicker()
                        }
                        if state.assignableEvents.isEmpty {
                            Text("Ya tiene todos los eventos de la organización.")
                                .font(.caption)
                                .foregroundStyle(EbtColors.faint)
                        }
                    }
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.vertical, EbtDimens.gap)
                }
            }
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(refreshing: true) }
    }

    private func baseSubtitle(origin: BaseOrigin, member: TeamMember) -> String {
        if origin.isCustom, let roleName = origin.roleName {
            return "Base: rol personalizado «\(roleName)»"
        }
        if origin.isCustom {
            return "Base: un rol personalizado de la organización"
        }
        return "Base: \(member.roleLabel ?? member.role)"
    }

    // MARK: Confirmaciones

    private var confirmBinding: Binding<Bool> {
        Binding(
            get: { viewModel.state.dialog.isConfirm },
            set: { showing in if !showing { viewModel.dismissDialog() } }
        )
    }

    private var confirmTitle: String {
        switch state.dialog {
        case .scope(let enable): return enable ? "Limitar a sus eventos" : "Quitar la limitación"
        case .removeEvent: return "Quitar el evento"
        default: return ""
        }
    }

    private var confirmMessage: String {
        let name = state.member?.displayName ?? "El usuario"
        switch state.dialog {
        case .scope(let enable):
            return enable
                ? "\(name) dejará de ver la organización entera y solo entrará a los eventos que tenga asignados."
                : "\(name) pasará a ver todos los eventos de la organización."
        case .removeEvent(_, let title):
            return "\(name) dejará de alcanzar «\(title)» y perderá la estación que tenía ahí."
        default:
            return state.actionError ?? ""
        }
    }

    private var confirmLabel: String {
        switch state.dialog {
        case .scope(let enable): return enable ? "Limitar" : "Quitar límite"
        case .removeEvent: return "Quitar"
        default: return "Aceptar"
        }
    }

    private var confirmIsDanger: Bool {
        switch state.dialog {
        case .scope(let enable): return enable
        case .removeEvent: return true
        default: return false
        }
    }

    private func runConfirm() async {
        switch state.dialog {
        case .scope: await viewModel.confirmScope()
        case .removeEvent: await viewModel.confirmRemoveEvent()
        default: break
        }
    }

    // MARK: Hojas

    private var sheetBinding: Binding<Bool> {
        Binding(
            get: { viewModel.state.dialog.isSheet },
            set: { showing in if !showing { viewModel.dismissDialog() } }
        )
    }

    @ViewBuilder
    private var dialogSheet: some View {
        if let member = state.member, let catalog = state.catalog {
            switch state.dialog {
            case .policy(let draft):
                policySheet(member: member, catalog: catalog, draft: draft)
            case .pickEvent:
                pickEventSheet
            case .assignment(_, let title, let station, let draft, let isNew):
                assignmentSheet(member: member, catalog: catalog, title: title, station: station, draft: draft, isNew: isNew)
            default:
                EmptyView()
            }
        }
    }

    private func policySheet(member: TeamMember, catalog: PermissionCatalog, draft: PolicyDraft) -> some View {
        let base = Set(member.basePermissions)
        return TeamSheet(
            title: "Permisos de \(member.displayName)",
            subtitle: "Enciende lo que quieras concederle y apaga lo que quieras retirarle.",
            confirmLabel: "Guardar",
            onConfirm: { Task { await viewModel.savePolicy() } },
            busy: state.saving,
            error: state.actionError,
            onDismiss: { viewModel.dismissDialog() }
        ) {
            RolePresetPicker(roles: state.roles) { role in
                viewModel.setPolicyDraft(draft.matching(role.permissions, base: base))
            }
            PermissionStateList(
                catalog: catalog,
                base: base,
                draft: draft,
                isEditable: !state.saving,
                onToggle: { key in viewModel.setPolicyDraft(draft.toggling(key, base: base)) }
            )
        }
    }

    private var pickEventSheet: some View {
        TeamSheet(
            title: "Asignar evento",
            subtitle: "Elige a qué evento entra.",
            error: state.actionError,
            onDismiss: { viewModel.dismissDialog() }
        ) {
            if state.assignableEvents.isEmpty {
                EbtEmpty("Sin eventos por asignar", body: "Ya tiene todos los eventos de la organización.")
            } else {
                ForEach(state.assignableEvents) { event in
                    EbtRow(
                        title: event.title,
                        subtitle: EbtFormat.eventDate(event.startsAt),
                        action: { viewModel.openNewAssignment(event) },
                        showsChevron: true
                    )
                    EbtRowDivider()
                }
            }
        }
    }

    private func assignmentSheet(
        member: TeamMember,
        catalog: PermissionCatalog,
        title: String,
        station: String,
        draft: PolicyDraft,
        isNew: Bool
    ) -> some View {
        let base = Set(member.permissions)
        return TeamSheet(
            title: title,
            subtitle: isNew
                ? "Estación y permisos dentro de este evento."
                : "Ajusta su estación y sus permisos aquí.",
            confirmLabel: isNew ? "Asignar" : "Guardar",
            onConfirm: { Task { await viewModel.saveAssignment() } },
            busy: state.saving,
            error: state.actionError,
            onDismiss: { viewModel.dismissDialog() }
        ) {
            EbtTextField(
                "Estación (opcional)",
                text: Binding(get: { station }, set: { viewModel.setAssignmentStation($0) }),
                hint: "Puerta 3, Taquilla 1, Barra… Máximo 120 caracteres.",
                isEnabled: !state.saving,
                submitLabel: .done
            )
            EbtEyebrow("Permisos dentro de este evento")
                .padding(.top, EbtDimens.gap)
            Text("Parten de lo que ya tiene en la organización. Lo que cambies aquí solo aplica a este evento.")
                .font(.caption)
                .foregroundStyle(EbtColors.muted)
            PermissionStateList(
                catalog: catalog,
                base: base,
                draft: draft,
                isEditable: !state.saving,
                onToggle: { key in viewModel.setAssignmentDraft(draft.toggling(key, base: base)) }
            )
            .padding(.top, EbtDimens.gapSmall)
        }
    }
}

// MARK: - Piezas

private struct MemberHeaderCard: View {

    let member: TeamMember

    var body: some View {
        EbtCard {
            Text(member.displayName)
                .font(.title3.weight(.semibold))
                .foregroundStyle(EbtColors.paper)
            Text(member.email)
                .font(.subheadline)
                .foregroundStyle(EbtColors.muted)
            HStack(spacing: 6) {
                EbtChip(member.roleLabel?.isEmpty == false ? (member.roleLabel ?? member.role) : member.role, tone: .brand)
                if member.eventScoped {
                    EbtChip("Limitado a eventos", tone: .warning)
                }
                EbtChip(member.active ? "Activo" : "Inactivo", tone: member.active ? .success : .danger)
                Spacer(minLength: 0)
            }
            .padding(.top, EbtDimens.gap)
            EbtDivider()
                .padding(.vertical, EbtDimens.gapSmall)
            Text(timeline)
                .font(.caption2)
                .foregroundStyle(EbtColors.faint)
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 6)
    }

    private var timeline: String {
        var parts: [String] = []
        if let created = EbtFormat.day(member.createdAt) { parts.append("Alta: \(created)") }
        if let last = EbtFormat.day(member.lastLogin) {
            parts.append("Último acceso: \(last)")
        } else {
            parts.append("Nunca ha entrado")
        }
        return parts.joined(separator: " · ")
    }
}

private struct AssignmentCard: View {

    let assignment: MemberEvent
    let catalog: PermissionCatalog
    let isHighlighted: Bool
    let isEditable: Bool
    let onOpen: () -> Void
    let onRemove: () -> Void

    private var extras: Int { assignment.grants.count + assignment.revokes.count }

    var body: some View {
        EbtCard(padding: 0) {
            EbtRow(
                title: assignment.title ?? assignment.eventId,
                subtitle: subtitle,
                meta: extras == 0
                    ? "Permisos: los de la organización"
                    : "Ajustes propios: \(assignment.grants.count) concedidos, \(assignment.revokes.count) retirados",
                action: isEditable ? onOpen : nil
            ) {
                if isEditable {
                    Button(action: onRemove) {
                        Image(systemName: "trash")
                            .foregroundStyle(EbtColors.danger)
                            .frame(width: 40, height: 40)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Quitar evento")
                }
            }
            if isHighlighted {
                EbtEyebrow("Evento desde el que entraste")
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.bottom, 10)
            }
            if extras > 0 {
                Text(extrasLine)
                    .font(.caption2)
                    .foregroundStyle(EbtColors.faint)
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.bottom, 12)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 6)
    }

    private var subtitle: String? {
        var parts: [String] = []
        if let date = EbtFormat.eventDate(assignment.startsAt) { parts.append(date) }
        if let station = assignment.station, !station.isEmpty { parts.append("Estación: \(station)") }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    private var extrasLine: String {
        let granted = assignment.grants.map { "+ \(catalog.label(of: $0))" }
        let revoked = assignment.revokes.map { "− \(catalog.label(of: $0))" }
        return (granted + revoked).joined(separator: " · ")
    }
}

/// Atajo honesto: deja los permisos igualitos a los de un rol ya definido.
struct RolePresetPicker: View {

    let roles: [CustomRole]
    let onApply: (CustomRole) -> Void

    var body: some View {
        if !roles.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
                EbtEyebrow("Igualar a un rol personalizado")
                Text("Copia los permisos de ese rol a esta cuenta; luego puedes afinar uno a uno.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                ForEach(roles) { role in
                    EbtRow(
                        title: role.name,
                        subtitle: role.description,
                        meta: role.permissions.count == 1 ? "1 permiso" : "\(role.permissions.count) permisos",
                        action: { onApply(role) },
                        showsChevron: true
                    )
                }
                EbtDivider()
                    .padding(.top, EbtDimens.gapSmall)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
