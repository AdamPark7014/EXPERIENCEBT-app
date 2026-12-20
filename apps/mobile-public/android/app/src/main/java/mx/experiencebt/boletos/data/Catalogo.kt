package mx.experiencebt.boletos.data

import androidx.annotation.DrawableRes
import mx.experiencebt.boletos.R

/**
 * Eventos que publica la app. Cada evento vive en su propio host (tenant) y la API
 * lo resuelve por ese Host. Hoy hay uno: la Feria de Puebla 2027.
 *
 * Lo que la API ya da (titulo, fechas, precio, cupo, estado de venta) se lee de la API;
 * aqui solo va lo editorial que la API no guarda, el mismo copy de
 * `apps/web/components/feria/feria-content.ts` y `apps/web/lib/event-config.ts`.
 */
data class EventoCatalogo(
    val host: String,
    val slug: String,
    val nombre: String,
    val edicion: String,
    val lema: String,
    val fechas: String,
    val horario: String,
    val sede: String,
    val direccion: String,
    val mapsQuery: String,
    @DrawableRes val portada: Int,
    @DrawableRes val arte: Int,
    @DrawableRes val logo: Int,
    val atracciones: List<Atraccion>,
    val vivencias: List<Vivencia>,
    val cifras: List<Pair<String, String>>,
    val preguntas: List<Pair<String, String>>,
    val beneficios: List<String>,
    val avisoExclusividad: String,
    val ventaCerradaTitulo: String,
    val ventaCerradaTexto: String,
) {
    val apiBase: String get() = "https://$host/api/v1"
    val web: String get() = "https://$host"
}

enum class IconoAtraccion { Microfono, Llama, Rueda, Pabellon, Cocina, Ganado }

data class Atraccion(val nombre: String, val texto: String, val icono: IconoAtraccion)

data class Vivencia(val titulo: String, val texto: String, @DrawableRes val foto: Int, val etiqueta: String)

object Catalogo {
    val feria = EventoCatalogo(
        host = "feriapuebla.experiencebt.com.mx",
        slug = "feria-puebla-2027",
        nombre = "Feria de Puebla",
        edicion = "2027",
        lema = "La fiesta más grande de Puebla",
        fechas = "22 abr – 9 may, 2027",
        horario = "10:00 a. m. a 2:00 a. m.",
        sede = "Centro Expositor de Puebla",
        direccion = "Zona histórica de Los Fuertes, Puebla, Pue.",
        mapsQuery = "Centro Expositor Los Fuertes Puebla",
        portada = R.drawable.feria_portada,
        arte = R.drawable.feria_rueda,
        logo = R.drawable.feria_logo,
        atracciones = listOf(
            Atraccion("Teatro del Pueblo", "Conciertos cada noche desde las 21:00. Incluido.", IconoAtraccion.Microfono),
            Atraccion("Palenque", "Regional y pop en formato íntimo. Boleto aparte.", IconoAtraccion.Llama),
            Atraccion("Juegos mecánicos", "Rueda de la fortuna, montañas y zona infantil.", IconoAtraccion.Rueda),
            Atraccion("Pabellones", "Tecnología, fútbol, artesanos y el país invitado.", IconoAtraccion.Pabellon),
            Atraccion("Cocineras tradicionales", "Mole poblano, chalupas, cemitas y camotes.", IconoAtraccion.Cocina),
            Atraccion("Expo ganadera", "La tradición agropecuaria del estado.", IconoAtraccion.Ganado),
        ),
        vivencias = listOf(
            Vivencia("Teatro del Pueblo", "Un concierto cada noche, incluido con tu entrada.", R.drawable.foto_teatro, "Incluido"),
            Vivencia("Palenque", "Boletos por fecha cuando salga la cartelera.", R.drawable.foto_palenque, "Próximamente"),
            Vivencia("Cómo llegar", "Los Fuertes, en el corazón histórico de Puebla.", R.drawable.foto_llegar, "Mapa"),
        ),
        cifras = listOf(
            "+2 M" to "visitantes",
            "18" to "días de fiesta",
            "+300" to "artistas",
            "10" to "pabellones",
        ),
        preguntas = listOf(
            "¿Mi entrada sirve para cualquier día?" to
                "Sí. Vale para un acceso en cualquier día de la feria; el QR se marca como usado al pasar el torniquete.",
            "¿El Teatro del Pueblo cuesta aparte?" to
                "No. Los conciertos del Teatro del Pueblo están incluidos con tu entrada, hasta llenar el aforo.",
            "¿Cómo recibo mis boletos?" to
                "Al pagar quedan aquí, en Mis boletos, y te llegan por correo. Funcionan sin señal: no hace falta imprimir.",
            "¿Puedo pagar en efectivo?" to
                "En la app pagas con tarjeta. En las taquillas de la sede se acepta efectivo y tarjeta.",
            "¿Necesito imprimir mi boleto?" to
                "No. Muestra el QR desde la app; cambia cada 15 s y funciona sin señal.",
            "¿Puedo pasar mi boleto a otra persona?" to
                "No. En la Feria los boletos no se transfieren ni se revenden: cómpralos solo aquí o en taquillas.",
            "¿Puedo salir y volver a entrar?" to
                "No. Cada acceso entra una sola vez.",
            "¿Hay reembolsos?" to
                "No, salvo cancelación del evento.",
            "¿Cómo pido factura?" to
                "Por ahora pide tu factura al organizador con tu folio.",
            "Cambié de teléfono, ¿cómo recupero mis boletos?" to
                "Abre el enlace «Ver mis boletos» de tu correo en el teléfono nuevo, o en Mis boletos toca «Recuperar mis boletos» y te lo reenviamos.",
        ),
        beneficios = listOf(
            "Teatro del Pueblo incluido",
            "Pabellones, expo y zona gastronómica",
            "Acceso rápido con QR en torniquete",
        ),
        avisoExclusividad = "Compra solo aquí o en taquillas autorizadas. Cada QR entra una sola vez.",
        ventaCerradaTitulo = "La venta abre el 15 de enero",
        ventaCerradaTexto = "Ese día podrás comprar aquí y recibir tu QR al instante.",
    )

    val eventos: List<EventoCatalogo> = listOf(feria)

    fun porHost(host: String?): EventoCatalogo? = eventos.firstOrNull { it.host.equals(host, ignoreCase = true) }
}
