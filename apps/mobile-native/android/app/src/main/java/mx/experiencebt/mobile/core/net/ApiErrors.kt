package mx.experiencebt.mobile.core.net

import retrofit2.HttpException
import java.io.IOException

/**
 * Traduce cualquier fallo a una frase para el usuario.
 *
 * La API responde `{statusCode, message, correlationId}` con el mensaje ya en
 * espanol para 400/403/404/409; ahi el servidor sabe mejor que nosotros que
 * paso. Se parsea a mano y no con Moshi porque esto corre en la ruta de error
 * de toda la app: un adaptador que lance cambiaria un mensaje malo por un fallo.
 */
fun Throwable.toUserMessage(fallback: String = "No se pudo completar la operación"): String {
    when (this) {
        is HttpException -> {
            when (code()) {
                401 -> return "Tu sesión expiró. Inicia sesión de nuevo."
                403 -> return serverMessage() ?: "No tienes permiso para esta acción."
                404 -> return serverMessage() ?: "No se encontró el recurso."
                429 -> return serverMessage() ?: "Demasiados intentos. Espera un momento."
                in 500..599 -> return "Error del servidor. Intenta más tarde."
            }
            serverMessage()?.let { return it }
            if (code() == 400) return "Datos inválidos. Revisa el formulario."
            if (code() == 409) return "El registro cambió mientras lo editabas. Vuelve a intentarlo."
            return fallback
        }
        is IOException -> return "Sin conexión. Revisa tu red e intenta de nuevo."
    }
    return message?.takeIf { it.isNotBlank() } ?: fallback
}

fun Throwable.isSessionExpired(): Boolean = (this as? HttpException)?.code() == 401
fun Throwable.isForbidden(): Boolean = (this as? HttpException)?.code() == 403
fun Throwable.isOffline(): Boolean = this is IOException
fun Throwable.httpCode(): Int? = (this as? HttpException)?.code()

/** `code` y mensaje del cuerpo de un error de la API. El cuerpo solo se puede leer una vez: por eso van juntos. */
fun Throwable.codigoYMensaje(): Pair<String?, String?> {
    val body = (this as? HttpException)?.let { runCatching { it.response()?.errorBody()?.string() }.getOrNull() }?.trim().orEmpty()
    return (if (body.startsWith("{")) extractJsonField(body, "code") else null) to parseServerErrorBody(body)
}

/** Solo el `code`, sin gastar el cuerpo: el mensaje se puede leer despues. */
fun Throwable.codigo(): String? =
    runCatching { (this as? HttpException)?.response()?.errorBody()?.source()?.peek()?.readUtf8() }.getOrNull()?.let { extractJsonField(it, "code") }

/** El texto si se le puede ensenar a una persona; `null` si lo escribieron para programadores. */
fun legible(texto: String?): String? = texto?.takeIf { it.isNotBlank() }?.takeUnless(TECNICO::containsMatchIn)

/** Mensaje de negocio del body, si lo hay. */
fun HttpException.serverMessage(): String? {
    val body = runCatching { response()?.errorBody()?.string() }.getOrNull() ?: return null
    return legible(parseServerErrorBody(body))
}

/** Un aviso escrito para programadores ("organizationId es requerido...") no se le ensena a nadie. */
private val TECNICO = Regex("""organizationId|\b[a-z]{2,}(Id|Ids|At)\b|should not|must (be|not)|is required|not found|denied|cross-tenant|Bad Request|Internal server""")

fun parseServerErrorBody(body: String): String? {
    val trimmed = body.trim()
    if (trimmed.isEmpty()) return null
    // Un proxy caido devuelve HTML; ensenarselo al usuario es peor que nada.
    if (trimmed.startsWith("<")) return null
    if (!trimmed.startsWith("{")) return trimmed.takeIf { it.length in 1..300 }
    for (key in listOf("message", "error")) {
        extractJsonField(trimmed, key)?.let { return it }
    }
    return null
}

/** `"message": "texto"` o `"message": ["a", "b"]` (class-validator). */
private fun extractJsonField(json: String, key: String): String? {
    val idx = json.indexOf("\"$key\"")
    if (idx < 0) return null
    var i = json.indexOf(':', idx + key.length + 2)
    if (i < 0) return null
    i++
    while (i < json.length && json[i].isWhitespace()) i++
    if (i >= json.length) return null
    return when (json[i]) {
        '"' -> readJsonString(json, i)
        '[' -> {
            val items = mutableListOf<String>()
            var j = i + 1
            while (j < json.length && json[j] != ']') {
                if (json[j] == '"') {
                    val s = readJsonString(json, j) ?: break
                    items.add(s)
                    j += s.length + 2
                } else j++
            }
            items.filter { it.isNotBlank() }.joinToString(". ").takeIf { it.isNotBlank() }
        }
        else -> null
    }
}

private fun readJsonString(json: String, openQuoteIdx: Int): String? {
    val sb = StringBuilder()
    var i = openQuoteIdx + 1
    while (i < json.length) {
        val c = json[i]
        when {
            c == '\\' && i + 1 < json.length -> {
                when (val n = json[i + 1]) {
                    'n' -> sb.append('\n'); 't' -> sb.append('\t'); '"' -> sb.append('"')
                    '\\' -> sb.append('\\'); '/' -> sb.append('/')
                    'u' -> {
                        val hex = json.substring(i + 2, minOf(i + 6, json.length))
                        hex.toIntOrNull(16)?.let { sb.append(it.toChar()); i += 4 }
                    }
                    else -> sb.append(n)
                }
                i += 2
            }
            c == '"' -> return sb.toString()
            else -> { sb.append(c); i++ }
        }
    }
    return null
}
