import Foundation

/// Ancho del rollo. Manda las columnas de la fuente A (12x24): 32 en 58 mm y
/// 48 en 80 mm. Todo el recibo se compone contra ese número, por eso vive aquí
/// y no en la pantalla. Espejo de `PaperWidth` de Android.
enum PaperWidth: Int, CaseIterable, Identifiable, Sendable {
    case mm58 = 58
    case mm80 = 80

    var id: Int { rawValue }
    var millimeters: Int { rawValue }

    var columns: Int {
        switch self {
        case .mm58: return 32
        case .mm80: return 48
        }
    }

    var label: String {
        switch self {
        case .mm58: return "58 mm"
        case .mm80: return "80 mm"
        }
    }

    static func of(_ millimeters: Int?) -> PaperWidth {
        millimeters == 80 ? .mm80 : .mm58
    }
}

enum EscPosAlign: Int, Sendable {
    case left = 0, center = 1, right = 2
}

/// Generador de comandos ESC/POS. Espejo de `EscPosBuilder.kt`.
///
/// Solo el subconjunto que imprime un boleto: inicialización, alineación,
/// negrita, doble alto, corte, QR y CODE128. Nada de gráficos: en una impresora
/// de 58 mm alimentada por batería, cada mapa de bits es medio segundo de fila.
///
/// Texto: se selecciona la página de códigos 16 (WPC1252) y se codifica en
/// windows-1252, que cubre acentos y la eñe. Un carácter que la página no tenga
/// se pliega a ASCII antes de salir: preferimos «MUNOZ» a un símbolo roto.
final class EscPosBuilder {

    let paper: PaperWidth
    let columns: Int
    private var out = Data()

    init(_ paper: PaperWidth, columns: Int? = nil) {
        self.paper = paper
        self.columns = columns ?? paper.columns
    }

    @discardableResult
    func raw(_ bytes: [Int]) -> EscPosBuilder {
        for byte in bytes { out.append(UInt8(byte & 0xFF)) }
        return self
    }

    /// ESC @ (reinicio) + ESC t 16 (página de códigos WPC1252).
    @discardableResult
    func start() -> EscPosBuilder {
        raw([0x1B, 0x40]).raw([0x1B, 0x74, 16])
    }

    /// ESC a n
    @discardableResult
    func align(_ align: EscPosAlign) -> EscPosBuilder {
        raw([0x1B, 0x61, align.rawValue])
    }

    /// ESC E n
    @discardableResult
    func bold(_ on: Bool) -> EscPosBuilder {
        raw([0x1B, 0x45, on ? 1 : 0])
    }

    /// GS ! n — 0x00 normal, 0x01 doble alto, 0x10 doble ancho, 0x11 ambos.
    @discardableResult
    func size(doubleWidth: Bool = false, doubleHeight: Bool = false) -> EscPosBuilder {
        var n = 0
        if doubleWidth { n |= 0x10 }
        if doubleHeight { n |= 0x01 }
        return raw([0x1D, 0x21, n])
    }

    @discardableResult
    func text(_ value: String) -> EscPosBuilder {
        out.append(Self.encode(value))
        return self
    }

    @discardableResult
    func line(_ value: String = "") -> EscPosBuilder {
        out.append(Self.encode(value))
        out.append(0x0A)
        return self
    }

    /// Parte la cadena en renglones del ancho del rollo, respetando palabras.
    @discardableResult
    func wrapped(_ value: String) -> EscPosBuilder {
        for row in Self.wrap(value, columns: columns) { line(row) }
        return self
    }

    /// Etiqueta a la izquierda, importe a la derecha, relleno al centro.
    @discardableResult
    func row(_ left: String, _ right: String) -> EscPosBuilder {
        let r = String(right.prefix(columns))
        let space = columns - r.count
        let l = (left.count > space - 1 && space > 1) ? String(left.prefix(space - 1)) : left
        let pad = max(columns - l.count - r.count, 1)
        return line(l + String(repeating: " ", count: pad) + r)
    }

    @discardableResult
    func rule(_ character: Character = "-") -> EscPosBuilder {
        line(String(repeating: String(character), count: columns))
    }

    /// ESC d n
    @discardableResult
    func feed(_ lines: Int) -> EscPosBuilder {
        raw([0x1B, 0x64, min(max(lines, 0), 255)])
    }

    /// GS V 66 n — corte parcial tras alimentar n puntos.
    @discardableResult
    func cut() -> EscPosBuilder {
        raw([0x1D, 0x56, 66, 0x00])
    }

    /// QR modelo 2 por GS ( k. Cuatro comandos: modelo, tamaño de módulo,
    /// corrección de errores y almacenar/imprimir.
    @discardableResult
    func qr(_ data: String, moduleSize: Int = 6) -> EscPosBuilder {
        let payload = Self.encode(data)
        guard !payload.isEmpty else { return self }
        raw([0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00])
        raw([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, min(max(moduleSize, 1), 16)])
        // 0x31 = corrección M (15%): sobrevive a un rollo manchado sin crecer de más.
        raw([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x31])
        let length = payload.count + 3
        raw([0x1D, 0x28, 0x6B, length & 0xFF, (length >> 8) & 0xFF, 0x31, 0x50, 0x30])
        out.append(payload)
        raw([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30])
        return self
    }

    /// CODE128 (GS k m=73). Respaldo cuando la impresora no trae QR. Devuelve
    /// `false` si el dato tiene caracteres fuera de ASCII imprimible: mejor no
    /// imprimir código que imprimir uno que no lee el lector.
    @discardableResult
    func code128(_ data: String, height: Int = 70) -> Bool {
        guard !data.isEmpty else { return false }
        guard data.unicodeScalars.allSatisfy({ $0.value >= 32 && $0.value <= 126 }) else { return false }
        guard let payload = "{B\(data)".data(using: .ascii), payload.count <= 255 else { return false }
        raw([0x1D, 0x68, min(max(height, 1), 255)])
        raw([0x1D, 0x77, 2])
        raw([0x1D, 0x48, 2]) // HRI debajo del código
        raw([0x1D, 0x6B, 73, payload.count])
        out.append(payload)
        line()
        return true
    }

    func build() -> Data { out }

    // MARK: Codificación

    private static func encode(_ value: String) -> Data {
        var data = Data()
        for character in value {
            if character == "\n" || character == "\r" {
                data.append(0x20)
                continue
            }
            if let encoded = String(character).data(using: .windowsCP1252, allowLossyConversion: false) {
                data.append(encoded)
            } else {
                data.append(fold(character))
            }
        }
        return data
    }

    private static func fold(_ character: Character) -> Data {
        let plain = String(character)
            .folding(options: [.diacriticInsensitive], locale: Locale(identifier: "es_MX"))
            .unicodeScalars
            .filter { $0.value >= 32 && $0.value <= 126 }
        let text = String(String.UnicodeScalarView(plain))
        return (text.isEmpty ? " " : text).data(using: .ascii) ?? Data([0x20])
    }

    private static func wrap(_ value: String, columns: Int) -> [String] {
        guard !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return [""] }
        var rows: [String] = []
        var current = ""
        for word in value.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: " ") {
            var remaining = String(word)
            while remaining.count > columns {
                if !current.isEmpty {
                    rows.append(current)
                    current = ""
                }
                rows.append(String(remaining.prefix(columns)))
                remaining = String(remaining.dropFirst(columns))
            }
            if current.isEmpty {
                current = remaining
            } else if current.count + 1 + remaining.count <= columns {
                current += " " + remaining
            } else {
                rows.append(current)
                current = remaining
            }
        }
        if !current.isEmpty { rows.append(current) }
        return rows.isEmpty ? [""] : rows
    }
}

/// Importes del papel: sin espacio duro ni símbolo de moneda ISO, que en fuente
/// monoespaciada descuadran la columna derecha.
func printMoney(_ amount: Double?) -> String {
    guard let amount else { return "-" }
    let formatter = NumberFormatter()
    formatter.locale = Locale(identifier: "es_MX")
    formatter.numberStyle = .decimal
    formatter.groupingSeparator = ","
    formatter.decimalSeparator = "."
    formatter.minimumFractionDigits = 2
    formatter.maximumFractionDigits = 2
    let body = formatter.string(from: NSNumber(value: amount)) ?? String(format: "%.2f", amount)
    return "$" + body
}
