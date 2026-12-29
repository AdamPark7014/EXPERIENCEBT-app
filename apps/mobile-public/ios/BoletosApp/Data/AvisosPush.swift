import SwiftUI
import UIKit
import UserNotifications

/// Avisos push (ola 3): «{evento} ya está a la venta» de lo guardado y «Hoy es {evento}» de lo comprado. Los manda la
/// API por APNs; el teléfono registra su token y su lista completa en `POST /devices`. Sin permiso de avisos el token
/// existe igual, pero iOS no muestra nada.
enum AvisosPush {
    static let tokenCambio = Notification.Name("mx.experiencebt.boletos.tokenPush")
    private static let llaveToken = "apnsToken"
    private static let llaveFirma = "apnsFirma"
    private static let llaveFecha = "apnsFecha"

    static var token: String? { UserDefaults.standard.string(forKey: llaveToken) }

    static func guardar(token datos: Data) {
        let hex = datos.map { String(format: "%02x", $0) }.joined()
        guard hex.count >= 20, hex != token else { return }
        UserDefaults.standard.set(hex, forKey: llaveToken)
        UserDefaults.standard.removeObject(forKey: llaveFirma)
        NotificationCenter.default.post(name: tokenCambio, object: nil)
    }

    /// Si la lista no cambió (y no pasaron 7 días) no se vuelve a mandar.
    static func yaRegistrado(_ firma: String, ahora: Date = .now) -> Bool {
        let d = UserDefaults.standard
        guard d.string(forKey: llaveFirma) == firma else { return false }
        return ahora.timeIntervalSince1970 - d.double(forKey: llaveFecha) < 7 * 24 * 3600
    }

    static func marcarRegistrado(_ firma: String, ahora: Date = .now) {
        UserDefaults.standard.set(firma, forKey: llaveFirma)
        UserDefaults.standard.set(ahora.timeIntervalSince1970, forKey: llaveFecha)
    }
}

/// Recibe el token de APNs. Pedir el registro no muestra nada al usuario (el permiso de avisos va aparte).
final class DelegadoApp: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        #if !targetEnvironment(simulator)
        application.registerForRemoteNotifications()
        #endif
        return true
    }

    /// La escena de SwiftUI, con quien recibe los atajos del ícono. Con la app cerrada, el atajo llega aquí.
    func application(_ application: UIApplication, configurationForConnecting sesion: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        if let atajo = options.shortcutItem { Atajos.compartido.recibir(atajo) }
        let c = UISceneConfiguration(name: nil, sessionRole: sesion.role)
        c.delegateClass = EscenaAtajos.self
        return c
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        AvisosPush.guardar(token: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        // Sin push (perfil sin la capacidad o sin red): quedan los avisos locales.
    }
}

extension Modelo {
    /// Registra guardados y compras del cliente de esta build para los avisos push.
    func registrarPush() async {
        guard !demoCliente, let token = AvisosPush.token else { return }
        if plataforma {
            await registrarPushApp(token)
            return
        }
        let host = cliente.host.lowercased()
        let slugs = favoritos.compactMap { clave -> String? in
            let partes = clave.split(separator: "|", maxSplits: 1).map(String.init)
            guard partes.count == 2, partes[0] == host,
                  partes[1].range(of: #"^[a-z0-9-]{1,120}$"#, options: .regularExpression) != nil else { return nil }
            return partes[1]
        }.sorted()
        // Con «Avisos» apagado en Tu cuenta, el teléfono deja de registrar sus compras: no llega «Hoy es {evento}».
        let compras = (AvisosEvento.encendido ? ordenes : [])
            .filter { $0.host.lowercased() == host && (16...600).contains($0.token.count) }
            .sorted { $0.guardadaEn > $1.guardadaEn }
            .prefix(20)
        let firma = ([token] + slugs + compras.map(\.publicId)).joined(separator: ",")
        guard !AvisosPush.yaRegistrado(firma) else { return }
        do {
            try await apiDe(host).registrarDispositivo(token: token, slugs: Array(slugs.prefix(50)),
                                                      ordenes: compras.map { ($0.publicId, $0.token) })
            AvisosPush.marcarRegistrado(firma)
        } catch {
            // Sin red o API sin `/devices`: se intenta en la siguiente apertura.
        }
    }

    /// La app ExperienceBT registra lo guardado y lo comprado de todos los clientes.
    private func registrarPushApp(_ token: String) async {
        func valido(_ s: String, _ tope: Int) -> Bool {
            s.count <= tope && s.range(of: #"^[a-z0-9-]+$"#, options: .regularExpression) != nil
        }
        let guardados = favoritos.sorted().compactMap { clave -> (String, String)? in
            let partes = clave.split(separator: "|", maxSplits: 1).map(String.init)
            guard partes.count == 2, Build.permitido(partes[0]), let cliente = partes[0].split(separator: ".").first.map(String.init),
                  valido(cliente, 63), valido(partes[1], 120) else { return nil }
            return (cliente, partes[1])
        }.prefix(50)
        let compras = (AvisosEvento.encendido ? ordenes : [])
            .filter { (16...600).contains($0.token.count) }
            .sorted { $0.guardadaEn > $1.guardadaEn }
            .prefix(20)
        let firma = (["app", token] + guardados.map { "\($0.0)/\($0.1)" } + compras.map(\.publicId)).joined(separator: ",")
        guard !AvisosPush.yaRegistrado(firma) else { return }
        do {
            try await apiDe(hostCasa).registrarDispositivoApp(token: token, eventos: Array(guardados),
                                                             ordenes: compras.map { ($0.publicId, $0.token) })
            AvisosPush.marcarRegistrado(firma)
        } catch {
            // Sin red o API sin `/devices/app`: se intenta en la siguiente apertura.
        }
    }
}
