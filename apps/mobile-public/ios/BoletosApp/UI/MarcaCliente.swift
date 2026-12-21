import SwiftUI

/// Marca del cliente sobre el canon «Cromo y escenario» (`.ai/drafts/app-publica-ronda-9.md` §4.2).
///
/// Porta tal cual `hexToRgb`, `luminance`, `contrastRatio`, `mix`, `saturation`, `ensureContrast` y la parte de
/// `autoThemeTokens` que usa la app (`action`, `onAction`, `accentInk`, `deep`) de
/// `packages/shared/src/storefront-page.ts`. El cliente solo cambia **un papel**: el acento (botón primario y foco).
/// Neutros, semánticos, tipografía de interfaz y el QR no se tiñen nunca.
enum MarcaCliente {
    // MARK: Color (mismo cálculo que la web)

    /// `#RRGGBB` → (r, g, b) 0–255. Acepta sin `#`; cualquier otra forma es `nil`.
    static func rgb(_ hex: String) -> (Double, Double, Double)? {
        var s = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasPrefix("#") { s.removeFirst() }
        guard s.count == 6, s.allSatisfy(\.isHexDigit), let n = UInt32(s, radix: 16) else { return nil }
        return (Double((n >> 16) & 255), Double((n >> 8) & 255), Double(n & 255))
    }

    static func hex(_ r: Double, _ g: Double, _ b: Double) -> String {
        // `Math.round` de JS redondea .5 hacia arriba; con valores ≥ 0 es lo mismo que `.toNearestOrAwayFromZero`.
        let canal = { (v: Double) -> String in
            let n = Int(min(255, max(0, v)).rounded(.toNearestOrAwayFromZero))
            return String(format: "%02x", n)
        }
        return "#" + canal(r) + canal(g) + canal(b)
    }

    static func luminancia(_ hex: String) -> Double {
        let (r, g, b) = rgb(hex) ?? (0, 0, 0)
        let lineal = { (v: Double) -> Double in
            let c = v / 255
            return c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * lineal(r) + 0.7152 * lineal(g) + 0.0722 * lineal(b)
    }

    static func contraste(_ a: String, _ b: String) -> Double {
        let la = luminancia(a)
        let lb = luminancia(b)
        return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
    }

    static func mezcla(_ a: String, _ b: String, _ t: Double) -> String {
        let ra = rgb(a) ?? (0, 0, 0)
        let rb = rgb(b) ?? (0, 0, 0)
        return hex(ra.0 + (rb.0 - ra.0) * t, ra.1 + (rb.1 - ra.1) * t, ra.2 + (rb.2 - ra.2) * t)
    }

    /// Saturación HSL (0–1): distingue un color de marca de un gris.
    static func saturacion(_ hex: String) -> Double {
        let (r0, g0, b0) = rgb(hex) ?? (0, 0, 0)
        let r = r0 / 255, g = g0 / 255, b = b0 / 255
        let mx = max(r, g, b), mn = min(r, g, b)
        if mx == mn { return 0 }
        let l = (mx + mn) / 2
        return (mx - mn) / (l > 0.5 ? 2 - mx - mn : mx + mn)
    }

    /// Oscurece (o aclara) el color hasta llegar al contraste pedido contra `fondo` (mismo bucle que la web,
    /// pasos de 0.05 acumulados en coma flotante).
    static func asegurarContraste(_ color: String, _ fondo: String, _ minimo: Double) -> String {
        guard rgb(color) != nil else { return luminancia(fondo) > 0.5 ? "#111111" : "#ffffff" }
        if contraste(color, fondo) >= minimo { return color.lowercased() }
        let destino = luminancia(fondo) > 0.4 ? "#000000" : "#ffffff"
        var t = 0.05
        while t <= 1.0001 {
            let c = mezcla(color, destino, t)
            if contraste(c, fondo) >= minimo { return c }
            t += 0.05
        }
        return destino
    }

    /// Primer color con saturación ≥ 0.28 entre acento → secundario → primario (`nil` si la marca es solo grises).
    static func colorAccion(primario: String, secundario: String, acento: String?) -> String? {
        let p = rgb(primario) != nil ? primario : "#1f2a5c"
        let s = rgb(secundario) != nil ? secundario : p
        return [acento ?? "", s, p].first { rgb($0) != nil && saturacion($0) >= 0.28 }
    }

    /// Subconjunto de `autoThemeTokens(brand, 'claro')` de la web: lo comparan los vectores de `autoprueba()`.
    static func tokensWeb(primario: String, secundario: String, acento: String?) -> (accion: String, sobreAccion: String, tintaAcento: String, profundo: String) {
        let p = rgb(primario) != nil ? primario : "#1f2a5c"
        let accion = colorAccion(primario: primario, secundario: secundario, acento: acento) ?? "#e8473b"
        let suave = mezcla(p, "#ffffff", 0.94)
        let profundo = asegurarContraste(mezcla(p, "#05060a", 0.35), "#ffffff", 9)
        let sobre = contraste(accion, "#ffffff") >= 4.5 ? "#ffffff" : "#111111"
        let segura = contraste(accion, sobre) >= 4.5 ? accion : asegurarContraste(accion, sobre, 4.5)
        let tinta = asegurarContraste(accion, suave, 4.6)
        return (segura, sobre, tinta, profundo)
    }

    // MARK: Tokens de la app

    /// Lo que la marca cambia en una paleta (claro u oscuro). Todo en `#rrggbb`.
    struct Tokens: Equatable {
        /// Botón primario, selección y punto de «boleto nuevo».
        var acento: String
        var sobreAcento: String
        /// Enlaces y cifras resaltadas (≥ 4.5:1 sobre la superficie).
        var acentoTexto: String
        /// Anillo de foco: el acento si llega a 3:1 contra el fondo; si no, el texto.
        var foco: String
        /// Superficie fuerte del evento (héroe sin foto, cabecera del pase de marca blanca). Texto blanco ≥ 9:1.
        var profundo: String
    }

    /// Fondos del canon donde se mide el contraste (ronda 6).
    static let fondoClaro = "#f2f3f5", superficieClara = "#ffffff", textoClaro = "#0b0d10"
    static let fondoOscuro = "#050506", superficieOscura = "#121418", textoOscuro = "#f4f6f8"
    /// Superficie oscura de referencia del plan para aclarar el acento.
    static let referenciaOscura = "#111316"

    /// Tokens de una marca. `accion = nil` (marca de grises o sin `theme`) → acento neutro del canon (tinta).
    static func tokens(primario: String, secundario: String, acento: String?, oscuro: Bool) -> Tokens {
        let base = rgb(primario) != nil ? primario : "#1f2a5c"
        let profundo = asegurarContraste(mezcla(base, "#05060a", 0.35), "#ffffff", 9)
        guard let accion = colorAccion(primario: primario, secundario: secundario, acento: acento) else {
            return neutro(oscuro: oscuro, profundo: profundo)
        }
        return derivar(accion: accion, oscuro: oscuro, profundo: profundo)
    }

    /// Acento fijo de la build (la Feria: rosa mexicano en claro y su versión de sala en oscuro).
    static func fijo(_ color: String, oscuro: Bool, profundo: String? = nil) -> Tokens {
        derivar(accion: color, oscuro: oscuro, profundo: profundo ?? asegurarContraste(mezcla(color, "#05060a", 0.35), "#ffffff", 9),
                aclarar: false)
    }

    /// Canon sin marca: tinta en claro, casi blanco en oscuro.
    static func neutro(oscuro: Bool, profundo: String = "#0b0d10") -> Tokens {
        oscuro
            ? Tokens(acento: textoOscuro, sobreAcento: "#111111", acentoTexto: textoOscuro, foco: textoOscuro, profundo: profundo)
            : Tokens(acento: textoClaro, sobreAcento: "#ffffff", acentoTexto: textoClaro, foco: textoClaro, profundo: profundo)
    }

    private static func derivar(accion: String, oscuro: Bool, profundo: String, aclarar: Bool = true) -> Tokens {
        // En oscuro el mismo tono con más luz, hasta 4.5:1 sobre la superficie de sala.
        let color = oscuro && aclarar ? asegurarContraste(accion, referenciaOscura, 4.5) : accion.lowercased()
        // En claro, letra blanca si el color llega a 3:1 (se oscurece un poco); en oscuro 4.5, para no apagarlo.
        let sobre = contraste(color, "#ffffff") >= (oscuro ? 4.5 : 3) ? "#ffffff" : "#111111"
        let boton = contraste(color, sobre) >= 4.5 ? color : asegurarContraste(color, sobre, 4.5)
        let superficie = oscuro ? superficieOscura : superficieClara
        let fondo = oscuro ? fondoOscuro : fondoClaro
        let texto = oscuro ? textoOscuro : textoClaro
        let tinta = asegurarContraste(boton, superficie, 4.6)
        let foco = contraste(boton, fondo) >= 3 ? boton : texto
        return Tokens(acento: boton, sobreAcento: sobre, acentoTexto: tinta, foco: foco, profundo: profundo)
    }

    // MARK: Prueba de vectores (sin target de pruebas: corre en DEBUG al arrancar, como `QrDinamico.autoprueba`)

    /// Salidas de `autoThemeTokens(brand, 'claro')` de `packages/shared` (dist, 20-12-2026) para 20 marcas:
    /// (primario, secundario, acento, action, onAction, accentInk, deep). Si la web cambia la fórmula, regenerar.
    static let vectores: [(String, String, String?, String, String, String, String)] = [
        ("#E6007E", "#FF3FA4", nil, "#FF3FA4", "#111111", "#bf2f7b", "#8f0251"),
        ("#1f2a5c", "#1f2a5c", nil, "#1f2a5c", "#ffffff", "#1f2a5c", "#161d3f"),
        ("#FFD400", "#FFD400", nil, "#FFD400", "#111111", "#806a00", "#544602"),
        ("#000000", "#808080", nil, "#e8473b", "#111111", "#ba392f", "#020204"),
        ("#D0021B", "#D0021B", nil, "#D0021B", "#ffffff", "#d0021b", "#890315"),
        ("#00B8D9", "#ffffff", nil, "#00B8D9", "#111111", "#00788d", "#014f5e"),
        ("#1a0b3b", "#fff6e5", nil, "#fff6e5", "#111111", "#66625c", "#13092a"),
        ("#980106", "#064798", "#b8c200", "#b8c200", "#111111", "#656b00", "#650307"),
        ("#777777", "#aaaaaa", nil, "#e8473b", "#111111", "#c53c32", "#474749"),
        ("#ffffff", "#f0f0f0", nil, "#e8473b", "#111111", "#d14035", "#434344"),
        ("#0B7A4B", "#3DDC97", nil, "#3DDC97", "#111111", "#227953", "#095134"),
        ("#5B2A86", "#F2C14E", "#E4572E", "#E4572E", "#111111", "#b64625", "#3d1d5b"),
        ("#222222", "#333333", "#FF6B00", "#FF6B00", "#111111", "#b34b00", "#18181a"),
        ("#00FF00", "#00FF00", nil, "#00FF00", "#111111", "#008000", "#015402"),
        ("#123456", "#abcdef", nil, "#abcdef", "#111111", "#566778", "#0d243b"),
        ("#F5F5DC", "#F5F5DC", nil, "#F5F5DC", "#111111", "#6e6e63", "#484842"),
        ("#8B4513", "#DEB887", nil, "#DEB887", "#111111", "#7a654a", "#5c2f10"),
        ("#4169E1", "#FFD700", nil, "#FFD700", "#111111", "#806c00", "#2a438f"),
        ("#C0C0C0", "#111111", nil, "#e8473b", "#111111", "#c53c32", "#464646"),
        ("#E8473B", "#E8473B", nil, "#E8473B", "#111111", "#c53c32", "#822924"),
    ]

    /// `ensureContrast(color, bg, min)` de la web: (color, fondo, mínimo, esperado).
    static let vectoresContraste: [(String, String, Double, String)] = [
        ("#FFD400", "#ffffff", 4.5, "#8c7500"),
        ("#E6007E", "#111316", 4.5, "#ea2691"),
        ("#777777", "#ffffff", 7, "#595959"),
        ("#1f2a5c", "#121418", 4.6, "#797f9d"),
        ("#00B8D9", "#F2F3F5", 3, "#0093ae"),
    ]

    /// `true` si el port coincide con la web en todos los vectores y si ningún token de la app baja de su mínimo
    /// (texto y botón ≥ 4.5:1) en claro ni en oscuro.
    static func autoprueba() -> Bool {
        for v in vectores {
            let t = tokensWeb(primario: v.0, secundario: v.1, acento: v.2)
            guard t.accion.lowercased() == v.3.lowercased(), t.sobreAccion == v.4,
                  t.tintaAcento.lowercased() == v.5, t.profundo.lowercased() == v.6 else { return false }
        }
        for v in vectoresContraste where asegurarContraste(v.0, v.1, v.2).lowercased() != v.3 { return false }
        guard abs(contraste("#E6007E", "#ffffff") - 4.501) < 0.001, abs(contraste("#000000", "#ffffff") - 21) < 0.001 else { return false }
        for v in vectores {
            for oscuro in [false, true] {
                let t = tokens(primario: v.0, secundario: v.1, acento: v.2, oscuro: oscuro)
                let superficie = oscuro ? superficieOscura : superficieClara
                guard contraste(t.acento, t.sobreAcento) >= 4.5, contraste(t.acentoTexto, superficie) >= 4.5,
                      contraste(t.profundo, "#ffffff") >= 9 else { return false }
            }
        }
        return true
    }
}

extension Color {
    /// `#rrggbb` → color sRGB (negro si no es un hex válido).
    init(hexTexto: String) {
        let (r, g, b) = MarcaCliente.rgb(hexTexto) ?? (0, 0, 0)
        self.init(.sRGB, red: r / 255, green: g / 255, blue: b / 255, opacity: 1)
    }
}
