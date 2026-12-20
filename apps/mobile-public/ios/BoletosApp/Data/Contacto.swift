import Foundation
import UIKit

/// Contacto oficial de soporte: el único lugar de la app donde vive.
///
/// BLOQUEADO por dato (pendiente (c) de Adam, `.ai/drafts/app-publica-ronda-8.md` §4.8): el número de WhatsApp y el
/// correo oficiales aún no existen. Mientras valgan `nil`, sus filas no salen en ningún lado y solo queda «Centro de
/// ayuda». No inventar un número: al tenerlo, se llena aquí y aparece en Info, en el recibo y en los estados de error.
enum Contacto {
    /// WhatsApp en formato de `wa.me`: solo dígitos con lada de país, p. ej. "5222XXXXXXXX".
    static let whatsapp: String? = nil
    /// Correo de soporte, p. ej. "ayuda@…".
    static let correo: String? = nil
    /// Horario de atención en texto corto, p. ej. "Lun a dom, 9:00 – 21:00".
    static let horario: String? = nil

    static var hayDirecto: Bool { whatsapp != nil || correo != nil }

    /// Centro de ayuda de la tienda del cliente (web `/ayuda` en su host), siempre disponible.
    static func centroAyuda(host: String) -> URL {
        URL(string: "https://\(host)/ayuda") ?? URL(string: "https://\(Catalogo.hostFeria)/ayuda")!
    }

    /// `https://wa.me/<número>?text=Hola, tengo una duda con mi compra <folio>`.
    static func urlWhatsApp(folio: String?) -> URL? {
        guard let whatsapp, !whatsapp.isEmpty else { return nil }
        var c = URLComponents(string: "https://wa.me/\(whatsapp)")
        let texto = folio.map { "Hola, tengo una duda con mi compra \($0)" } ?? "Hola, tengo una duda con mis boletos"
        c?.queryItems = [URLQueryItem(name: "text", value: texto)]
        return c?.url
    }

    /// `mailto:` con asunto «Ayuda · <folio>» y, en el cuerpo, versión de la app, sistema y folio. Nunca el token.
    /// `delCliente`: el `theme.supportEmail` del cliente (ronda 9 §1.7); manda sobre el correo de ExperienceBT.
    @MainActor
    static func urlCorreo(folio: String?, delCliente: String? = nil) -> URL? {
        guard let correo = delCliente ?? Self.correo, !correo.isEmpty else { return nil }
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
        let sistema = "\(UIDevice.current.systemName) \(UIDevice.current.systemVersion)"
        var cuerpo = "\n\n—\nApp ExperienceBT \(version) · \(sistema)"
        if let folio { cuerpo += "\nFolio: \(folio)" }
        var c = URLComponents()
        c.scheme = "mailto"
        c.path = correo
        c.queryItems = [
            URLQueryItem(name: "subject", value: folio.map { "Ayuda · \($0)" } ?? "Ayuda con mis boletos"),
            URLQueryItem(name: "body", value: cuerpo),
        ]
        return c.url
    }
}
