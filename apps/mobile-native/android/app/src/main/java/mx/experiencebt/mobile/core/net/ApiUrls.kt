package mx.experiencebt.mobile.core.net

import mx.experiencebt.mobile.BuildConfig

fun apiBaseUrl(): String = BuildConfig.API_BASE_URL.trimEnd('/')

/**
 * Origen del host que sirve la API (sin `/api/v1`). Los carteles y logos vienen
 * como rutas relativas o absolutas; esto resuelve las relativas.
 */
fun apiOrigin(): String {
    val base = apiBaseUrl()
    val idx = base.indexOf("/api")
    return if (idx > 0) base.substring(0, idx) else base
}

fun toAbsoluteUrl(maybeRelative: String?): String {
    val url = (maybeRelative ?: "").trim()
    if (url.isBlank()) return ""
    if (url.startsWith("http://") || url.startsWith("https://")) return url
    val path = if (url.startsWith("/")) url else "/$url"
    return apiOrigin().trimEnd('/') + path
}
