import CoreImage
import CoreImage.CIFilterBuiltins
import CryptoKit
import Foundation
import UIKit

/// QR dinámico (qr-v2), la misma receta que `apps/web/lib/dynamic-qr.ts` y `packages/crypto`:
///
///     w   = floor(ahora_servidor_ms / (rotationSeconds · 1000))
///     sig = hex(HMAC-SHA256(llave = UTF-8 de key, mensaje = "ticketId:eventId:w"))[0..<32]
///     QR  = {"t":"<ticketId>","e":"<eventId>","s":"<sig>","v":2}   (JSON compacto, en ese orden)
///
/// Se firma en el teléfono, sin red: el torniquete valida la ventana vigente y una captura deja de servir en segundos.
enum QrDinamico {
    static func ventana(ahoraMs: Double, rotacion: Int) -> Int64 {
        // 0 o negativo = 15 s, como la web (`rotationSeconds || 15`).
        let paso = Double((rotacion > 0 ? rotacion : 15) * 1000)
        return Int64((ahoraMs / paso).rounded(.down))
    }

    static func firma(key: String, ticketId: String, eventId: String, ventana: Int64) -> String {
        let llave = SymmetricKey(data: Data(key.utf8))
        let mensaje = Data("\(ticketId):\(eventId):\(ventana)".utf8)
        let mac = HMAC<SHA256>.authenticationCode(for: mensaje, using: llave)
        let hex = Data(mac).map { String(format: "%02x", $0) }.joined()
        return String(hex.prefix(32))
    }

    /// Texto del QR. Igual que `JSON.stringify({ t, e, s, v: 2 })`.
    static func contenido(ticketId: String, eventId: String, key: String, ventana: Int64) -> String {
        let s = firma(key: key, ticketId: ticketId, eventId: eventId, ventana: ventana)
        return "{\"t\":\(json(ticketId)),\"e\":\(json(eventId)),\"s\":\"\(s)\",\"v\":2}"
    }

    static func contenido(_ pase: Pase, ventana: Int64) -> String {
        contenido(ticketId: pase.ticketId, eventId: pase.eventId, key: pase.key, ventana: ventana)
    }

    /// Cadena JSON con el mismo escape que `JSON.stringify` para lo que puede traer un id.
    private static func json(_ texto: String) -> String {
        var salida = "\""
        for u in texto.unicodeScalars {
            switch u {
            case "\"": salida += "\\\""
            case "\\": salida += "\\\\"
            case "\n": salida += "\\n"
            case "\r": salida += "\\r"
            case "\t": salida += "\\t"
            case "\u{08}": salida += "\\b"
            case "\u{0C}": salida += "\\f"
            default:
                if u.value < 0x20 {
                    salida += String(format: "\\u%04x", u.value)
                } else {
                    salida.unicodeScalars.append(u)
                }
            }
        }
        return salida + "\""
    }

    /// Vector fijo calculado con la misma receta (Node `createHmac`): llave de prueba, t1, e1 y la ventana del
    /// instante 1 800 000 000 000 ms con rotación de 15 s.
    static let vectorPrueba = (key: "demo-llave-de-prueba-no-real", ticketId: "t1", eventId: "e1",
                               ventana: Int64(120_000_000), firma: "2029362677b10773288cdec0ff1f3576")

    /// `true` si la receta de este teléfono coincide con la del servidor (se comprueba al arrancar en DEBUG).
    static func autoprueba() -> Bool {
        let v = vectorPrueba
        return ventana(ahoraMs: 1_800_000_000_000, rotacion: 15) == v.ventana
            && firma(key: v.key, ticketId: v.ticketId, eventId: v.eventId, ventana: v.ventana) == v.firma
    }

    // MARK: Imagen

    private static let contexto = CIContext()

    /// QR nítido (sin suavizar) con corrección M, como la web.
    static func imagen(_ texto: String) -> UIImage? {
        let filtro = CIFilter.qrCodeGenerator()
        filtro.message = Data(texto.utf8)
        filtro.correctionLevel = "M"
        guard let salida = filtro.outputImage?.transformed(by: CGAffineTransform(scaleX: 12, y: 12)),
              let cg = contexto.createCGImage(salida, from: salida.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

/// Memoria de QR ya dibujados por (boleto, ventana): el reloj late cada segundo, el QR solo cambia con la ventana.
final class CacheQr {
    private var imagenes: [String: UIImage] = [:]

    func imagen(_ pase: Pase, ventana: Int64) -> UIImage? {
        let clave = "\(pase.ticketId):\(ventana)"
        if let hecha = imagenes[clave] { return hecha }
        guard let nueva = QrDinamico.imagen(QrDinamico.contenido(pase, ventana: ventana)) else { return nil }
        // Solo hacen falta la ventana vigente y, a lo más, la anterior.
        if imagenes.count > 8 { imagenes.removeAll() }
        imagenes[clave] = nueva
        return nueva
    }
}
