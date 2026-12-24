package mx.experiencebt.boletos.data.cliente

import android.content.Context
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import mx.experiencebt.boletos.data.Api
import mx.experiencebt.boletos.data.ApiError
import mx.experiencebt.boletos.data.Catalogo
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Config de cada cliente con *stale-while-revalidate* (ronda 9 §4.1): se pinta con la copia (archivo por host en
 * `files/clientes/`) y se refresca en segundo plano; sin copia ni red se usa la copia empaquetada
 * (`assets/clientes/{host}.json`), que la Feria trae siempre. Una respuesta fallida nunca borra la copia buena.
 */
class RepositorioCliente(private val ctx: Context) {
    private val dir = File(ctx.filesDir, "clientes")

    private fun archivo(host: String) = File(dir, host.lowercase().replace(Regex("[^a-z0-9.-]"), "_") + ".json")

    /** Lo mejor que hay sin red: copia guardada > copia empaquetada > solo el host (esqueleto y «Reintentar»). */
    fun inicial(host: String): ConfigCliente {
        guardada(host)?.let { return ConfigCliente.deSobre(it) }
        empaquetada(host)?.let { return ConfigCliente.deSobre(it, empaquetada = true) }
        return ConfigCliente.deSobre(JSONObject().put("host", host), empaquetada = true)
    }

    /** Cartelera de la app ExperienceBT guardada en el teléfono; vacía la primera vez. */
    fun plataforma(host: String): ConfigCliente = ConfigCliente.plataforma(guardada(host) ?: JSONObject().put("host", host))

    fun guardarPlataforma(host: String, eventos: JSONArray): ConfigCliente {
        val sobre = ConfigCliente.sobre(host, null, null, eventos, null, System.currentTimeMillis())
        escribir(host, sobre)
        return ConfigCliente.plataforma(sobre)
    }

    fun hayCopia(host: String): Boolean = archivo(host).exists() || empaquetada(host) != null

    private fun guardada(host: String): JSONObject? = runCatching {
        val f = archivo(host)
        if (!f.exists()) null else JSONObject(f.readText()).takeIf { it.optInt("version") == ConfigCliente.VERSION }
    }.getOrNull()

    private fun empaquetada(host: String): JSONObject? = runCatching {
        ctx.assets.open(Catalogo.copiaEmpaquetada(host)).bufferedReader().use { JSONObject(it.readText()) }
    }.getOrNull()

    /**
     * Baja en paralelo marca, ficha y cartelera del host. Lo que falle se queda como estaba en la copia. 404 «Tenant
     * not found» en un host de la lista: se registra y se sigue con la copia (no tumba la app). Devuelve null si no
     * llegó nada nuevo.
     */
    suspend fun refrescar(host: String, vistaPrevia: String? = null): ConfigCliente? = coroutineScope {
        val api = Api(host)
        val anterior = guardada(host) ?: empaquetada(host)
        val tenant = async { intento("tenant/current", host) { api.tenant() } }
        val eventos = async { intento("discovery/events", host) { api.cartelera(limite = 40) } }
        val t = tenant.await()
        // La ficha se pide con el subdominio del tema o el slug de la organización (ya conocido o recién bajado).
        val slug = t?.optJSONObject("theme")?.texto("subdomain")?.takeIf { it.isNotBlank() }
            ?: t?.texto("slug")?.takeIf { it.isNotBlank() }
            ?: anterior?.optJSONObject("tenant")?.let { it.optJSONObject("theme")?.texto("subdomain")?.ifBlank { null } ?: it.texto("slug") }
                ?.takeIf { it.isNotBlank() }
        val pagina = slug?.let { intento("tenant/storefront-page", host) { api.paginaTienda(it, vistaPrevia) } }
        val ev = eventos.await()
        if (t == null && pagina == null && ev == null) return@coroutineScope null
        val sobre = ConfigCliente.sobre(host, t, pagina, ev, anterior, System.currentTimeMillis())
        if (vistaPrevia == null) withContext(Dispatchers.IO) { escribir(host, sobre) }
        ConfigCliente.deSobre(sobre)
    }

    private suspend fun <T> intento(que: String, host: String, f: suspend () -> T): T? = try {
        f()
    } catch (e: ApiError) {
        if (e.status == 404) Log.w(TAG, "$que 404 en $host: se usa la copia")
        null
    } catch (e: org.json.JSONException) {
        Log.w(TAG, "$que ilegible en $host")
        null
    }

    private fun escribir(host: String, sobre: JSONObject) {
        runCatching {
            dir.mkdirs()
            val tmp = File(dir, archivo(host).name + ".tmp")
            tmp.writeText(sobre.toString())
            tmp.renameTo(archivo(host))
        }
    }

    /** La cartelera en caché del host sin tocar lo demás (jalar para actualizar en la cartelera). */
    fun guardarCartelera(host: String, eventos: JSONArray) {
        val anterior = guardada(host) ?: empaquetada(host) ?: return
        escribir(host, anterior.put("eventos", eventos))
    }

    companion object {
        private const val TAG = "ClienteEBT"

        /** Refrescar si la copia tiene más de 6 h, o 30 min al volver a primer plano (ronda 9 §4.1). */
        const val VIGENCIA_MS = 6 * 60 * 60_000L
        const val VIGENCIA_PRIMER_PLANO_MS = 30 * 60_000L

        fun vencida(c: ConfigCliente, ahoraMs: Long, primerPlano: Boolean): Boolean =
            c.obtenidaEn == 0L || ahoraMs - c.obtenidaEn > (if (primerPlano) VIGENCIA_PRIMER_PLANO_MS else VIGENCIA_MS)
    }
}
