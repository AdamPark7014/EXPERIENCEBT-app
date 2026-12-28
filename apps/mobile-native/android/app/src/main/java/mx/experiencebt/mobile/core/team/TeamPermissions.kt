package mx.experiencebt.mobile.core.team

import mx.experiencebt.mobile.core.model.PermissionCatalog
import mx.experiencebt.mobile.core.model.PermissionEntry
import mx.experiencebt.mobile.core.model.PermissionPolicy
import mx.experiencebt.mobile.core.model.TeamMember

/**
 * Aritmetica de permisos, identica a la de la API (`effective-permissions.ts`):
 *
 *     base   = rol personalizado (si lo hay) | mapa del rol
 *     org    = base + concedidos - retirados
 *     evento = org  + concedidos_evento - retirados_evento
 *
 * La app la repite para poder ENSENAR el resultado mientras el operador marca
 * casillas. Lo que se guarda siempre lo recalcula el servidor: esto es vista
 * previa, no autoridad.
 */

data class PermissionGroupView(val label: String, val entries: List<PermissionEntry>)

enum class PermissionOrigin { Base, Granted, Revoked, Absent }

/** Politica en edicion: lo que se concede y lo que se retira sobre una base. */
data class PolicyDraft(
    val grants: Set<String> = emptySet(),
    val revokes: Set<String> = emptySet(),
) {
    fun effective(base: Set<String>): Set<String> = (base + grants) - revokes

    /**
     * Un solo interruptor por permiso. Retirar gana a conceder, igual que en la
     * API: si el permiso viene de la base, apagarlo lo mete en `revokes`; si
     * venia de una concesion, basta con retirar la concesion.
     */
    fun toggle(permission: String, base: Set<String>): PolicyDraft {
        val isOn = permission in effective(base)
        return if (isOn) {
            if (permission in base) copy(grants = grants - permission, revokes = revokes + permission)
            else copy(grants = grants - permission)
        } else {
            if (permission in revokes) copy(revokes = revokes - permission, grants = grants - permission)
            else copy(grants = grants + permission)
        }
    }

    fun originOf(permission: String, base: Set<String>): PermissionOrigin = when {
        permission in revokes && (permission in base || permission in grants) -> PermissionOrigin.Revoked
        permission in grants && permission !in base -> PermissionOrigin.Granted
        permission in base -> PermissionOrigin.Base
        else -> PermissionOrigin.Absent
    }

    /** Deja los permisos efectivos exactamente iguales a los del conjunto dado. */
    fun matching(target: Collection<String>, base: Set<String>): PolicyDraft {
        val wanted = target.toSet()
        return PolicyDraft(grants = wanted - base, revokes = base - wanted)
    }

    fun isEmpty(): Boolean = grants.isEmpty() && revokes.isEmpty()

    fun toPolicy(): PermissionPolicy = PermissionPolicy(grants = grants.sorted(), revokes = revokes.sorted())

    companion object {
        val Empty = PolicyDraft()

        fun from(policy: PermissionPolicy?): PolicyDraft =
            PolicyDraft(policy?.grants.orEmpty().toSet(), policy?.revokes.orEmpty().toSet())

        fun from(grants: List<String>, revokes: List<String>): PolicyDraft =
            PolicyDraft(grants.toSet(), revokes.toSet())
    }
}

/** Los permisos del catalogo agrupados y en el orden en que llegan del servidor. */
fun PermissionCatalog.groupedEntries(): List<PermissionGroupView> =
    permissions.groupBy { it.group.ifBlank { "Otros" } }
        .map { (group, entries) -> PermissionGroupView(group, entries) }

fun PermissionCatalog.entryOf(key: String): PermissionEntry? = permissions.firstOrNull { it.key == key }

fun PermissionCatalog.labelOf(key: String): String = entryOf(key)?.label ?: key

/** Los permisos de un rol en palabras: los dos primeros y cuantos mas trae. */
fun PermissionCatalog?.enPalabras(claves: List<String>): String {
    val nombres = claves.mapNotNull { this?.entryOf(it)?.label?.takeIf(String::isNotBlank) }
    if (nombres.isEmpty()) return if (claves.size == 1) "1 permiso" else "${claves.size} permisos"
    val resto = claves.size - minOf(nombres.size, 2)
    return nombres.take(2).joinToString(", ") + if (resto > 0) " y $resto más" else ""
}

fun PermissionCatalog.baseOf(role: String): Set<String>? =
    roles.firstOrNull { it.role == role }?.basePermissions?.toSet()

/**
 * De donde sale la base de un miembro.
 *
 * El servidor manda `basePermissions` ya resuelto pero no dice si vino de un rol
 * personalizado. Se deduce comparando con la base del rol del catalogo, que es
 * exactamente lo que hace la API al componer la respuesta.
 */
data class BaseOrigin(val isCustom: Boolean, val roleName: String?)

fun baseOriginOf(member: TeamMember, catalog: PermissionCatalog?, roles: List<CustomRole>): BaseOrigin {
    val enumBase = catalog?.baseOf(member.role) ?: return BaseOrigin(false, null)
    val base = member.basePermissions.toSet()
    if (base == enumBase) return BaseOrigin(false, null)
    val matches = roles.filter { it.permissions.toSet() == base }
    return BaseOrigin(true, matches.singleOrNull()?.name)
}
