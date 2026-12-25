import ImageIO
import PDFKit
import SwiftUI
import UIKit
import UniformTypeIdentifiers

enum TipoArte: String, CaseIterable, Identifiable, Sendable {
    case cartel, foto, logo

    var id: String { rawValue }
    var etiqueta: String {
        switch self {
        case .cartel: return "Cartel"
        case .foto: return "Foto"
        case .logo: return "Logotipo"
        }
    }
}

/// Una imagen adjunta, ya reducida.
struct Arte: Identifiable, Sendable {
    let id = UUID()
    let nombre: String
    /// Como se guarda: JPG de hasta 1920 px.
    let dataUrl: String
    /// PNG que respeta la transparencia, por si es el logo.
    let logoUrl: String
    let vista: UIImage
    let paleta: [String]
    var tipo: TipoArte
}

struct BoletoLeido: Sendable {
    let nombre: String
    let precio: String
}

/// Lo que la IA leyó del arte (`POST ai-studio/arte/interpretar`).
struct LecturaArte: Sendable {
    let conIa: Bool
    let aviso: String?
    let avisos: [String]
    let archivos: [TipoArte?]

    let titulo: String?
    let descripcion: String?
    let categoria: String?
    let fecha: String?
    let funciones: [String]
    let duracion: Int?
    let recinto: String?
    let direccion: String?
    let ciudad: String?
    let estado: String?
    let boletos: [BoletoLeido]

    let organizador: String?
    let correo: String?

    /// Fondo, texto y acento; nil si no hubo marca que leer.
    let colores: [String]?
    let nombreMarca: String?
    let wordmark: String?
    let frase: String?
    let logotipo: JsonObject?

    init(_ raiz: JsonObject) {
        let lectura = JsonMaps.object(raiz, "lectura")
        let evento = JsonMaps.object(lectura, "evento")
        let contacto = JsonMaps.object(lectura, "contacto")
        let marca = JsonMaps.object(raiz, "marca")
        let sugerencia = JsonMaps.object(marca, "suggestion")

        conIa = JsonMaps.str(raiz, "mode") == "ai"
        aviso = JsonMaps.optionalStr(raiz, "aviso")
        avisos = JsonMaps.stringList(lectura, "avisos")
        archivos = JsonMaps.stringList(lectura, "archivos").map { TipoArte(rawValue: $0) }

        titulo = JsonMaps.optionalStr(evento, "title")
        descripcion = JsonMaps.optionalStr(evento, "description")
        categoria = JsonMaps.optionalStr(evento, "category")
        fecha = JsonMaps.optionalStr(evento, "date")
        funciones = JsonMaps.stringList(evento, "showtimes")
        duracion = JsonMaps.int(evento, "durationMinutes").flatMap { $0 > 0 ? $0 : nil }
        recinto = JsonMaps.optionalStr(evento, "venueName")
        direccion = JsonMaps.optionalStr(evento, "address")
        ciudad = JsonMaps.optionalStr(evento, "city")
        estado = JsonMaps.optionalStr(evento, "state")
        boletos = JsonMaps.list(evento, "tickets").compactMap { t in
            guard let nombre = JsonMaps.optionalStr(t, "name") else { return nil }
            let precio = JsonMaps.num(t, "price")
            return BoletoLeido(nombre: nombre, precio: precio.map { $0 == $0.rounded() ? String(Int($0)) : String($0) } ?? "")
        }

        organizador = JsonMaps.optionalStr(contacto, "organizador")
        correo = JsonMaps.optionalStr(contacto, "correo")

        let tres = ["primaryColor", "secondaryColor", "accentColor"].compactMap { JsonMaps.optionalStr(sugerencia, $0) }
        colores = tres.count == 3 ? tres : nil
        nombreMarca = JsonMaps.optionalStr(sugerencia, "displayName")
        wordmark = JsonMaps.optionalStr(sugerencia, "wordmark")
        frase = JsonMaps.optionalStr(sugerencia, "description")
        logotipo = marca["logotipo"]?.objectValue
    }
}

/// Un archivo elegido, todavía sin abrir.
struct ArchivoArte: Sendable {
    let nombre: String
    let datos: Data
    var esPdf: Bool { datos.starts(with: Array("%PDF".utf8)) }
}

/// Arte adjunto de un alta. Al agregar archivos la IA los lee sola y avisa con
/// `alLeer`; quitar uno o cambiar su tipo no vuelve a gastar IA. La misma
/// conducta que `use-arte-ia.ts` del panel y `ArteIa.kt`.
@MainActor
final class ArteIa: ObservableObject {

    static let maximo = 4

    @Published private(set) var artes: [Arte] = []
    @Published private(set) var abriendo = false
    @Published private(set) var leyendo = false
    @Published private(set) var lectura: LecturaArte?
    @Published private(set) var error: String?

    var nombre: () -> String = { "" }
    var alLeer: (LecturaArte) -> Void = { _ in }

    private let repo = PlatformRepository()
    private var trabajo: Task<Void, Never>?

    var ocupado: Bool { abriendo || leyendo }
    var lleno: Bool { artes.count >= Self.maximo }
    var logo: Arte? { artes.first { $0.tipo == .logo } }
    var portada: Arte? { artes.first { $0.tipo == .cartel } ?? artes.first { $0.tipo == .foto } }

    /// `cargar` trae los archivos del selector; aquí se abren, se reducen y se leen.
    func agregar(_ cargar: @escaping @Sendable () async -> (archivos: [ArchivoArte], fallas: [String])) async {
        guard !abriendo else { return }
        abriendo = true
        error = nil
        let caben = Self.maximo - artes.count
        let r = await Task.detached(priority: .userInitiated) {
            let elegidos = await cargar()
            var salida = TallerDeArte.abrir(elegidos.archivos, caben: caben)
            salida.fallas = elegidos.fallas + salida.fallas
            return salida
        }.value
        abriendo = false
        artes += r.artes
        var fallas = r.fallas
        if r.sobran { fallas.append("Caben \(Self.maximo) imágenes; las demás no se adjuntaron.") }
        let falla = fallas.isEmpty ? nil : fallas.joined(separator: " ")
        error = falla
        if !r.artes.isEmpty { leer(conservar: falla) }
    }

    func leer(conservar: String? = nil) {
        let lista = artes
        guard !lista.isEmpty else { return }
        // Un archivo nuevo a media lectura cancela la anterior: solo cuenta la última.
        trabajo?.cancel()
        leyendo = true
        error = conservar
        let pista = String(nombre().trimmingCharacters(in: .whitespacesAndNewlines).prefix(120))
        trabajo = Task {
            do {
                let imagenes = try await Task.detached(priority: .userInitiated) { try TallerDeArte.reducir(lista) }.value
                try Task.checkCancellation()
                var paleta: [String] = []
                for c in lista.flatMap(\.paleta) where !paleta.contains(c) { paleta.append(c) }
                var cuerpo: JsonObject = [
                    "images": .array(imagenes.map { .string($0) }),
                    "palette": .array(paleta.prefix(12).map { .string($0) })
                ]
                if !pista.isEmpty { cuerpo["nameHint"] = .string(pista) }
                let l = try await repo.interpretarArte(cuerpo)
                try Task.checkCancellation()
                for (arte, tipo) in zip(lista, l.archivos) {
                    if let tipo { cambiarTipo(arte.id, tipo) }
                }
                lectura = l
                alLeer(l)
                leyendo = false
            } catch {
                guard !Task.isCancelled else { return }
                self.error = [conservar, error.toUserMessage(fallback: "No se pudo leer el arte.")].compactMap { $0 }.joined(separator: " ")
                leyendo = false
            }
        }
    }

    func quitar(_ id: UUID) {
        artes.removeAll { $0.id == id }
        error = nil
        if artes.isEmpty {
            trabajo?.cancel()
            leyendo = false
            lectura = nil
        }
    }

    func cambiarTipo(_ id: UUID, _ tipo: TipoArte) {
        guard let i = artes.firstIndex(where: { $0.id == id }) else { return }
        artes[i].tipo = tipo
    }

    /// El arte que ya se adjuntó al dar de alta al cliente.
    func retomar(_ lista: [Arte], _ previa: LecturaArte?) {
        artes = lista
        lectura = previa
        if let previa { alLeer(previa) } else { leer() }
    }
}

/// Abrir, reducir y medir imágenes. Corre fuera del hilo principal.
enum TallerDeArte {

    /// El cuerpo de la petición no puede pasar de 1 MB: entre todas las imágenes no pasan de aquí.
    private static let presupuestoIa = 880_000
    private static let maxGuardado = 940_000

    struct Salida: Sendable {
        var artes: [Arte] = []
        var fallas: [String] = []
        var sobran = false
    }

    static func abrir(_ archivos: [ArchivoArte], caben: Int) -> Salida {
        var salida = Salida()
        for archivo in archivos {
            let libres = caben - salida.artes.count
            guard libres > 0 else { salida.sobran = true; break }
            var nuevos: [Arte] = []
            if archivo.esPdf, let pdf = PDFDocument(data: archivo.datos), pdf.pageCount > 0 {
                if pdf.pageCount > libres { salida.sobran = true }
                for i in 0..<min(libres, pdf.pageCount) {
                    guard let pagina = pdf.page(at: i) else { continue }
                    let caja = pagina.bounds(for: .cropBox).size
                    let k = 1920 / max(caja.width, caja.height, 1)
                    let imagen = pagina.thumbnail(of: CGSize(width: caja.width * k, height: caja.height * k), for: .cropBox)
                    let nombre = pdf.pageCount > 1 ? "\(archivo.nombre), pág. \(i + 1)" : archivo.nombre
                    if let cg = imagen.cgImage, let arte = preparar(cg, nombre) { nuevos.append(arte) }
                }
            } else if let cg = decodificar(archivo.datos), let arte = preparar(cg, archivo.nombre) {
                nuevos.append(arte)
            }
            if nuevos.isEmpty { salida.fallas.append("No se pudo abrir \(archivo.nombre). Prueba con PNG, JPG o PDF.") }
            salida.artes += nuevos
        }
        return salida
    }

    static func reducir(_ lista: [Arte]) throws -> [String] {
        let tope = presupuestoIa / max(lista.count, 1)
        let lado: CGFloat = lista.count == 1 ? 1568 : lista.count == 2 ? 1280 : 1024
        return try lista.map { arte in
            guard let datos = Data(base64Encoded: String(arte.dataUrl.drop { $0 != "," }.dropFirst())),
                  let cg = decodificar(datos), let url = aJpeg(cg, lado: lado, tope: tope)
            else { throw URLError(.cannotDecodeContentData) }
            return url
        }
    }

    /// Gira sola las fotos de cámara (EXIF) y no carga más píxeles de los que se usan.
    private static func decodificar(_ datos: Data) -> CGImage? {
        guard let fuente = CGImageSourceCreateWithData(datos as CFData, nil) else { return nil }
        return CGImageSourceCreateThumbnailAtIndex(fuente, 0, [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 1920
        ] as CFDictionary)
    }

    private static func preparar(_ cg: CGImage, _ nombre: String) -> Arte? {
        guard let dataUrl = aJpeg(cg, lado: 1920, tope: maxGuardado) else { return nil }
        let mini = pixeles(cg, lado: 48)
        return Arte(
            nombre: nombre, dataUrl: dataUrl, logoUrl: aPng(cg), vista: escalar(cg, lado: 360, opaca: false),
            paleta: mini.map(paleta) ?? [], tipo: mini.map(transparente) == true ? .logo : .cartel
        )
    }

    private static func escalar(_ cg: CGImage, lado: CGFloat, opaca: Bool) -> UIImage {
        let k = min(1, lado / CGFloat(max(cg.width, cg.height)))
        let medida = CGSize(width: max(1, (CGFloat(cg.width) * k).rounded()), height: max(1, (CGFloat(cg.height) * k).rounded()))
        let formato = UIGraphicsImageRendererFormat()
        formato.scale = 1
        formato.opaque = opaca
        return UIGraphicsImageRenderer(size: medida, format: formato).image { lienzo in
            if opaca {
                // JPG no tiene transparencia: sin fondo, un logo en PNG saldría sobre negro.
                UIColor.white.setFill()
                lienzo.fill(CGRect(origin: .zero, size: medida))
            }
            UIImage(cgImage: cg).draw(in: CGRect(origin: .zero, size: medida))
        }
    }

    private static func aJpeg(_ cg: CGImage, lado: CGFloat, tope: Int) -> String? {
        for f in [1, 0.8, 0.62] as [CGFloat] {
            let imagen = escalar(cg, lado: lado * f, opaca: true)
            for q in [0.86, 0.76, 0.64, 0.52] as [CGFloat] {
                guard let datos = imagen.jpegData(compressionQuality: q) else { continue }
                if datos.count * 4 / 3 + 30 <= tope { return "data:image/jpeg;base64," + datos.base64EncodedString() }
            }
        }
        return nil
    }

    private static func aPng(_ cg: CGImage) -> String {
        var datos = Data()
        for lado in [720, 512, 360] as [CGFloat] {
            datos = escalar(cg, lado: lado, opaca: false).pngData() ?? Data()
            if datos.count * 4 / 3 + 30 <= maxGuardado { break }
        }
        return "data:image/png;base64," + datos.base64EncodedString()
    }

    private struct Pixeles {
        let ancho: Int
        let alto: Int
        let rgba: [UInt8]
    }

    private static func pixeles(_ cg: CGImage, lado: Int) -> Pixeles? {
        let k = min(1, Double(lado) / Double(max(cg.width, cg.height)))
        let w = max(1, Int(Double(cg.width) * k)), h = max(1, Int(Double(cg.height) * k))
        var datos = [UInt8](repeating: 0, count: w * h * 4)
        let listo = datos.withUnsafeMutableBytes { memoria -> Bool in
            guard let lienzo = CGContext(
                data: memoria.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            ) else { return false }
            lienzo.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
            return true
        }
        return listo ? Pixeles(ancho: w, alto: h, rgba: datos) : nil
    }

    private static func transparente(_ p: Pixeles) -> Bool {
        let esquinas = [0, p.ancho - 1, (p.alto - 1) * p.ancho, p.alto * p.ancho - 1]
        return esquinas.filter { p.rgba[$0 * 4 + 3] < 40 }.count >= 3
    }

    /// Los seis colores que más pesan y no se parecen entre sí.
    private static func paleta(_ p: Pixeles) -> [String] {
        var grupos: [Int: (n: Int, r: Int, g: Int, b: Int)] = [:]
        for i in stride(from: 0, to: p.rgba.count, by: 4) where p.rgba[i + 3] >= 128 {
            let r = Int(p.rgba[i]), g = Int(p.rgba[i + 1]), b = Int(p.rgba[i + 2])
            let clave = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
            let s = grupos[clave] ?? (0, 0, 0, 0)
            grupos[clave] = (s.n + 1, s.r + r, s.g + g, s.b + b)
        }
        var elegidos: [(r: Int, g: Int, b: Int)] = []
        for s in grupos.values.sorted(by: { $0.n > $1.n }) {
            let c = (r: s.r / s.n, g: s.g / s.n, b: s.b / s.n)
            let distinto = elegidos.allSatisfy { abs($0.r - c.r) + abs($0.g - c.g) + abs($0.b - c.b) >= 60 }
            if distinto { elegidos.append(c) }
            if elegidos.count == 6 { break }
        }
        return elegidos.map { String(format: "#%02x%02x%02x", $0.r, $0.g, $0.b) }
    }
}

/// Los campos de un alta y lo que puso la IA en ellos: solo llena lo que la
/// persona no ha tocado, y se puede deshacer sin perder lo que ella escribió
/// después.
struct FormularioIa {
    private let vacio: [String: String]
    private var valores: [String: String]
    private var puesto: [String: String] = [:]
    private var antes: [String: String]?

    /// Nombres de lo que llenó la IA, para decirlo en pantalla.
    private(set) var llenado: [String] = []

    init(_ vacio: [String: String]) {
        self.vacio = vacio
        valores = vacio
    }

    subscript(campo: String) -> String {
        get { valores[campo] ?? "" }
        set { valores[campo] = newValue }
    }

    func limpio(_ campo: String) -> String { self[campo].trimmingCharacters(in: .whitespacesAndNewlines) }

    func libre(_ campo: String) -> Bool {
        let v = self[campo]
        return limpio(campo).isEmpty || v == vacio[campo] || v == puesto[campo]
    }

    @discardableResult
    mutating func poner(_ campo: String, _ valor: String?, _ nombre: String? = nil) -> Bool {
        guard let valor, !valor.isEmpty, libre(campo) else { return false }
        if antes == nil { antes = valores }
        puesto[campo] = valor
        valores[campo] = valor
        if let nombre { decir(nombre) }
        return true
    }

    mutating func decir(_ nombre: String) {
        if !llenado.contains(nombre) { llenado.append(nombre) }
    }

    mutating func deshacer() {
        if let antes {
            for (campo, v) in puesto where valores[campo] == v { valores[campo] = antes[campo] ?? "" }
        }
        antes = nil
        puesto = [:]
        llenado = []
    }
}

/// El arte del alta de un cliente pasa a la de su evento, para no adjuntarlo
/// dos veces. Vive mientras la app está abierta.
@MainActor
enum ArtePendiente {
    private(set) static var orgId: String?
    private(set) static var artes: [Arte] = []
    private(set) static var lectura: LecturaArte?

    static func dejar(_ org: String, _ lista: [Arte], _ l: LecturaArte?) {
        orgId = lista.isEmpty ? nil : org
        artes = lista
        lectura = l
    }

    static func olvidar() { dejar("", [], nil) }
}
