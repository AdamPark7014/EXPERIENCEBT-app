package mx.experiencebt.mobile.catalog

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.Analytics
import androidx.compose.material.icons.outlined.Badge
import androidx.compose.material.icons.outlined.Business
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.outlined.Domain
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Group
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Hub
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.PointOfSale
import androidx.compose.material.icons.outlined.QrCodeScanner
import androidx.compose.material.icons.outlined.Receipt
import androidx.compose.material.icons.outlined.Sensors
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.ui.graphics.vector.ImageVector
import mx.experiencebt.mobile.core.model.EventCard

/**
 * Catalogo de modulos, espejo de `apps/admin/components/shell/nav-config.ts`.
 *
 * Cada modulo declara que permiso exige; la interfaz solo pinta lo que el
 * usuario puede usar. Esconder no protege —de eso se encarga la API—, pero un
 * menu con botones que responden 403 es peor que un menu corto.
 */
data class ModuleDef(
    val key: String,
    val label: String,
    val icon: ImageVector,
    val blurb: String,
    /** Cualquiera de estos permisos basta. Vacio = todos los autenticados. */
    val anyOf: List<String> = emptyList(),
)

data class ModuleGroup(val id: String, val label: String, val modules: List<ModuleDef>)

object ModuleCatalog {

    // ------------------------------------------------------- consola de evento
    val eventGroups: List<ModuleGroup> = listOf(
        ModuleGroup(
            "operation", "Operación",
            listOf(
                ModuleDef("overview", "Resumen", Icons.Outlined.Dashboard, "KPIs, aforo y actividad del evento", listOf("event:read")),
                ModuleDef("schedule", "Fechas y funciones", Icons.Outlined.CalendarMonth, "Horarios, ventanas de venta y fases", listOf("event:read")),
                ModuleDef("orders", "Órdenes", Icons.Outlined.Receipt, "Ventas de todos los canales", listOf("order:read")),
            ),
        ),
        ModuleGroup(
            "sales", "Ventas",
            listOf(
                ModuleDef("channels", "Canales", Icons.Outlined.Hub, "Reparto de inventario por canal", listOf("event:read")),
                ModuleDef("boxoffices", "Taquillas", Icons.Outlined.Storefront, "Terminales, cajeros y cortes", listOf("order:read")),
                ModuleDef("pos", "Vender", Icons.Outlined.PointOfSale, "Abrir la taquilla en este dispositivo", listOf("order:write")),
                ModuleDef("reports", "Reportes", Icons.Outlined.Analytics, "Ritmo de venta, canales y exportación", listOf("analytics:read")),
            ),
        ),
        ModuleGroup(
            "access", "Accesos",
            listOf(
                ModuleDef("zones", "Zonas y aforo", Icons.Outlined.Sensors, "Puertas, capacidades y dispositivos", listOf("access:manage", "analytics:read")),
                ModuleDef("scan", "Control de acceso", Icons.Outlined.QrCodeScanner, "Escanear en puerta", listOf("ticket:scan")),
            ),
        ),
        ModuleGroup(
            "team", "Equipo",
            listOf(
                ModuleDef("team", "Usuarios y permisos", Icons.Outlined.Group, "Quién entra y qué puede hacer", listOf("role:write", "analytics:read")),
                ModuleDef("roles", "Roles personalizados", Icons.Outlined.Badge, "Conjuntos de permisos reutilizables", listOf("role:write")),
                ModuleDef("audit", "Auditoría", Icons.Outlined.History, "Historial de acciones", listOf("audit:read")),
            ),
        ),
        ModuleGroup(
            "public", "Público",
            listOf(
                ModuleDef("public", "Página pública", Icons.Outlined.Language, "Ver la tienda del evento sin salir de la app", listOf("event:read")),
                ModuleDef("domains", "Dominio", Icons.Outlined.Domain, "Subdominio y dominio conectado", listOf("tenant:manage", "event:write")),
                ModuleDef("settings", "Configuración", Icons.Outlined.Settings, "Marca, pagos y datos del evento", listOf("event:write")),
            ),
        ),
    )

    // ------------------------------------------------------- plataforma
    val platformGroups: List<ModuleGroup> = listOf(
        ModuleGroup(
            "platform", "Plataforma",
            listOf(
                ModuleDef("home", "Inicio", Icons.Outlined.Dashboard, "Todos los eventos, todos los clientes"),
                ModuleDef("clients", "Clientes", Icons.Outlined.Business, "Organizaciones y sus hosts"),
                ModuleDef("events", "Eventos", Icons.Outlined.Event, "Todos los eventos de la plataforma"),
            ),
        ),
        ModuleGroup(
            "cross", "Operación cross-cliente",
            listOf(
                ModuleDef("orders", "Órdenes", Icons.Outlined.Receipt, "Ventas globales"),
                ModuleDef("payouts", "Liquidaciones", Icons.Outlined.Payments, "Settlement a promotores"),
                ModuleDef("reports", "Reportes", Icons.Outlined.Analytics, "Analytics y cortes"),
            ),
        ),
        ModuleGroup(
            "governance", "Gobierno",
            listOf(
                ModuleDef("audit", "Auditoría", Icons.Outlined.History, "Acciones de toda la plataforma"),
                ModuleDef("team", "Operadores", Icons.Outlined.AdminPanelSettings, "Cuentas de plataforma"),
            ),
        ),
    )

    /** Modulos de la consola de un evento para ESTE usuario en ESE evento. */
    fun eventModules(event: EventCard, isPlatformOperator: Boolean): List<ModuleGroup> =
        eventGroups.map { g ->
            g.copy(modules = g.modules.filter { m -> isPlatformOperator || m.anyOf.isEmpty() || m.anyOf.any(event::can) })
        }.filter { it.modules.isNotEmpty() }

    fun eventModule(key: String): ModuleDef? = eventGroups.flatMap { it.modules }.firstOrNull { it.key == key }
    fun platformModule(key: String): ModuleDef? = platformGroups.flatMap { it.modules }.firstOrNull { it.key == key }
}
