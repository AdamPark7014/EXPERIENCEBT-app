import SwiftUI
import WebKit

/// Mando de la escena para los botones de la app.
@MainActor @Observable final class ControlRecinto {
    enum Estado { case cargando, listo, falla }
    var estado: Estado = .cargando
    @ObservationIgnored weak var vista: WKWebView?

    /// Sienta la cámara en la zona de una oferta o en una butaca; nil regresa a la sala.
    func ver(_ ofertaId: String?, asiento: String? = nil) { js("ver(\(Self.texto(ofertaId)),\(Self.texto(asiento)))") }
    func girar(_ sentido: Int) { js("girar(\(sentido))") }
    func acercar(_ factor: Double) { js("acercar(\(factor))") }

    func js(_ llamada: String) {
        vista?.evaluateJavaScript("window.recinto&&window.recinto.\(llamada);0", completionHandler: nil)
    }

    private static func texto(_ s: String?) -> String {
        guard let s, let d = try? JSONSerialization.data(withJSONObject: [s]), let t = String(data: d, encoding: .utf8) else { return "null" }
        return String(t.dropFirst().dropLast())
    }
}

/// Arte del evento listo para la escena: JPEG de 1280 px a lo más, como `data:`.
enum ArteRecinto {
    static func datos(_ ref: String?) async -> String? {
        guard let ref = ref.map({ EncuadreImagen.leer($0).src }) else { return nil }
        var imagen: UIImage?
        if ref.hasPrefix("asset:") {
            imagen = UIImage(named: String(ref.dropFirst(6)))
        } else if let url = URL(string: ref), url.scheme == "https" {
            var r = URLRequest(url: url)
            r.timeoutInterval = 6
            if let (d, _) = try? await URLSession.shared.data(for: r) { imagen = UIImage(data: d) }
        }
        guard let imagen, imagen.size.width > 0 else { return nil }
        let k = min(1, 1280 / max(imagen.size.width, imagen.size.height))
        let medida = CGSize(width: imagen.size.width * k, height: imagen.size.height * k)
        let formato = UIGraphicsImageRendererFormat()
        formato.scale = 1
        let jpg = UIGraphicsImageRenderer(size: medida, format: formato)
            .jpegData(withCompressionQuality: 0.84) { _ in imagen.draw(in: CGRect(origin: .zero, size: medida)) }
        return "data:image/jpeg;base64," + jpg.base64EncodedString()
    }
}

/// Diagnóstico del 3D: solo en DEBUG, con el prefijo `recinto3d` para filtrar el log del simulador y de CI.
private func traza(_ mensaje: @autoclosure () -> String) {
    #if DEBUG
    NSLog("recinto3d %@", mensaje())
    #endif
}

/// Lo más que se espera al «listo» de la escena antes de quedarse con el plano. En DEBUG, más: no tapar el diagnóstico.
private let esperaMaxima: Int = {
    #if DEBUG
    return 60
    #else
    return 25
    #endif
}()

/// El recinto en 3D: la misma escena de la tienda, empaquetada en la app (`recinto.html`, sin red). Solo dibuja y
/// avisa qué zona se tocó; precios, lugares y pago son nativos. Si el equipo no puede con el 3D, `falla` y queda el
/// plano. Decorativo para VoiceOver: la lista de zonas es la vía principal.
struct Recinto3D: UIViewRepresentable {
    let mapa: Data
    let ofertas: [Oferta]
    let acento: String
    let nombre: String?
    /// Arte del evento como `data:`; la escena no tiene red.
    var cartel: String?
    let control: ControlRecinto
    let alZona: (String) -> Void

    func makeCoordinator() -> Puente { Puente(control) }

    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.websiteDataStore = .nonPersistent()
        c.userContentController.add(context.coordinator, name: "recinto")
        let v = WKWebView(frame: .zero, configuration: c)
        v.isOpaque = false
        v.backgroundColor = UIColor(red: 11 / 255, green: 11 / 255, blue: 12 / 255, alpha: 1)
        v.scrollView.isScrollEnabled = false
        v.scrollView.contentInsetAdjustmentBehavior = .never
        v.navigationDelegate = context.coordinator
        v.isAccessibilityElement = false
        v.accessibilityElementsHidden = true
        control.vista = v
        control.estado = .cargando
        if let url = Bundle.main.url(forResource: "recinto", withExtension: "html") {
            traza("carga recinto.html")
            context.coordinator.iniciarEspera()
            v.loadFileURL(url, allowingReadAccessTo: url)
        } else {
            traza("recinto.html no está en el paquete")
            control.estado = .falla
        }
        return v
    }

    func updateUIView(_ v: WKWebView, context: Context) {
        let p = context.coordinator
        p.alZona = alZona
        // La escena solo se rehace si cambia lo que se dibuja: qué zonas hay y cuáles se agotaron.
        let llave = acento + "|\(cartel?.count ?? 0)|" + ofertas.map { "\($0.id):\($0.disponible)" }.joined(separator: ",")
        p.preparar(llave: llave) { entrada }
    }

    static func dismantleUIView(_ v: WKWebView, coordinator: Puente) {
        // Sin esto el puente y la escena se quedan vivos al salir de Comprar.
        coordinator.detener()
        v.configuration.userContentController.removeAllScriptMessageHandlers()
        v.stopLoading()
    }

    /// `{mapa, ofertas, acento, nombre}`; el mapa va tal cual llegó de la API.
    private var entrada: String {
        let lista: [[String: Any]] = ofertas.map { o in
            var d: [String: Any] = ["id": o.id, "zone": o.zone ?? "", "name": o.name, "basePrice": o.precio, "isAvailable": o.disponible]
            if let q = o.remainingQuantity { d["remainingQuantity"] = q }
            return d
        }
        var resto: [String: Any] = ["ofertas": lista, "acento": acento]
        if let nombre { resto["nombre"] = nombre }
        if let cartel { resto["cartel"] = cartel }
        let json = (try? JSONSerialization.data(withJSONObject: resto)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        return "cargar(Object.assign(\(json),{mapa:\(String(decoding: mapa, as: UTF8.self))}))"
    }

    @MainActor final class Puente: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        private let control: ControlRecinto
        var alZona: (String) -> Void = { _ in }
        private var abierto = false
        private var llave = ""
        private var pendiente: (() -> String)?
        /// Límite de espera al «listo»; se cancela con «listo», con un error y al desmontar la vista.
        private var espera: Task<Void, Never>?

        init(_ control: ControlRecinto) { self.control = control }

        /// Arranca el límite de espera al abrir la escena.
        func iniciarEspera() {
            espera?.cancel()
            espera = Task { @MainActor [weak self] in
                // Solo cuentan los segundos con la escena a la vista y la app activa: WebKit pausa el dibujo de una vista
                // tapada (Pagar) o en segundo plano, y eso no es una falla del 3D.
                var vistos = 0
                while vistos < esperaMaxima {
                    try? await Task.sleep(for: .seconds(1))
                    guard !Task.isCancelled, let self, self.control.estado == .cargando else { return }
                    if self.control.vista?.window != nil && UIApplication.shared.applicationState == .active { vistos += 1 }
                }
                guard let self, self.control.estado == .cargando else { return }
                traza("sin listo tras el límite de espera -> falla")
                self.control.estado = .falla
                self.espera = nil
            }
        }

        /// La vista se desmonta: sin temporizador ni mensajes pendientes.
        func detener() {
            espera?.cancel()
            espera = nil
            pendiente = nil
        }

        private func terminarEspera() {
            espera?.cancel()
            espera = nil
        }

        func preparar(llave: String, _ entrada: @escaping () -> String) {
            guard llave != self.llave else { return }
            self.llave = llave
            pendiente = entrada
            enviar()
        }

        private func enviar() {
            guard abierto, let p = pendiente else { return }
            pendiente = nil
            let llamada = p()
            traza("envío cargar (\(llamada.count) caracteres)")
            control.js(llamada)
        }

        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
            guard let t = m.body as? String, let o = (try? JSONSerialization.jsonObject(with: Data(t.utf8))) as? [String: Any] else {
                traza("mensaje del puente ilegible")
                return
            }
            switch o["t"] as? String {
            case "puente":
                traza("puente")
                abierto = true
                enviar()
            case "listo":
                // Un «listo» tardío (ya en falla) no reabre el 3D.
                guard control.estado == .cargando else {
                    traza("listo ignorado (estado \(control.estado))")
                    return
                }
                traza("listo")
                terminarEspera()
                control.estado = .listo
            case "zona": if let id = o["oferta"] as? String { alZona(id) }
            case "error":
                traza("error: \(o["motivo"] as? String ?? "sin motivo")")
                terminarEspera()
                control.estado = .falla
            default: break
            }
        }

        /// La escena no navega a ningún lado.
        func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
            decisionHandler(a.request.url?.isFileURL == true ? .allow : .cancel)
        }

        func webView(_ v: WKWebView, didFinish navigation: WKNavigation!) {
            traza("página cargada (didFinish)")
        }

        func webView(_ v: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            falla("didFail", error)
        }

        func webView(_ v: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            falla("didFailProvisionalNavigation", error)
        }

        /// Una carga cancelada a propósito (la vista se desmonta) no es una falla de la escena.
        private func falla(_ donde: String, _ error: Error) {
            let e = error as NSError
            traza("\(donde): \(e.domain) \(e.code) \(e.localizedDescription)")
            guard e.code != NSURLErrorCancelled else { return }
            terminarEspera()
            control.estado = .falla
        }

        /// Sin memoria para el 3D: queda el plano.
        func webViewWebContentProcessDidTerminate(_ v: WKWebView) {
            traza("proceso web terminado")
            terminarEspera()
            control.estado = .falla
        }
    }
}
