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

/// El recinto en 3D: la misma escena de la tienda, empaquetada en la app (`recinto.html`, sin red). Solo dibuja y
/// avisa qué zona se tocó; precios, lugares y pago son nativos. Si el equipo no puede con el 3D, `falla` y queda el
/// plano. Decorativo para VoiceOver: la lista de zonas es la vía principal.
struct Recinto3D: UIViewRepresentable {
    let mapa: Data
    let ofertas: [Oferta]
    let acento: String
    let nombre: String?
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
            v.loadFileURL(url, allowingReadAccessTo: url)
        } else {
            control.estado = .falla
        }
        return v
    }

    func updateUIView(_ v: WKWebView, context: Context) {
        let p = context.coordinator
        p.alZona = alZona
        // La escena solo se rehace si cambia lo que se dibuja: qué zonas hay y cuáles se agotaron.
        let llave = acento + "|" + ofertas.map { "\($0.id):\($0.disponible)" }.joined(separator: ",")
        p.preparar(llave: llave) { entrada }
    }

    static func dismantleUIView(_ v: WKWebView, coordinator: Puente) {
        // Sin esto el puente y la escena se quedan vivos al salir de Comprar.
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
        let json = (try? JSONSerialization.data(withJSONObject: resto)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        return "cargar(Object.assign(\(json),{mapa:\(String(decoding: mapa, as: UTF8.self))}))"
    }

    @MainActor final class Puente: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        private let control: ControlRecinto
        var alZona: (String) -> Void = { _ in }
        private var abierto = false
        private var llave = ""
        private var pendiente: (() -> String)?

        init(_ control: ControlRecinto) { self.control = control }

        func preparar(llave: String, _ entrada: @escaping () -> String) {
            guard llave != self.llave else { return }
            self.llave = llave
            pendiente = entrada
            enviar()
        }

        private func enviar() {
            guard abierto, let p = pendiente else { return }
            pendiente = nil
            control.js(p())
        }

        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
            guard let t = m.body as? String, let o = (try? JSONSerialization.jsonObject(with: Data(t.utf8))) as? [String: Any] else { return }
            switch o["t"] as? String {
            case "puente":
                abierto = true
                enviar()
            case "listo": control.estado = .listo
            case "zona": if let id = o["oferta"] as? String { alZona(id) }
            case "error": control.estado = .falla
            default: break
            }
        }

        /// La escena no navega a ningún lado.
        func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
            decisionHandler(a.request.url?.isFileURL == true ? .allow : .cancel)
        }

        /// Sin memoria para el 3D: queda el plano.
        func webViewWebContentProcessDidTerminate(_ v: WKWebView) { control.estado = .falla }
    }
}
