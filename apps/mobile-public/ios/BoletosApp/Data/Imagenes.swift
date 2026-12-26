import ImageIO
import UIKit

/// Cargador único de imágenes remotas: memoria (ya decodificadas y al tamaño en que se ven), disco (`URLCache`) y red.
/// Dos vistas que piden la misma dirección comparten la descarga; leer y reducir pasa fuera del hilo principal.
enum Imagenes {
    private final class Entrada {
        let imagen: UIImage
        let original: CGSize
        init(imagen: UIImage, original: CGSize) { self.imagen = imagen; self.original = original }
    }

    private static let memoria: NSCache<NSURL, Entrada> = {
        let c = NSCache<NSURL, Entrada>()
        c.totalCostLimit = 96 * 1024 * 1024
        return c
    }()

    /// Lo que ya está decodificado, aunque sea más chico: se pinta al instante mientras llega el tamaño bueno.
    static func enMemoria(_ url: URL) -> UIImage? { memoria.object(forKey: url as NSURL)?.imagen }

    /// La imagen lista para una caja de `caja` pixeles. `llenar`: cubre la caja; si no, cabe dentro.
    static func cargar(_ url: URL, caja: CGSize, llenar: Bool) async -> UIImage? {
        if let e = memoria.object(forKey: url as NSURL), alcanza(e, caja: caja, llenar: llenar) { return e.imagen }
        guard let datos = await datos(url) else { return enMemoria(url) }
        return await Task.detached(priority: .userInitiated) {
            // Otra vista pudo dejarla lista mientras tanto.
            if let e = memoria.object(forKey: url as NSURL), alcanza(e, caja: caja, llenar: llenar) { return e.imagen }
            guard let e = reducir(datos, caja: caja, llenar: llenar) else { return enMemoria(url) }
            let px = e.imagen.size
            memoria.setObject(e, forKey: url as NSURL, cost: Int(px.width * px.height * 4))
            return e.imagen
        }.value
    }

    /// El archivo tal cual (para quien no pinta con `UIImage`, como el cartel del recinto en 3D).
    static func datos(_ url: URL) async -> Data? { await Descargas.compartidas.datos(url) }

    /// Lado mayor, en pixeles, que hace falta para esa caja. Nunca más que el original.
    private static func lado(_ original: CGSize, caja: CGSize, llenar: Bool) -> CGFloat {
        let mayor = max(original.width, original.height)
        guard original.width > 0, original.height > 0, caja.width > 0, caja.height > 0 else { return mayor }
        let a = caja.width / original.width, b = caja.height / original.height
        return max(1, min(mayor, (mayor * (llenar ? max(a, b) : min(a, b))).rounded(.up)))
    }

    private static func alcanza(_ e: Entrada, caja: CGSize, llenar: Bool) -> Bool {
        max(e.imagen.size.width, e.imagen.size.height) * 1.15 >= lado(e.original, caja: caja, llenar: llenar)
    }

    private static func reducir(_ datos: Data, caja: CGSize, llenar: Bool) -> Entrada? {
        guard let fuente = CGImageSourceCreateWithData(datos as CFData, [kCGImageSourceShouldCache: false] as CFDictionary),
              let props = CGImageSourceCopyPropertiesAtIndex(fuente, 0, nil) as? [CFString: Any],
              let ancho = (props[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue,
              let alto = (props[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue else { return nil }
        // Una foto de cámara girada 90° se ve con los lados cambiados.
        let girada = ((props[kCGImagePropertyOrientation] as? NSNumber)?.intValue ?? 1) >= 5
        let original = girada ? CGSize(width: alto, height: ancho) : CGSize(width: ancho, height: alto)
        let opciones: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: lado(original, caja: caja, llenar: llenar),
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(fuente, 0, opciones as CFDictionary) else { return nil }
        return Entrada(imagen: UIImage(cgImage: cg), original: original)
    }
}

/// Una sola descarga por dirección aunque la pidan varias vistas a la vez.
private actor Descargas {
    static let compartidas = Descargas()

    private var enCurso: [URL: Task<Data?, Never>] = [:]
    private let sesion: URLSession = {
        let c = URLSessionConfiguration.default
        let carpeta = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("imagenes", isDirectory: true)
        c.urlCache = URLCache(memoryCapacity: 8 * 1024 * 1024, diskCapacity: 256 * 1024 * 1024, directory: carpeta)
        c.timeoutIntervalForRequest = 20
        c.httpMaximumConnectionsPerHost = 6
        return URLSession(configuration: c)
    }()

    func datos(_ url: URL) async -> Data? {
        if let t = enCurso[url] { return await t.value }
        let sesion = self.sesion
        let t = Task<Data?, Never> {
            if let d = await Self.pedir(URLRequest(url: url), sesion) { return d }
            // Sin red: la copia del disco aunque ya haya vencido.
            return await Self.pedir(URLRequest(url: url, cachePolicy: .returnCacheDataDontLoad), sesion)
        }
        enCurso[url] = t
        let d = await t.value
        enCurso[url] = nil
        return d
    }

    private static func pedir(_ pedido: URLRequest, _ sesion: URLSession) async -> Data? {
        guard let (datos, r) = try? await sesion.data(for: pedido) else { return nil }
        guard (r as? HTTPURLResponse).map({ (200..<300).contains($0.statusCode) }) ?? true, !datos.isEmpty else { return nil }
        return datos
    }
}
