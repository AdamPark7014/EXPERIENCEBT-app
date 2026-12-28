package mx.experiencebt.mobile.catalog

import androidx.annotation.DrawableRes
import androidx.compose.ui.graphics.vector.ImageVector
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.ui.components.EbtIconos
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
    /** De linea: filas, barra y menu lateral. */
    val icon: ImageVector,
    /** Cualquiera de estos permisos basta. Vacio = todos los autenticados. */
    val anyOf: List<String> = emptyList(),
    /** Icono 3D, el mismo del panel (`Icono3D.tsx`): solo en los lanzadores de «Más». */
    @DrawableRes val art: Int? = null,
    /** Exige todos los de `anyOf`, no solo uno. */
    val todos: Boolean = false,
    /** Se llega desde otro modulo: abre por su ruta, pero no se ofrece suelto. */
    val dentroDe: String? = null,
)

data class ModuleGroup(val id: String, val label: String, val modules: List<ModuleDef>)

object ModuleCatalog {

    // ------------------------------------------------------- consola de evento
    val eventGroups: List<ModuleGroup> = listOf(
        ModuleGroup(
            "operation", "Operación",
            listOf(
                ModuleDef("overview", "Resumen", EbtIconos.Inicio, listOf("event:read"), art = R.drawable.mod_inicio),
                ModuleDef("schedule", "Fechas y funciones", EbtIconos.Calendario, listOf("event:read"), art = R.drawable.mod_calendario),
                ModuleDef("orders", "Ventas", EbtIconos.Ordenes, listOf("order:read"), art = R.drawable.mod_ventas),
                ModuleDef("mensajes", "Mensajes", EbtIconos.Mensajes, art = R.drawable.mod_chat),
            ),
        ),
        ModuleGroup(
            "sales", "Vender",
            listOf(
                ModuleDef("channels", "Canales", EbtIconos.Canales, listOf("order:read"), art = R.drawable.mod_compartir),
                ModuleDef("boxoffices", "Taquillas", EbtIconos.Taquilla, listOf("order:read"), art = R.drawable.mod_taquilla),
                ModuleDef("pos", "Vender", EbtIconos.Vender, listOf("order:write")),
                ModuleDef("reports", "Reportes", EbtIconos.Reportes, listOf("order:read"), art = R.drawable.mod_reportes),
                ModuleDef("cortesias", "Cortesías", EbtIconos.Regalo, listOf("event:write", "order:write"), art = R.drawable.mod_regalo, todos = true),
                ModuleDef("espera", "Lista de espera", EbtIconos.Espera, listOf("event:write", "venue:manage", "analytics:read"), art = R.drawable.mod_reloj),
            ),
        ),
        ModuleGroup(
            "access", "Accesos",
            listOf(
                ModuleDef("zones", "Zonas", EbtIconos.Lugar, listOf("access:manage", "analytics:read"), art = R.drawable.mod_llegar),
                ModuleDef("scan", "Escáner", EbtIconos.Escanear, listOf("ticket:scan"), art = R.drawable.mod_accesos),
            ),
        ),
        ModuleGroup(
            "team", "Administración",
            listOf(
                ModuleDef("team", "Equipo", EbtIconos.Equipo, listOf("role:write", "analytics:read"), art = R.drawable.mod_equipo),
                ModuleDef("roles", "Roles personalizados", EbtIconos.Roles, listOf("role:write"), art = R.drawable.mod_entrega, dentroDe = "team"),
                ModuleDef("audit", "Auditoría", EbtIconos.Auditoria, listOf("audit:read"), art = R.drawable.mod_escudo),
            ),
        ),
        ModuleGroup(
            "public", "Público",
            listOf(
                ModuleDef("public", "Página pública", EbtIconos.Pagina, listOf("event:read"), art = R.drawable.mod_pagina),
                ModuleDef("domains", "Dominio", EbtIconos.Dominio, listOf("tenant:manage", "event:write"), art = R.drawable.mod_buscar, dentroDe = "settings"),
                ModuleDef("settings", "Configuración", EbtIconos.Ajustes, listOf("event:write")),
            ),
        ),
    )

    // ------------------------------------------------------- plataforma
    val platformGroups: List<ModuleGroup> = listOf(
        ModuleGroup(
            "platform", "Plataforma",
            listOf(
                ModuleDef("home", "Inicio", EbtIconos.Inicio, art = R.drawable.mod_inicio),
                ModuleDef("clients", "Clientes", EbtIconos.Clientes, art = R.drawable.mod_clientes),
                ModuleDef("events", "Eventos", EbtIconos.Eventos, art = R.drawable.mod_eventos),
                ModuleDef("venues", "Recintos", EbtIconos.Lugar, art = R.drawable.mod_llegar),
            ),
        ),
        ModuleGroup(
            "cross", "Operación de todos los clientes",
            listOf(
                ModuleDef("orders", "Ventas", EbtIconos.Ordenes, art = R.drawable.mod_ventas),
                ModuleDef("accounting", "Contabilidad", EbtIconos.Pago, art = R.drawable.mod_pago),
                ModuleDef("payouts", "Liquidaciones", EbtIconos.Liquidaciones, art = R.drawable.mod_cortes),
                ModuleDef("reports", "Reportes", EbtIconos.Reportes, art = R.drawable.mod_reportes),
            ),
        ),
        ModuleGroup(
            "governance", "Gobierno",
            listOf(
                ModuleDef("audit", "Auditoría", EbtIconos.Auditoria, art = R.drawable.mod_escudo),
                ModuleDef("team", "Equipo", EbtIconos.Equipo, art = R.drawable.mod_equipo),
            ),
        ),
    )

    /** Modulos de la consola de un evento para ESTE usuario en ESE evento. */
    fun eventModules(event: EventCard, isPlatformOperator: Boolean): List<ModuleGroup> =
        eventGroups.map { g ->
            g.copy(modules = g.modules.filter { m -> isPlatformOperator || m.anyOf.isEmpty() || if (m.todos) m.anyOf.all(event::can) else m.anyOf.any(event::can) })
        }.filter { it.modules.isNotEmpty() }

    fun eventModule(key: String): ModuleDef? = eventGroups.flatMap { it.modules }.firstOrNull { it.key == key }
    fun platformModule(key: String): ModuleDef? = platformGroups.flatMap { it.modules }.firstOrNull { it.key == key }
}
