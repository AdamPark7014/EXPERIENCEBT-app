import SwiftUI

// =============================================================================
//  ESTE FICHERO SE BORRA ENTERO.
//
//  Contiene las nueve pantallas que `ModuleRouter` enruta, con la implementación
//  mínima que hace falta para que el núcleo (sesión, cliente HTTP, catálogo,
//  sistema de diseño) compile y se pueda navegar de verdad de punta a punta.
//
//  El agente de funcionalidades escribe las versiones reales en
//  `UI/Platform`, `UI/Event`, `UI/Access`, `UI/Pos` y `UI/Team`, con estos
//  MISMOS nombres y las MISMAS firmas, y BORRA este fichero en el mismo cambio.
//  Si no lo borra, habrá dos declaraciones del mismo tipo y no compila — que es
//  exactamente el aviso que queremos.
//
//  Lo que hay aquí no finge datos: dice qué falta, deja salir de la pantalla y
//  respeta los estados de sesión y de red. Ningún botón sin acción.
// =============================================================================

/// Marco común de las pantallas todavía sin implementar.
private struct PendingModuleView: View {

    private let title: String
    private let context: String?
    private let detail: String
    private let onBack: (() -> Void)?
    private let onLogout: (() -> Void)?

    @ObservedObject private var network = NetworkMonitor.shared

    init(
        title: String,
        context: String? = nil,
        detail: String,
        onBack: (() -> Void)? = nil,
        onLogout: (() -> Void)? = nil
    ) {
        self.title = title
        self.context = context
        self.detail = detail
        self.onBack = onBack
        self.onLogout = onLogout
    }

    var body: some View {
        EbtModuleScaffold(
            title: title,
            context: context,
            showBack: onBack != nil,
            onBack: onBack
        ) {
            VStack(spacing: 0) {
                EbtEmpty("Módulo en construcción", body: detail)
                if let onLogout {
                    EbtSecondaryButton("Cerrar sesión", action: onLogout)
                        .padding(.horizontal, 32)
                }
                Spacer(minLength: 0)
            }
        }
        .topExtra {
            if !network.isOnline {
                EbtSyncBar("Sin conexión: los datos se cargarán al volver la red.", tone: .warning)
            }
        }
    }
}

// MARK: - Plataforma

struct PlatformRootView: View {
    let onOpenEvent: (String) -> Void
    let onExit: () -> Void
    let onLogout: () -> Void

    init(
        onOpenEvent: @escaping (String) -> Void,
        onExit: @escaping () -> Void,
        onLogout: @escaping () -> Void
    ) {
        self.onOpenEvent = onOpenEvent
        self.onExit = onExit
        self.onLogout = onLogout
    }

    var body: some View {
        PendingModuleView(
            title: Surface.platform.title,
            context: Surface.platform.tagline,
            detail: "La consola de plataforma (clientes, eventos, órdenes, liquidaciones, reportes, auditoría y operadores) se implementa en el siguiente paso.",
            onBack: onExit,
            onLogout: onLogout
        )
    }
}

// MARK: - Consola de evento

struct EventWorkspaceView: View {
    let eventId: String
    let initialModule: String?
    let onOpenAccess: () -> Void
    let onOpenPos: () -> Void
    let onExit: () -> Void

    @ObservedObject private var auth = AuthRepository.shared

    init(
        eventId: String,
        initialModule: String?,
        onOpenAccess: @escaping () -> Void,
        onOpenPos: @escaping () -> Void,
        onExit: @escaping () -> Void
    ) {
        self.eventId = eventId
        self.initialModule = initialModule
        self.onOpenAccess = onOpenAccess
        self.onOpenPos = onOpenPos
        self.onExit = onExit
    }

    private var event: EventCard? {
        auth.bootstrap?.events.first { $0.id == eventId }
    }

    var body: some View {
        PendingModuleView(
            title: moduleTitle,
            context: event?.title ?? "Evento",
            detail: detail,
            onBack: onExit
        )
    }

    private var moduleTitle: String {
        guard let initialModule, let module = ModuleCatalog.eventModule(initialModule) else {
            return "Consola del evento"
        }
        return module.label
    }

    private var detail: String {
        guard let event else {
            return "Este evento no está en tu lista. Vuelve al inicio y ábrelo desde ahí."
        }
        let modules = ModuleCatalog
            .eventModules(event: event, isPlatformOperator: auth.bootstrap?.isPlatformOperator ?? false)
            .flatMap(\.modules)
            .count
        return "La consola del evento se implementa en el siguiente paso. Tu cuenta tiene acceso a \(modules) módulos en «\(event.title)»."
    }
}

// MARK: - Control de acceso

struct AccessRootView: View {
    let eventId: String
    let onExit: () -> Void
    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared

    init(eventId: String, onExit: @escaping () -> Void, onLogout: @escaping () -> Void) {
        self.eventId = eventId
        self.onExit = onExit
        self.onLogout = onLogout
    }

    private var event: EventCard? {
        auth.bootstrap?.events.first { $0.id == eventId }
    }

    var body: some View {
        if let event, !event.can("ticket:scan"), auth.bootstrap?.isPlatformOperator != true {
            EbtModuleScaffold(title: Surface.access.title, context: event.title, onBack: onExit) {
                EbtForbidden("el control de acceso de este evento")
            }
        } else {
            PendingModuleView(
                title: Surface.access.title,
                context: event?.title ?? Surface.access.tagline,
                detail: "El escáner de puerta, el aforo en vivo y la cola sin conexión se implementan en el siguiente paso.",
                onBack: onExit,
                onLogout: onLogout
            )
        }
    }
}

// MARK: - Taquilla

struct PosRootView: View {
    let eventId: String
    let onExit: () -> Void
    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared

    init(eventId: String, onExit: @escaping () -> Void, onLogout: @escaping () -> Void) {
        self.eventId = eventId
        self.onExit = onExit
        self.onLogout = onLogout
    }

    private var event: EventCard? {
        auth.bootstrap?.events.first { $0.id == eventId }
    }

    var body: some View {
        if let event, !event.can("order:write"), auth.bootstrap?.isPlatformOperator != true {
            EbtModuleScaffold(title: Surface.pos.title, context: event.title, onBack: onExit) {
                EbtForbidden("la taquilla de este evento")
            }
        } else {
            PendingModuleView(
                title: Surface.pos.title,
                context: event?.title ?? Surface.pos.tagline,
                detail: "La venta, el will call, el corte de caja y la impresión de recibos se implementan en el siguiente paso.",
                onBack: onExit,
                onLogout: onLogout
            )
        }
    }
}

// MARK: - Equipo

struct TeamListView: View {
    let eventId: String?
    let onOpenMember: (String) -> Void
    let onCreate: () -> Void
    let onOpenRoles: () -> Void

    init(
        eventId: String?,
        onOpenMember: @escaping (String) -> Void,
        onCreate: @escaping () -> Void,
        onOpenRoles: @escaping () -> Void
    ) {
        self.eventId = eventId
        self.onOpenMember = onOpenMember
        self.onCreate = onCreate
        self.onOpenRoles = onOpenRoles
    }

    var body: some View {
        PendingModuleView(
            title: "Usuarios y permisos",
            context: eventId == nil ? "Toda la organización" : "Acotado a un evento",
            detail: "La lista de usuarios, el alta y la edición de permisos se implementan en el siguiente paso."
        )
    }
}

struct MemberDetailView: View {
    let userId: String
    let eventId: String?

    init(userId: String, eventId: String?) {
        self.userId = userId
        self.eventId = eventId
    }

    var body: some View {
        PendingModuleView(
            title: "Usuario",
            context: eventId == nil ? "Permisos de organización" : "Permisos en el evento",
            detail: "El detalle del usuario y la edición de sus permisos se implementan en el siguiente paso."
        )
    }
}

struct CreateMemberView: View {
    let eventId: String?
    let onCreated: () -> Void

    init(eventId: String?, onCreated: @escaping () -> Void) {
        self.eventId = eventId
        self.onCreated = onCreated
    }

    var body: some View {
        PendingModuleView(
            title: "Nuevo usuario",
            context: eventId == nil ? "Toda la organización" : "Acotado a un evento",
            detail: "El alta de cuentas se implementa en el siguiente paso."
        )
    }
}

struct RolesView: View {
    let onEdit: (String?) -> Void

    init(onEdit: @escaping (String?) -> Void) {
        self.onEdit = onEdit
    }

    var body: some View {
        PendingModuleView(
            title: "Roles personalizados",
            detail: "Los conjuntos de permisos reutilizables se implementan en el siguiente paso."
        )
    }
}

struct RoleEditorView: View {
    let roleId: String?

    init(roleId: String?) {
        self.roleId = roleId
    }

    var body: some View {
        PendingModuleView(
            title: roleId == nil ? "Nuevo rol" : "Rol",
            detail: "El editor de roles se implementa en el siguiente paso."
        )
    }
}
