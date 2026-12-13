package mx.experiencebt.boletos.data

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject

/**
 * Boletos del comprador guardados en el teléfono. Cada orden guarda su enlace con
 * token (el mismo del correo) y los códigos QR ya descargados, para que en la puerta
 * de la feria se abran sin señal.
 */
data class OrdenGuardada(
    val host: String,
    val publicId: String,
    val token: String,
    val titulo: String,
    val estado: String,
    val codigos: List<String>,
    val guardadaEn: Long,
) {
    val pagada: Boolean get() = estado == "COMPLETED"
    val evento: EventoCatalogo? get() = Catalogo.porHost(host)
}

class Cartera(context: Context) {
    private val prefs = context.getSharedPreferences("boletos", Context.MODE_PRIVATE)
    private val _ordenes = MutableStateFlow(leer())
    val ordenes: StateFlow<List<OrdenGuardada>> = _ordenes

    fun guardar(orden: OrdenGuardada) {
        val resto = _ordenes.value.filterNot { it.publicId == orden.publicId }
        escribir(listOf(orden) + resto)
    }

    fun quitar(publicId: String) = escribir(_ordenes.value.filterNot { it.publicId == publicId })

    fun buscar(publicId: String): OrdenGuardada? = _ordenes.value.firstOrNull { it.publicId == publicId }

    private fun escribir(lista: List<OrdenGuardada>) {
        val arr = JSONArray()
        lista.forEach { o ->
            arr.put(
                JSONObject()
                    .put("host", o.host)
                    .put("publicId", o.publicId)
                    .put("token", o.token)
                    .put("titulo", o.titulo)
                    .put("estado", o.estado)
                    .put("codigos", JSONArray(o.codigos))
                    .put("guardadaEn", o.guardadaEn),
            )
        }
        prefs.edit().putString("ordenes", arr.toString()).apply()
        _ordenes.value = lista
    }

    private fun leer(): List<OrdenGuardada> {
        val raw = prefs.getString("ordenes", null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                val cods = o.optJSONArray("codigos") ?: JSONArray()
                OrdenGuardada(
                    host = o.getString("host"),
                    publicId = o.getString("publicId"),
                    token = o.optString("token"),
                    titulo = o.optString("titulo"),
                    estado = o.optString("estado"),
                    codigos = (0 until cods.length()).map { cods.getString(it) },
                    guardadaEn = o.optLong("guardadaEn"),
                )
            }
        }.getOrDefault(emptyList())
    }

    companion object {
        /**
         * Lee el enlace del correo de compra: `https://{host}/orders/{publicId}?token=…`
         * o `experiencebt://orden/{publicId}?token=…&host=…`. Devuelve host, id y token.
         */
        fun leerEnlace(texto: String): Triple<String, String, String>? {
            val inicio = listOf("https://", "http://", "experiencebt://")
                .map { texto.indexOf(it) }.filter { it >= 0 }.minOrNull() ?: return null
            val limpio = texto.substring(inicio).split(Regex("\\s")).first()
            val uri = runCatching { Uri.parse(limpio) }.getOrNull() ?: return null
            val token = uri.getQueryParameter("token")?.takeIf { it.isNotBlank() } ?: return null
            return when (uri.scheme) {
                "https", "http" -> {
                    val seg = uri.pathSegments
                    val i = seg.indexOf("orders")
                    if (i < 0 || i + 1 >= seg.size) return null
                    val host = uri.host ?: return null
                    if (Catalogo.porHost(host) == null) return null
                    Triple(host, seg[i + 1], token)
                }
                "experiencebt" -> {
                    val id = uri.pathSegments.firstOrNull() ?: return null
                    val host = uri.getQueryParameter("host") ?: Catalogo.feria.host
                    Triple(host, id, token)
                }
                else -> null
            }
        }
    }
}
