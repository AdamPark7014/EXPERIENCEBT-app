import SwiftUI
import UIKit

/// Atajos del ícono (dejarlo presionado): el QR del próximo evento por su nombre, Mis boletos y buscar o comprar. En la
/// puerta nadie quiere buscar su boleto dentro de la app.
@MainActor
final class Atajos {
    static let compartido = Atajos()

    enum Abrir: String { case orden, cartera, buscar, comprar }

    /// La app lo conecta al aparecer; si el toque llega antes (arranque en frío), queda pendiente.
    var alAbrir: ((Abrir, String?) -> Void)? {
        didSet { if let p = pendiente, let alAbrir { pendiente = nil; alAbrir(p.0, p.1) } }
    }
    private var pendiente: (Abrir, String?)?

    func recibir(_ atajo: UIApplicationShortcutItem) {
        guard let abrir = Abrir(rawValue: atajo.type) else { return }
        let orden = atajo.userInfo?["orden"] as? String
        if let alAbrir { alAbrir(abrir, orden) } else { pendiente = (abrir, orden) }
    }

    static func atajo(_ abrir: Abrir, _ titulo: String, _ detalle: String? = nil, icono: String, orden: String? = nil) -> UIApplicationShortcutItem {
        UIApplicationShortcutItem(type: abrir.rawValue, localizedTitle: titulo, localizedSubtitle: detalle,
                                  icon: UIApplicationShortcutIcon(systemImageName: icono),
                                  userInfo: orden.map { ["orden": $0 as NSString] })
    }
}

/// Con la app abierta, el atajo llega a la escena.
final class EscenaAtajos: UIResponder, UIWindowSceneDelegate {
    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem,
                     completionHandler: @escaping (Bool) -> Void) {
        Atajos.compartido.recibir(shortcutItem)
        completionHandler(true)
    }
}

extension Modelo {
    /// Lo que cambia los avisos y el atajo de un evento: el pago, si se canceló, su fecha y si su QR ya abre.
    var firmaAvisos: [String] {
        ordenes.map { o in
            "\(o.publicId)|\(o.estado)|\(o.eventoEstado ?? "")|\(o.iniciaEvento?.timeIntervalSince1970 ?? 0)|\(o.pases?.pases.count ?? 0)"
        }
    }

    @MainActor func ponerAtajos() {
        var lista: [UIApplicationShortcutItem] = []
        let siguiente = pagadas.filter { !($0.pases?.pases.isEmpty ?? true) }
            .min { ($0.iniciaEvento ?? .distantFuture) < ($1.iniciaEvento ?? .distantFuture) }
        if let o = siguiente {
            let cuando = o.iniciaEvento.map { inicia -> String in
                if let f = o.terminaEvento, f > inicia, Falta.variosDias(inicia, f, en: o.zonaEvento) {
                    return Formato.rangoFechas(inicia, f, en: o.zonaEvento)
                }
                return "\(Formato.diaCorto(inicia, en: o.zonaEvento)) · \(Formato.horaSede(inicia, en: o.zonaEvento))"
            }
            lista.append(Atajos.atajo(.orden, o.titulo, cuando, icono: "qrcode", orden: o.publicId))
        }
        lista.append(Atajos.atajo(.cartera, "Mis boletos", icono: "ticket"))
        lista.append(plataforma ? Atajos.atajo(.buscar, "Buscar eventos", icono: "magnifyingglass")
                                : Atajos.atajo(.comprar, "Comprar boletos", icono: "cart"))
        UIApplication.shared.shortcutItems = lista
    }

    /// Un boleto que ya se quitó deja a la vista los demás.
    @MainActor func abrirAtajo(_ abrir: Atajos.Abrir, orden: String?) {
        verComoPublico = true
        cuentaAbierta = false
        switch abrir {
        case .orden:
            pestana = .cartera
            boletoAbierto = orden.flatMap { id in ordenes.first { $0.publicId == id }?.publicId }
        case .cartera:
            boletoAbierto = nil
            pestana = .cartera
        case .buscar:
            boletoAbierto = nil
            filtroBuscar = nil
            pestana = .buscar
        case .comprar:
            boletoAbierto = nil
            pestana = modoInicio == .cartelera ? .inicio : .comprar
        }
    }
}
