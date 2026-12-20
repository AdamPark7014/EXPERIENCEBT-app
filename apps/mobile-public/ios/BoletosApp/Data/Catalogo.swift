import Foundation

/// Eventos que publica la app. Cada evento vive en su host (tenant) y la API lo
/// resuelve por ese Host. Hoy hay uno: la Feria de Puebla 2027.
///
/// Lo que la API da (título, fechas, precio, cupo, estado de venta) se lee de la
/// API; aquí solo va lo editorial que no guarda, el mismo copy de
/// `apps/web/components/feria/feria-content.ts` y del Android (`data/Catalogo.kt`).
struct EventoCatalogo {
    enum Icono { case microfono, llama, rueda, pabellon, cocina, ganado
        var sistema: String {
            switch self {
            case .microfono: "music.mic"
            case .llama: "flame"
            case .rueda: "ferriswheel"
            case .pabellon: "storefront"
            case .cocina: "fork.knife"
            case .ganado: "leaf"
            }
        }
    }

    struct Atraccion: Identifiable { let nombre: String; let texto: String; let icono: Icono; var id: String { nombre } }
    struct Vivencia: Identifiable { let titulo: String; let texto: String; let foto: String; let etiqueta: String; var id: String { titulo } }
    struct Pregunta: Identifiable { let q: String; let a: String; var id: String { q } }

    let host: String
    let slug: String
    let nombre: String
    let edicion: String
    let lema: String
    let fechas: String
    let horario: String
    /// Horario en 24 h para el dato en mono.
    let horarioCorto: String
    let sede: String
    let direccion: String
    let mapsQuery: String
    let portada: String
    let arte: String
    let atracciones: [Atraccion]
    let vivencias: [Vivencia]
    let cifras: [(String, String)]
    let preguntas: [Pregunta]
    let beneficios: [String]
    let avisoExclusividad: String
    let ventaCerradaTitulo: String
    let ventaCerradaTexto: String
    /// «La venta abre el 15 de enero, 10:00»: franja de Comprar y nota del Inicio.
    let aperturaTexto: String
    let aperturaPorOmision: Date

    var apiBase: URL { URL(string: "https://\(host)/api/v1")! }
    var web: URL { URL(string: "https://\(host)")! }
}

enum Catalogo {
    static let feria = EventoCatalogo(
        host: "feriapuebla.experiencebt.com.mx",
        slug: "feria-puebla-2027",
        nombre: "Feria de Puebla",
        edicion: "2027",
        lema: "La fiesta más grande de Puebla",
        fechas: "22 abr – 9 may, 2027",
        horario: "10:00 a. m. a 2:00 a. m.",
        horarioCorto: "10:00 – 02:00",
        sede: "Centro Expositor de Puebla",
        direccion: "Zona histórica de Los Fuertes, Puebla, Pue.",
        mapsQuery: "Centro Expositor Los Fuertes Puebla",
        portada: "feria_portada",
        arte: "feria_rueda",
        atracciones: [
            .init(nombre: "Teatro del Pueblo", texto: "Conciertos cada noche desde las 21:00. Incluido.", icono: .microfono),
            .init(nombre: "Palenque", texto: "Regional y pop en formato íntimo. Boleto aparte.", icono: .llama),
            .init(nombre: "Juegos mecánicos", texto: "Rueda de la fortuna, montañas y zona infantil.", icono: .rueda),
            .init(nombre: "Pabellones", texto: "Tecnología, fútbol, artesanos y el país invitado.", icono: .pabellon),
            .init(nombre: "Cocineras tradicionales", texto: "Mole poblano, chalupas, cemitas y camotes.", icono: .cocina),
            .init(nombre: "Expo ganadera", texto: "La tradición agropecuaria del estado.", icono: .ganado),
        ],
        vivencias: [
            .init(titulo: "Teatro del Pueblo", texto: "Un concierto cada noche, incluido con tu entrada.", foto: "foto_teatro", etiqueta: "Incluido"),
            .init(titulo: "Palenque", texto: "Boletos por fecha cuando salga la cartelera.", foto: "foto_palenque", etiqueta: "Próximamente"),
            .init(titulo: "Cómo llegar", texto: "Los Fuertes, en el corazón histórico de Puebla.", foto: "foto_llegar", etiqueta: "Mapa"),
        ],
        cifras: [("+2 M", "visitantes"), ("18", "días de fiesta"), ("+300", "artistas"), ("10", "pabellones")],
        preguntas: [
            .init(q: "¿Mi entrada sirve para cualquier día?", a: "Sí. Vale para un acceso en cualquier día de la feria; el QR se marca como usado al pasar el torniquete."),
            .init(q: "¿El Teatro del Pueblo cuesta aparte?", a: "No. Los conciertos del Teatro del Pueblo están incluidos con tu entrada, hasta llenar el aforo."),
            .init(q: "¿Cómo recibo mis boletos?", a: "Al pagar quedan aquí, en Mis boletos, y te llegan por correo. Funcionan sin señal: no hace falta imprimir."),
            .init(q: "¿Puedo pagar en efectivo?", a: "En la app pagas con tarjeta. En las taquillas de la sede se acepta efectivo y tarjeta."),
            .init(q: "¿Necesito imprimir?", a: "No. Muestra el QR desde la app; cambia cada 15 s y funciona sin señal."),
            .init(q: "¿Puedo pasar mi boleto a otra persona?", a: "No. En la Feria los boletos no se transfieren ni se revenden: cómpralos solo aquí o en taquillas."),
            .init(q: "¿Puedo salir y volver a entrar?", a: "No. Cada acceso entra una sola vez."),
            .init(q: "¿Hay reembolsos?", a: "No, salvo cancelación del evento."),
            .init(q: "¿Me dan factura?", a: "Por ahora pide tu factura al organizador con tu folio."),
            .init(q: "Cambié de teléfono, ¿cómo recupero mis boletos?", a: "En Mis boletos toca «Agregar» y pega el enlace «Ver mis boletos» de tu correo, o pide que te lo reenviemos con el correo con el que compraste."),
        ],
        beneficios: ["Teatro del Pueblo incluido", "Pabellones, expo y zona gastronómica", "Acceso rápido con QR en torniquete"],
        avisoExclusividad: "Compra solo aquí o en taquillas autorizadas. Cada QR entra una sola vez.",
        ventaCerradaTitulo: "La venta abre el 15 de enero",
        ventaCerradaTexto: "Ese día podrás comprar aquí y recibir tu QR al instante.",
        aperturaTexto: "La venta abre el 15\u{00A0}de\u{00A0}enero,\u{00A0}10:00",
        aperturaPorOmision: ISO8601DateFormatter().date(from: "2027-01-15T16:00:00Z")!
    )

    static let eventos = [feria]

    static func porHost(_ host: String?) -> EventoCatalogo? {
        guard let host else { return nil }
        return eventos.first { $0.host.caseInsensitiveCompare(host) == .orderedSame }
    }
}
