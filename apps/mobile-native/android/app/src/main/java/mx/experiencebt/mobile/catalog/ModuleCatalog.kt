package mx.experiencebt.mobile.catalog

import androidx.annotation.DrawableRes
import mx.experiencebt.mobile.R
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
    /** Icono 3D del modulo, el mismo del panel (`Icono3D.tsx`). */
    @DrawableRes val icon: Int,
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
                ModuleDef("overview", "Resumen", R.drawable.mod_inicio, "Ventas, aforo y actividad del evento", listOf("event:read")),
                ModuleDef("schedule", "Fechas y funciones", R.drawable.mod_calendario, "Horarios, ventanas de venta y fases", listOf("event:read")),
                ModuleDef("orders", "Órdenes", R.drawable.mod_ventas, "Ventas de todos los canales", listOf("order:read")),
            ),
        ),
        ModuleGroup(
            "sales", "Ventas",
            listOf(
                ModuleDef("channels", "Canales", R.drawable.mod_compartir, "Reparto de inventario por canal", listOf("order:read")),
                ModuleDef("boxoffices", "Taquillas", R.drawable.mod_taquilla, "Terminales, cajeros y cortes", listOf("order:read")),
                ModuleDef("pos", "Vender", R.drawable.mod_comprar, "Abrir la taquilla en este dispositivo", listOf("order:write")),
                ModuleDef("reports", "Reportes", R.drawable.mod_reportes, "Ritmo de venta, canales y exportación", listOf("order:read")),
            ),
        ),
        ModuleGroup(
            "access", "Accesos",
            listOf(
                ModuleDef("zones", "Zonas y aforo", R.drawable.mod_llegar, "Puertas, capacidades y dispositivos", listOf("access:manage", "analytics:read")),
                ModuleDef("scan", "Control de acceso", R.drawable.mod_accesos, "Escanear en puerta", listOf("ticket:scan")),
            ),
        ),
        ModuleGroup(
            "team", "Equipo",
            listOf(
                ModuleDef("team", "Usuarios y permisos", R.drawable.mod_equipo, "Quién entra y qué puede hacer", listOf("role:write", "analytics:read")),
                ModuleDef("roles", "Roles personalizados", R.drawable.mod_entrega, "Conjuntos de permisos reutilizables", listOf("role:write")),
                ModuleDef("audit", "Auditoría", R.drawable.mod_escudo, "Historial de acciones", listOf("audit:read")),
            ),
        ),
        ModuleGroup(
            "public", "Público",
            listOf(
                ModuleDef("public", "Página pública", R.drawable.mod_pagina, "Ver la tienda del evento sin salir de la app", listOf("event:read")),
                ModuleDef("domains", "Dominio", R.drawable.mod_buscar, "Subdominio y dominio conectado", listOf("tenant:manage", "event:write")),
                ModuleDef("settings", "Configuración", R.drawable.mod_ajustes, "Marca, pagos y datos del evento", listOf("event:write")),
            ),
        ),
    )

    // ------------------------------------------------------- plataforma
    val platformGroups: List<ModuleGroup> = listOf(
        ModuleGroup(
            "platform", "Plataforma",
            listOf(
                ModuleDef("home", "Inicio", R.drawable.mod_inicio, "Todos los eventos, todos los clientes"),
                ModuleDef("clients", "Clientes", R.drawable.mod_clientes, "Organizaciones y sus dominios"),
                ModuleDef("events", "Eventos", R.drawable.mod_eventos, "Todos los eventos de la plataforma"),
                ModuleDef("venues", "Recintos", R.drawable.mod_llegar, "Planos y vista en 3D de cada lugar"),
            ),
        ),
        ModuleGroup(
            "cross", "Operación de todos los clientes",
            listOf(
                ModuleDef("orders", "Órdenes", R.drawable.mod_ventas, "Ventas globales"),
                ModuleDef("accounting", "Cuentas", R.drawable.mod_pago, "Por cliente y por evento"),
                ModuleDef("payouts", "Liquidaciones", R.drawable.mod_pago, "Pagos a organizadores"),
                ModuleDef("reports", "Reportes", R.drawable.mod_reportes, "Ventas, ocupación y cortes"),
            ),
        ),
        ModuleGroup(
            "governance", "Gobierno",
            listOf(
                ModuleDef("audit", "Auditoría", R.drawable.mod_escudo, "Acciones de toda la plataforma"),
                ModuleDef("team", "Operadores", R.drawable.mod_equipo, "Cuentas de plataforma"),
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
