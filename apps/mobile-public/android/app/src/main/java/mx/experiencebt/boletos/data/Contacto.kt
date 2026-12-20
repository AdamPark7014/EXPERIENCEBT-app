package mx.experiencebt.boletos.data

/**
 * Contacto oficial de soporte (ronda 8 §4.8). **Pendiente (c) de Adam**: no hay número ni correo oficiales todavía.
 * Mientras sean null, las filas de WhatsApp y correo no salen en la app (solo «Centro de ayuda»). No inventar datos:
 * al tenerlos, se ponen aquí y aparecen en Info, en Detalle de la compra y en los estados de error del boleto.
 */
object Contacto {
    /** Número de WhatsApp en formato internacional sin «+» ni espacios (p. ej. 5212221234567). */
    val whatsapp: String? = null

    /** Correo de soporte. */
    val correo: String? = null

    /** Horario de atención, p. ej. «Lun a dom, 9:00 a 21:00». */
    val horario: String? = null

    /** Mensaje inicial de WhatsApp; con folio si hay una orden (nunca el token). */
    fun textoWhatsapp(folio: String?): String =
        if (folio.isNullOrBlank()) "Hola, tengo una duda con la Feria de Puebla 2027." else "Hola, tengo una duda con mi compra $folio"

    fun asuntoCorreo(folio: String?): String = if (folio.isNullOrBlank()) "Ayuda" else "Ayuda · $folio"

    /** Cuerpo del correo: versión de la app, sistema y folio. Nunca el token ni el enlace del boleto. */
    fun cuerpoCorreo(folio: String?, versionApp: String, sistema: String): String = buildString {
        append("\n\n—\n")
        append("Folio: ").append(folio ?: "sin folio").append('\n')
        append("App: ").append(versionApp).append('\n')
        append("Sistema: ").append(sistema)
    }
}
