import ImageIO
import UIKit

/// Fotos ya decodificadas al tamaño en que se ven.
///
/// Volver a una lista no vuelve a bajar ni a decodificar: lo listo vive en
/// memoria y los bytes en disco. Dos filas que piden la misma dirección a la vez
/// comparten una sola descarga.
final class EbtImagenes: @unchecked Sendable {

    static let shared = EbtImagenes()

    private let listas = NSCache<NSString, UIImage>()
    /// La última versión lista de cada foto, del tamaño que sea: la chica de la lista se ve mientras llega la grande.
    private let ultimas = NSCache<NSString, UIImage>()
    private let sesion: URLSession
    private let candado = NSLock()
    private var bajando: [URL: Task<Data?, Never>] = [:]

    private init() {
        listas.totalCostLimit = 80 * 1024 * 1024
        ultimas.countLimit = 60
        let ajustes = URLSessionConfiguration.default
        let carpeta = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?
            .appendingPathComponent("ebt-imagenes", isDirectory: true)
        ajustes.urlCache = URLCache(memoryCapacity: 8 * 1024 * 1024, diskCapacity: 150 * 1024 * 1024, directory: carpeta)
        ajustes.timeoutIntervalForRequest = 25
        sesion = URLSession(configuration: ajustes)
    }

    /// De 120 en 120 pixeles: un punto de diferencia en la pantalla no es otra foto.
    static func redondear(_ tamano: CGSize, escala: CGFloat) -> CGSize {
        func paso(_ lado: CGFloat) -> CGFloat { (lado * escala / 120).rounded(.up) * 120 }
        return CGSize(width: paso(tamano.width), height: paso(tamano.height))
    }

    static func clave(_ ruta: URL, _ pixeles: CGSize) -> String {
        "\(ruta.absoluteString)|\(Int(pixeles.width))x\(Int(pixeles.height))"
    }

    /// Cuánto mover la foto para que lo importante no quede fuera de la caja. La dirección trae el punto (`#foco=49,68`);
    /// la portada que arma la plataforma lleva el arte a la izquierda y el texto a la derecha.
    static func recorte(_ ruta: URL, imagen: CGSize, caja: CGSize) -> CGSize {
        guard imagen.width > 0, imagen.height > 0, caja.width > 0, caja.height > 0 else { return .zero }
        var punto = CGPoint(x: 0.5, y: 0.5)
        let foco = ruta.fragment?.split(separator: "&").first { $0.hasPrefix("foco=") }?.dropFirst(5).split(separator: ",").compactMap { Double($0) }
        if let foco, foco.count == 2 {
            punto = CGPoint(x: min(max(foco[0] / 100, 0), 1), y: min(max(foco[1] / 100, 0), 1))
        } else if ruta.lastPathComponent.hasPrefix("cover-"), ruta.pathExtension == "png", caja.width / caja.height < 1.3, imagen.width / imagen.height > 1.7 {
            punto.x = 0
        }
        let escala = max(caja.width / imagen.width, caja.height / imagen.height)
        return CGSize(width: (0.5 - punto.x) * (imagen.width * escala - caja.width), height: (0.5 - punto.y) * (imagen.height * escala - caja.height))
    }

    func enMemoria(_ clave: String) -> UIImage? { listas.object(forKey: clave as NSString) }

    func deOtroTamano(_ ruta: URL) -> UIImage? { ultimas.object(forKey: ruta.absoluteString as NSString) }

    func imagen(_ ruta: URL, pixeles: CGSize) async -> UIImage? {
        let clave = Self.clave(ruta, pixeles)
        if let lista = enMemoria(clave) { return lista }
        guard let datos = await descarga(ruta).value else { return nil }
        let imagen = await Task.detached(priority: .userInitiated) { Self.reducir(datos, pixeles) }.value
        guard let imagen else { return nil }
        let costo = (imagen.cgImage?.bytesPerRow ?? 0) * (imagen.cgImage?.height ?? 0)
        listas.setObject(imagen, forKey: clave as NSString, cost: costo)
        ultimas.setObject(imagen, forKey: ruta.absoluteString as NSString)
        return imagen
    }

    private func descarga(_ ruta: URL) -> Task<Data?, Never> {
        candado.lock()
        defer { candado.unlock() }
        if let enCurso = bajando[ruta] { return enCurso }
        let tarea = Task<Data?, Never> {
            let datos = await self.bajar(ruta)
            self.terminar(ruta)
            return datos
        }
        bajando[ruta] = tarea
        return tarea
    }

    private func terminar(_ ruta: URL) {
        candado.lock()
        bajando[ruta] = nil
        candado.unlock()
    }

    private func bajar(_ ruta: URL) async -> Data? {
        if let (datos, respuesta) = try? await sesion.data(from: ruta) {
            let codigo = (respuesta as? HTTPURLResponse)?.statusCode ?? 200
            return (200..<300).contains(codigo) ? datos : nil
        }
        // Sin red vale la última copia, aunque ya haya vencido.
        let guardada = URLRequest(url: ruta, cachePolicy: .returnCacheDataDontLoad)
        return try? await sesion.data(for: guardada).0
    }

    /// Decodifica directo al tamaño que cubre la caja: una portada de 3840 px no pasa completa por la memoria.
    private static func reducir(_ datos: Data, _ caja: CGSize) -> UIImage? {
        guard let fuente = CGImageSourceCreateWithData(datos as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) else { return nil }
        let datosDeFoto = CGImageSourceCopyPropertiesAtIndex(fuente, 0, nil) as? [CFString: Any]
        let ancho = (datosDeFoto?[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue ?? 0
        let alto = (datosDeFoto?[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue ?? 0
        var lado = Double(max(caja.width, caja.height))
        if ancho > 0, alto > 0 {
            // Tiene que cubrir la caja, también si la foto viene girada (ancho por alto).
            let derecha = max(Double(caja.width) / ancho, Double(caja.height) / alto)
            let girada = max(Double(caja.width) / alto, Double(caja.height) / ancho)
            lado = max(ancho, alto) * min(1, max(derecha, girada))
        }
        let opciones: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: max(1, Int(lado.rounded(.up)))
        ]
        return CGImageSourceCreateThumbnailAtIndex(fuente, 0, opciones as CFDictionary).map { UIImage(cgImage: $0) }
    }
}
