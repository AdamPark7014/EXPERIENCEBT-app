package mx.experiencebt.mobile.core.net

import com.squareup.moshi.Types
import okhttp3.ResponseBody

/**
 * Lectura laxa de respuestas sin forma fija.
 *
 * La API no envuelve: a veces devuelve un array pelado, a veces `{data: []}`,
 * a veces `{items: []}`. Esto absorbe las cuatro variantes y deja a la pantalla
 * trabajar con mapas.
 */
object JsonMaps {
    private val mapType = Types.newParameterizedType(Map::class.java, String::class.java, Any::class.java)
    private val listType = Types.newParameterizedType(List::class.java, mapType)
    private val mapAdapter = ApiClient.moshi.adapter<Map<String, Any?>>(mapType)
    private val listAdapter = ApiClient.moshi.adapter<List<Map<String, Any?>>>(listType)

    fun toMap(body: ResponseBody): Map<String, Any?> = toMap(body.string())

    fun toMap(raw: String): Map<String, Any?> {
        val t = raw.trim()
        if (!t.startsWith("{")) return emptyMap()
        return runCatching { mapAdapter.fromJson(t) }.getOrNull().orEmpty()
    }

    fun toList(body: ResponseBody): List<Map<String, Any?>> = toList(body.string())

    fun toList(raw: String): List<Map<String, Any?>> {
        val t = raw.trim()
        if (t.isEmpty()) return emptyList()
        if (t.startsWith("[")) return runCatching { listAdapter.fromJson(t) }.getOrNull().orEmpty()
        if (t.startsWith("{")) {
            val root = toMap(t)
            for (k in listOf("items", "data", "results", "rows", "events", "orders", "clients")) {
                val v = root[k]
                if (v is List<*>) return v.filterIsInstance<Map<String, Any?>>()
            }
        }
        return emptyList()
    }

    /** Accesores tolerantes: el mismo campo llega como Int, Double, Long o String. */
    fun str(m: Map<String, Any?>, vararg keys: String): String {
        for (k in keys) {
            val v = m[k] ?: continue
            val s = when (v) {
                is String -> v
                is Number -> if (v.toDouble() % 1.0 == 0.0) v.toLong().toString() else v.toString()
                else -> v.toString()
            }
            if (s.isNotBlank()) return s
        }
        return ""
    }

    fun num(m: Map<String, Any?>, vararg keys: String): Double? {
        for (k in keys) {
            when (val v = m[k]) {
                is Number -> return v.toDouble()
                is String -> v.toDoubleOrNull()?.let { return it }
            }
        }
        return null
    }

    fun int(m: Map<String, Any?>, vararg keys: String): Int? = num(m, *keys)?.toInt()

    fun bool(m: Map<String, Any?>, vararg keys: String): Boolean? {
        for (k in keys) {
            when (val v = m[k]) {
                is Boolean -> return v
                is String -> if (v == "true" || v == "false") return v.toBoolean()
            }
        }
        return null
    }

    @Suppress("UNCHECKED_CAST")
    fun map(m: Map<String, Any?>, key: String): Map<String, Any?> =
        (m[key] as? Map<String, Any?>).orEmpty()

    @Suppress("UNCHECKED_CAST")
    fun list(m: Map<String, Any?>, key: String): List<Map<String, Any?>> =
        (m[key] as? List<*>)?.filterIsInstance<Map<String, Any?>>().orEmpty()
}
