import SwiftUI

/// Callbacks que una superficie le pasa al router.
///
/// Van en una estructura y no como parametros sueltos porque las nueve pantallas
/// de destino no necesitan las mismas: asi el router se llama igual desde el hub,
/// desde un enlace profundo y desde el menu de un evento.
struct ModuleRouteContext {
    var eventId: String?
    /// Se pidió la cámara o la venta, no el inicio del perfil.
    var directo = false
    var onOpenEvent: (String) -> Void = { _ in }
    var onOpenAccess: () -> Void = {}
    var onOpenPos: () -> Void = {}
    var onOpenMember: (String) -> Void = { _ in }
    var onCreateMember: () -> Void = {}
    var onOpenRoles: () -> Void = {}
    var onEditRole: (String?) -> Void = { _ in }
    var onExit: () -> Void = {}
    var onLogout: () -> Void = {}

    init(eventId: String? = nil) {
        self.eventId = eventId
    }
}

/// De una clave del catalogo a una pantalla.
///
/// `ModuleCatalog` decide QUE se ve; esto decide A DONDE lleva. Las dos listas
/// tienen que cuadrar: si el catalogo ofrece una clave que aqui no se resuelve,
/// el menu enseña un botón que no lleva a ningún sitio. Por eso el `default` de
/// cada superficie cae en su propia consola en vez de en una pantalla de error.
enum ModuleRouter {

    /// Raiz de una superficie: lo que se abre al elegirla en el hub.
    @ViewBuilder
    static func root(surface: Surface, context: ModuleRouteContext) -> some View {
        switch surface {
        case .platform:
            PlatformRootView(
                onOpenEvent: context.onOpenEvent,
                onExit: context.onExit,
                onLogout: context.onLogout
            )
        case .events:
            EventWorkspaceView(
                eventId: context.eventId ?? "",
                initialModule: nil,
                onOpenAccess: context.onOpenAccess,
                onOpenPos: context.onOpenPos,
                onExit: context.onExit
            )
        case .access:
            AccessRootView(
                eventId: context.eventId ?? "",
                directo: context.directo,
                onExit: context.onExit,
                onLogout: context.onLogout
            )
        case .pos:
            PosRootView(
                eventId: context.eventId ?? "",
                directo: context.directo,
                onExit: context.onExit,
                onLogout: context.onLogout
            )
        }
    }

    /// Modulo concreto dentro de una superficie.
    ///
    /// Es lo que consume un enlace profundo `experiencebt://evento/{id}/{modulo}`
    /// y lo que usa el menú de la consola del evento.
    @ViewBuilder
    static func view(surface: Surface, key: String, context: ModuleRouteContext) -> some View {
        switch (surface, key) {

        // Los dos oficios de campo tienen pantalla propia y no viven dentro de
        // la consola del evento: se abren a pantalla completa.
        case (.events, "scan"), (.access, _):
            AccessRootView(
                eventId: context.eventId ?? "",
                directo: context.directo,
                onExit: context.onExit,
                onLogout: context.onLogout
            )

        case (.events, "pos"), (.pos, _):
            PosRootView(
                eventId: context.eventId ?? "",
                directo: context.directo,
                onExit: context.onExit,
                onLogout: context.onLogout
            )

        // Equipo y roles son los mismos en evento y en plataforma; lo único que
        // cambia es si van acotados a un evento.
        case (.events, "team"), (.platform, "team"):
            TeamListView(
                eventId: surface == .events ? context.eventId : nil,
                onOpenMember: context.onOpenMember,
                onCreate: context.onCreateMember,
                onOpenRoles: context.onOpenRoles
            )

        case (.events, "roles"), (.platform, "roles"):
            RolesView(onEdit: context.onEditRole)

        case (.platform, _):
            PlatformRootView(
                onOpenEvent: context.onOpenEvent,
                onExit: context.onExit,
                onLogout: context.onLogout
            )

        case (.events, _):
            EventWorkspaceView(
                eventId: context.eventId ?? "",
                initialModule: key,
                onOpenAccess: context.onOpenAccess,
                onOpenPos: context.onOpenPos,
                onExit: context.onExit
            )
        }
    }

    /// Toda clave del catálogo tiene destino. Se comprueba aquí, en un solo
    /// sitio, para que añadir un módulo al catálogo sin ruta se note.
    static func resolves(surface: Surface, key: String) -> Bool {
        switch surface {
        case .platform: return ModuleCatalog.platformModule(key) != nil || key == "roles"
        case .events: return ModuleCatalog.eventModule(key) != nil
        case .access, .pos: return true
        }
    }
}
