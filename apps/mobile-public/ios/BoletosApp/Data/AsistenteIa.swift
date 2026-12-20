import Foundation

/// «Pregúntale a {evento}» (ronda 9 §4.6, ola 3). La app manda la pregunta a `POST /assistant/ask`; si la API dice que
/// no (tope del mes, sin IA, sin red) contesta aquí mismo con la FAQ de la ficha y ofrece «Contactar soporte».
/// Misma lógica que `AsistenteIa.kt` de Android.
enum AsistenteIa {
    enum Accion: String, CaseIterable {
        case abrirBoleto = "abrir_boleto"
        case comprar
        case comoLlegar = "como_llegar"
        case contacto
        case recuperar

        var texto: String {
            switch self {
            case .abrirBoleto: "Ver mi boleto"
            case .comprar: "Comprar boletos"
            case .comoLlegar: "Cómo llegar"
            case .contacto: "Contactar soporte"
            case .recuperar: "Recuperar mis boletos"
            }
        }

        var icono: String {
            switch self {
            case .abrirBoleto: "ticket"
            case .comprar: "bag"
            case .comoLlegar: "arrow.triangle.turn.up.right.diamond"
            case .contacto: "bubble.left"
            case .recuperar: "envelope.open"
            }
        }
    }

    struct Boton: Equatable, Hashable {
        let accion: Accion
        var publicId: String? = nil
    }

    struct Turno: Identifiable, Equatable {
        let id = UUID()
        let deUsuario: Bool
        let texto: String
        var botones: [Boton] = []
        /// La respuesta salió de la FAQ del teléfono, no de la IA.
        var local = false
    }

    struct Respuesta: Equatable {
        let texto: String
        let botones: [Boton]
        let segura: Bool
    }

    static let maxPregunta = 300

    static func cuerpo(pregunta: String, eventoSlug: String?, historial: [Turno], ordenes: [(String, String)]) -> [String: Any] {
        var o: [String: Any] = [
            "question": String(pregunta.trimmingCharacters(in: .whitespacesAndNewlines).prefix(maxPregunta)),
            "locale": "es-MX",
        ]
        if let eventoSlug, eventoSlug.range(of: #"^[a-z0-9-]{1,120}$"#, options: .regularExpression) != nil {
            o["eventSlug"] = eventoSlug
        }
        let previos = historial.filter { !$0.local }.suffix(6)
        if !previos.isEmpty {
            o["history"] = previos.map { ["role": $0.deUsuario ? "user" : "assistant", "text": String($0.texto.prefix(800))] }
        }
        let validas = ordenes.filter { id, token in
            id.range(of: #"^[A-Za-z0-9_-]{4,40}$"#, options: .regularExpression) != nil && (16...600).contains(token.count)
        }.prefix(5)
        if !validas.isEmpty { o["orders"] = validas.map { ["publicId": $0.0, "token": $0.1] } }
        return o
    }

    static func leer(_ datos: Data) -> Respuesta {
        let o = (try? JSONSerialization.jsonObject(with: datos)) as? [String: Any] ?? [:]
        var vistos = Set<Boton>()
        let botones: [Boton] = ((o["actions"] as? [[String: Any]]) ?? []).compactMap { a in
            guard let accion = Accion(rawValue: a["type"] as? String ?? "") else { return nil }
            let id = (a["publicId"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            let b = Boton(accion: accion, publicId: accion == .abrirBoleto ? id : nil)
            return vistos.insert(b).inserted ? b : nil
        }
        let texto = (o["answer"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return Respuesta(texto: texto, botones: Array(botones.prefix(3)), segura: (o["confidence"] as? String) != "baja")
    }

    /// La pregunta de la FAQ que más palabras comparte con la del comprador; nil si ninguna comparte una con contenido.
    static func buscarEnFaq(_ pregunta: String, faq: [(String, String)]) -> (String, String)? {
        let buscadas = palabras(pregunta)
        guard !buscadas.isEmpty else { return nil }
        var mejor: ((String, String), Int)?
        for par in faq {
            let enP = palabras(par.0), enR = palabras(par.1)
            let puntos = buscadas.reduce(0) { $0 + (enP.contains($1) ? 3 : 0) + (enR.contains($1) ? 1 : 0) }
            if puntos > 0, puntos > (mejor?.1 ?? 0) { mejor = (par, puntos) }
        }
        return mejor?.0
    }

    static func respuestaLocal(_ pregunta: String, faq: [(String, String)]) -> Turno {
        if let hallada = buscarEnFaq(pregunta, faq: faq) {
            return Turno(deUsuario: false, texto: hallada.1, botones: [Boton(accion: .contacto)], local: true)
        }
        return Turno(deUsuario: false, texto: "Ahorita no puedo responder eso. Escríbele al equipo del evento y te ayudan.",
                     botones: [Boton(accion: .contacto)], local: true)
    }

    /// Sugerencias del inicio: preguntas de la FAQ y, si no hay, las de siempre.
    static func sugerencias(faq: [(String, String)], conBoletos: Bool) -> [String] {
        let base = faq.map { $0.0.trimmingCharacters(in: .whitespaces) }.filter { (4...80).contains($0.count) }.prefix(3)
        var fijas: [String] = []
        if conBoletos { fijas.append("¿Dónde está mi boleto?") }
        fijas += ["¿A qué hora abren las puertas?", "¿Cómo llego?", "¿Puedo pedir reembolso?"]
        var vistas = Set<String>()
        return (Array(base) + fijas).filter { vistas.insert(normalizar($0)).inserted }.prefix(4).map { $0 }
    }

    /// Id de instalación para el tope diario por teléfono de la API; no identifica a la persona.
    static var idInstalacion: String {
        if let id = UserDefaults.standard.string(forKey: "instalacion") { return id }
        let nuevo = UUID().uuidString.lowercased()
        UserDefaults.standard.set(nuevo, forKey: "instalacion")
        return nuevo
    }

    static func normalizar(_ s: String) -> String {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es_MX")).lowercased()
    }

    static func palabras(_ s: String) -> Set<String> {
        let partes = normalizar(s).components(separatedBy: CharacterSet.alphanumerics.inverted)
        return Set(partes.filter { $0.count >= 3 && !vacias.contains($0) }.map(raiz))
    }

    /// Raíz pobre: quita el plural para que «boletos» encuentre «boleto».
    private static func raiz(_ w: String) -> String {
        if w.count > 4, w.hasSuffix("es") { return String(w.dropLast(2)) }
        if w.count > 3, w.hasSuffix("s") { return String(w.dropLast()) }
        return w
    }

    private static let vacias: Set<String> = [
        "que", "como", "cual", "cuales", "donde", "cuando", "para", "por", "con", "los", "las", "del", "una", "uno", "unos",
        "unas", "hay", "puedo", "puede", "pueden", "tengo", "tiene", "esta", "este", "esto", "son", "ser", "mas", "muy", "sin",
        "sus", "mis", "evento", "hola", "favor", "quiero", "saber",
    ]
}
