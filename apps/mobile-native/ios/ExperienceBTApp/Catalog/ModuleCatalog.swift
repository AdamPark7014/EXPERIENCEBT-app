import Foundation

/// Catalogo de modulos, espejo de `ModuleCatalog.kt` y de
/// `apps/admin/components/shell/nav-config.ts`.
///
/// Cada modulo declara que permiso exige; la interfaz solo pinta lo que el
/// usuario puede usar. Esconder no protege —de eso se encarga la API—, pero un
/// menu con botones que responden 403 es peor que un menu corto.
///
/// Las claves, etiquetas y listas `anyOf` son EXACTAMENTE las de Android, y
/// los iconos 3D tambien (`mod-*` aqui, `mod_*` alli).
struct ModuleDef: Identifiable, Hashable, Sendable {
    let key: String
    let label: String
    /// Clave `mod-*`: de linea con `EbtModuleIcon`, en 3D con `EbtIcono3D`.
    let icon: String
    let blurb: String
    /// Cualquiera de estos permisos basta. Vacio = todos los autenticados.
    let anyOf: [String]
    /// Exige todos los de `anyOf`, no solo uno.
    let todos: Bool
    /// Se llega desde otro módulo: abre por su ruta, pero no se ofrece suelto.
    let dentroDe: String?

    var id: String { key }

    init(_ key: String, _ label: String, _ icon: String, _ blurb: String, _ anyOf: [String] = [], todos: Bool = false, dentroDe: String? = nil) {
        self.key = key
        self.label = label
        self.icon = icon
        self.blurb = blurb
        self.anyOf = anyOf
        self.todos = todos
        self.dentroDe = dentroDe
    }
}

struct ModuleGroup: Identifiable, Hashable, Sendable {
    let id: String
    let label: String
    let modules: [ModuleDef]
}

enum ModuleCatalog {

    // MARK: Consola de evento

    static let eventGroups: [ModuleGroup] = [
        ModuleGroup(
            id: "operation",
            label: "Operación",
            modules: [
                ModuleDef("overview", "Resumen", "mod-inicio", "Ventas, aforo y actividad del evento", ["event:read"]),
                ModuleDef("schedule", "Fechas y funciones", "mod-calendario", "Horarios, ventanas de venta y fases", ["event:read"]),
                ModuleDef("orders", "Ventas", "mod-ventas", "Ventas de todos los canales", ["order:read"]),
                ModuleDef("mensajes", "Mensajes", "mod-chat", "El equipo, las taquillas y las puertas")
            ]
        ),
        ModuleGroup(
            id: "sales",
            label: "Vender",
            modules: [
                ModuleDef("channels", "Canales", "mod-compartir", "Reparto de inventario por canal", ["order:read"]),
                ModuleDef("boxoffices", "Taquillas", "mod-taquilla", "Terminales, cajeros y cortes", ["order:read"]),
                ModuleDef("pos", "Vender", "mod-comprar", "Abrir la taquilla en este dispositivo", ["order:write"]),
                ModuleDef("reports", "Reportes", "mod-reportes", "Ritmo de venta, canales y exportación", ["order:read"]),
                ModuleDef("cortesias", "Cortesías", "mod-regalo", "Boletos sin costo por correo", ["event:write", "order:write"], todos: true),
                ModuleDef("espera", "Lista de espera", "mod-reloj", "Quién quiere entrar y no alcanzó", ["event:write", "venue:manage", "analytics:read"])
            ]
        ),
        ModuleGroup(
            id: "access",
            label: "Accesos",
            modules: [
                ModuleDef("zones", "Zonas", "mod-llegar", "Puertas, capacidades y dispositivos", ["access:manage", "analytics:read"]),
                ModuleDef("scan", "Escáner", "mod-accesos", "Escanear en puerta", ["ticket:scan"])
            ]
        ),
        ModuleGroup(
            id: "team",
            label: "Administración",
            modules: [
                ModuleDef("team", "Equipo", "mod-equipo", "Quién entra y qué puede hacer", ["role:write", "analytics:read"]),
                ModuleDef("roles", "Roles personalizados", "mod-entrega", "Conjuntos de permisos reutilizables", ["role:write"], dentroDe: "team"),
                ModuleDef("audit", "Auditoría", "mod-escudo", "Historial de acciones", ["audit:read"])
            ]
        ),
        ModuleGroup(
            id: "public",
            label: "Público",
            modules: [
                ModuleDef("public", "Página pública", "mod-pagina", "Ver la tienda del evento sin salir de la app", ["event:read"]),
                ModuleDef("domains", "Dominio", "mod-buscar", "Subdominio y dominio conectado", ["tenant:manage", "event:write"], dentroDe: "settings"),
                ModuleDef("settings", "Configuración", "mod-ajustes", "Marca, pagos y datos del evento", ["event:write"])
            ]
        )
    ]

    // MARK: Plataforma

    static let platformGroups: [ModuleGroup] = [
        ModuleGroup(
            id: "platform",
            label: "Plataforma",
            modules: [
                ModuleDef("home", "Inicio", "mod-inicio", "Todos los eventos, todos los clientes"),
                ModuleDef("clients", "Clientes", "mod-clientes", "Organizaciones y sus dominios"),
                ModuleDef("events", "Eventos", "mod-eventos", "Todos los eventos de la plataforma"),
                ModuleDef("venues", "Recintos", "mod-llegar", "Planos y vista en 3D de cada lugar")
            ]
        ),
        ModuleGroup(
            id: "cross",
            label: "Operación de todos los clientes",
            modules: [
                ModuleDef("orders", "Ventas", "mod-ventas", "Ventas globales"),
                ModuleDef("accounting", "Contabilidad", "mod-pago", "Por cliente y por evento"),
                ModuleDef("payouts", "Liquidaciones", "mod-cortes", "Pagos a organizadores"),
                ModuleDef("reports", "Reportes", "mod-reportes", "Ventas, ocupación y cortes")
            ]
        ),
        ModuleGroup(
            id: "governance",
            label: "Gobierno",
            modules: [
                ModuleDef("audit", "Auditoría", "mod-escudo", "Acciones de toda la plataforma"),
                ModuleDef("team", "Equipo", "mod-equipo", "Cuentas de plataforma")
            ]
        )
    ]

    // MARK: Consultas

    /// Modulos de la consola de un evento para ESTE usuario en ESE evento.
    static func eventModules(event: EventCard, isPlatformOperator: Bool) -> [ModuleGroup] {
        eventGroups.compactMap { group in
            let visible = group.modules.filter { module in
                isPlatformOperator || module.anyOf.isEmpty || (module.todos ? module.anyOf.allSatisfy(event.can) : module.anyOf.contains(where: event.can))
            }
            return visible.isEmpty ? nil : ModuleGroup(id: group.id, label: group.label, modules: visible)
        }
    }

    static func eventModule(_ key: String) -> ModuleDef? {
        eventGroups.flatMap(\.modules).first { $0.key == key }
    }

    static func platformModule(_ key: String) -> ModuleDef? {
        platformGroups.flatMap(\.modules).first { $0.key == key }
    }

    /// Todas las claves de un lado y del otro. `ModuleRouter` tiene que resolver
    /// cada una: si aqui aparece una clave que el router no conoce, el menu
    /// ofrece un boton que no lleva a ningun sitio.
    static var allEventKeys: [String] { eventGroups.flatMap(\.modules).map(\.key) }
    static var allPlatformKeys: [String] { platformGroups.flatMap(\.modules).map(\.key) }
}
