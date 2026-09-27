import Foundation

/// Catalogo de modulos, espejo de `ModuleCatalog.kt` y de
/// `apps/admin/components/shell/nav-config.ts`.
///
/// Cada modulo declara que permiso exige; la interfaz solo pinta lo que el
/// usuario puede usar. Esconder no protege —de eso se encarga la API—, pero un
/// menu con botones que responden 403 es peor que un menu corto.
///
/// Las claves, etiquetas y listas `anyOf` son EXACTAMENTE las de Android. Lo
/// unico que cambia es el icono: alli son Material, aqui simbolos del sistema.
struct ModuleDef: Identifiable, Hashable, Sendable {
    let key: String
    let label: String
    /// Nombre de un simbolo del sistema (SF Symbols).
    let icon: String
    let blurb: String
    /// Cualquiera de estos permisos basta. Vacio = todos los autenticados.
    let anyOf: [String]

    var id: String { key }

    init(_ key: String, _ label: String, _ icon: String, _ blurb: String, _ anyOf: [String] = []) {
        self.key = key
        self.label = label
        self.icon = icon
        self.blurb = blurb
        self.anyOf = anyOf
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
                ModuleDef("overview", "Resumen", "square.grid.2x2", "KPIs, aforo y actividad del evento", ["event:read"]),
                ModuleDef("schedule", "Fechas y funciones", "calendar", "Horarios, ventanas de venta y fases", ["event:read"]),
                ModuleDef("orders", "Órdenes", "doc.text", "Ventas de todos los canales", ["order:read"])
            ]
        ),
        ModuleGroup(
            id: "sales",
            label: "Ventas",
            modules: [
                ModuleDef("channels", "Canales", "point.3.connected.trianglepath.dotted", "Reparto de inventario por canal", ["event:read"]),
                ModuleDef("boxoffices", "Taquillas", "building.2", "Terminales, cajeros y cortes", ["order:read"]),
                ModuleDef("pos", "Vender", "creditcard", "Abrir la taquilla en este dispositivo", ["order:write"]),
                ModuleDef("reports", "Reportes", "chart.bar", "Ritmo de venta, canales y exportación", ["analytics:read"])
            ]
        ),
        ModuleGroup(
            id: "access",
            label: "Accesos",
            modules: [
                ModuleDef("zones", "Zonas y aforo", "dot.radiowaves.left.and.right", "Puertas, capacidades y dispositivos", ["access:manage", "analytics:read"]),
                ModuleDef("scan", "Control de acceso", "qrcode.viewfinder", "Escanear en puerta", ["ticket:scan"])
            ]
        ),
        ModuleGroup(
            id: "team",
            label: "Equipo",
            modules: [
                ModuleDef("team", "Usuarios y permisos", "person.2", "Quién entra y qué puede hacer", ["role:write", "analytics:read"]),
                ModuleDef("roles", "Roles personalizados", "person.text.rectangle", "Conjuntos de permisos reutilizables", ["role:write"]),
                ModuleDef("audit", "Auditoría", "clock.arrow.circlepath", "Historial de acciones", ["audit:read"])
            ]
        ),
        ModuleGroup(
            id: "public",
            label: "Público",
            modules: [
                ModuleDef("public", "Página pública", "globe", "Ver la tienda del evento sin salir de la app", ["event:read"]),
                ModuleDef("domains", "Dominio", "network", "Subdominio y dominio conectado", ["tenant:manage", "event:write"]),
                ModuleDef("settings", "Configuración", "gearshape", "Marca, pagos y datos del evento", ["event:write"])
            ]
        )
    ]

    // MARK: Plataforma

    static let platformGroups: [ModuleGroup] = [
        ModuleGroup(
            id: "platform",
            label: "Plataforma",
            modules: [
                ModuleDef("home", "Inicio", "square.grid.2x2", "Todos los eventos, todos los clientes"),
                ModuleDef("clients", "Clientes", "building.2.crop.circle", "Organizaciones y sus hosts"),
                ModuleDef("events", "Eventos", "ticket", "Todos los eventos de la plataforma")
            ]
        ),
        ModuleGroup(
            id: "cross",
            label: "Operación cross-cliente",
            modules: [
                ModuleDef("orders", "Órdenes", "doc.text", "Ventas globales"),
                ModuleDef("payouts", "Liquidaciones", "banknote", "Settlement a promotores"),
                ModuleDef("reports", "Reportes", "chart.bar", "Analytics y cortes")
            ]
        ),
        ModuleGroup(
            id: "governance",
            label: "Gobierno",
            modules: [
                ModuleDef("audit", "Auditoría", "clock.arrow.circlepath", "Acciones de toda la plataforma"),
                ModuleDef("team", "Operadores", "lock.shield", "Cuentas de plataforma")
            ]
        )
    ]

    // MARK: Consultas

    /// Modulos de la consola de un evento para ESTE usuario en ESE evento.
    static func eventModules(event: EventCard, isPlatformOperator: Bool) -> [ModuleGroup] {
        eventGroups.compactMap { group in
            let visible = group.modules.filter { module in
                isPlatformOperator || module.anyOf.isEmpty || module.anyOf.contains(where: event.can)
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
