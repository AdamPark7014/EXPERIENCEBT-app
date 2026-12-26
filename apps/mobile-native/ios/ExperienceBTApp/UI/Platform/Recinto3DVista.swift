import SwiftUI
import WebKit

/// Lo que se le pasa a la escena 3D: el mapa tal como llegó y una zona por color.
struct EscenaRecinto: Sendable {
    struct Zona: Identifiable, Hashable, Sendable {
        let id: String
        let nombre: String
    }

    let zonas: [Zona]
    /// `cargar({…})`, listo para la página.
    let llamada: String

    init?(mapa: [String: Any], nombre: String) {
        var vistas = Set<String>()
        zonas = (mapa["sections"] as? [[String: Any]] ?? []).compactMap { s in
            guard let slug = s["slug"] as? String else { return nil }
            // Una zona partida en tramos repite su clave con «~2», «~3»…
            let clave = slug.replacingOccurrences(of: "~[0-9]+$", with: "", options: .regularExpression)
            guard vistas.insert(clave).inserted else { return nil }
            return Zona(id: clave, nombre: s["name"] as? String ?? clave)
        }
        guard !zonas.isEmpty else { return nil }
        let plantilla = (mapa["venue"] as? [String: Any])?["plantilla"] as? [String: Any]
        var entrada: [String: Any] = [
            "mapa": mapa,
            "nombre": nombre,
            "ofertas": zonas.map { ["id": $0.id, "zone": $0.id, "name": $0.nombre, "basePrice": "0", "remainingQuantity": 1] as [String: Any] }
        ]
        if let acento = (plantilla?["colores"] as? [String])?.first { entrada["acento"] = acento }
        guard let datos = try? JSONSerialization.data(withJSONObject: entrada) else { return nil }
        llamada = "cargar(\(String(decoding: datos, as: UTF8.self)))"
    }
}

/// Diagnóstico del 3D: solo en DEBUG, con el prefijo `recinto3d` para filtrar el registro del simulador en CI.
private func traza(_ mensaje: @autoclosure () -> String) {
    #if DEBUG
    NSLog("recinto3d %@", mensaje())
    #endif
}

@MainActor
final class MandoRecinto: ObservableObject {
    enum Estado { case cargando, listo, falla }

    @Published var estado: Estado = .cargando
    weak var vista: WKWebView?

    func ver(_ zona: String?) {
        let dato = zona.flatMap { try? JSONSerialization.data(withJSONObject: [$0]) }.map { String(decoding: $0, as: UTF8.self) }
        js("ver(\(dato.map { "\($0)[0]" } ?? "null"))")
    }
    func girar(_ sentido: Int) { js("girar(\(sentido))") }
    func acercar(_ factor: Double) { js("acercar(\(factor))") }

    func js(_ llamada: String) {
        vista?.evaluateJavaScript("window.recinto&&window.recinto.\(llamada);0", completionHandler: nil)
    }
}

/// El recinto en 3D: `recinto.html`, el mismo archivo que usa la compra. Viaja en la
/// app, no baja nada y no navega a ningún lado.
struct Recinto3DVista: UIViewRepresentable {

    let escena: EscenaRecinto
    let mando: MandoRecinto
    let onZona: (String) -> Void

    func makeCoordinator() -> Puente { Puente(mando: mando, llamada: escena.llamada, onZona: onZona) }

    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.websiteDataStore = .nonPersistent()
        c.userContentController.add(context.coordinator, name: "recinto")
        let v = WKWebView(frame: .zero, configuration: c)
        v.isOpaque = false
        v.backgroundColor = .clear
        v.scrollView.isScrollEnabled = false
        v.scrollView.contentInsetAdjustmentBehavior = .never
        v.navigationDelegate = context.coordinator
        mando.vista = v
        let abrir = Bundle.main.url(forResource: "recinto", withExtension: "html")
        // Fuera de este paso: SwiftUI no deja publicar cambios mientras dibuja.
        Task { @MainActor in
            mando.estado = abrir == nil ? .falla : .cargando
            context.coordinator.esperar()
        }
        traza(abrir == nil ? "recinto.html no está en el paquete" : "carga recinto.html")
        if let abrir { v.loadFileURL(abrir, allowingReadAccessTo: abrir) }
        return v
    }

    func updateUIView(_ v: WKWebView, context: Context) {}

    static func dismantleUIView(_ v: WKWebView, coordinator: Puente) {
        coordinator.espera?.cancel()
        v.configuration.userContentController.removeAllScriptMessageHandlers()
        v.stopLoading()
    }

    @MainActor
    final class Puente: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        private let mando: MandoRecinto
        private let llamada: String
        private let onZona: (String) -> Void
        var espera: Task<Void, Never>?

        init(mando: MandoRecinto, llamada: String, onZona: @escaping (String) -> Void) {
            self.mando = mando
            self.llamada = llamada
            self.onZona = onZona
        }

        /// Si la escena no avisa, queda el plano en lugar de una espera sin fin.
        func esperar() {
            espera?.cancel()
            espera = Task { [weak self] in
                try? await Task.sleep(for: .seconds(45))
                guard !Task.isCancelled, let self, self.mando.estado == .cargando else { return }
                self.mando.estado = .falla
            }
        }

        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
            guard let t = m.body as? String,
                  let o = (try? JSONSerialization.jsonObject(with: Data(t.utf8))) as? [String: Any] else { return }
            switch o["t"] as? String {
            case "puente":
                traza("puente; envío cargar (\(llamada.count) caracteres)")
                mando.js(llamada)
            case "listo":
                traza("listo")
                espera?.cancel()
                if mando.estado == .cargando { mando.estado = .listo }
            case "zona":
                guard let id = o["oferta"] as? String else { return }
                onZona(id)
                mando.ver(id)
            case "error":
                traza("error: \(o["motivo"] as? String ?? "sin motivo")")
                falla()
            default: break
            }
        }

        private func falla() {
            espera?.cancel()
            mando.estado = .falla
        }

        func webView(
            _ v: WKWebView,
            decidePolicyFor a: WKNavigationAction,
            decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void
        ) {
            decisionHandler(a.request.url?.isFileURL == true ? .allow : .cancel)
        }

        func webView(_ v: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            traza("didFail: \(error.localizedDescription)")
            falla()
        }

        func webView(_ v: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            traza("didFailProvisionalNavigation: \(error.localizedDescription)")
            falla()
        }

        /// Sin memoria para el 3D: queda el plano.
        func webViewWebContentProcessDidTerminate(_ v: WKWebView) {
            traza("se cerró el proceso web")
            falla()
        }
    }
}

// MARK: - Plano

/// El plano de siempre, visto desde arriba.
struct PlanoRecinto: Sendable {
    struct Seccion: Sendable {
        let color: String
        let contorno: [CGPoint]
        let lugares: [CGPoint]
    }

    let secciones: [Seccion]
    let escenario: CGRect?
    let marco: CGRect

    init(_ mapa: [String: Any]) {
        func n(_ v: Any?) -> CGFloat? { (v as? NSNumber).map { CGFloat($0.doubleValue) } }
        secciones = (mapa["sections"] as? [[String: Any]] ?? []).map { s in
            let puntos = ((s["shape"] as? [String: Any])?["points"] as? [[Any]] ?? []).compactMap { p -> CGPoint? in
                guard p.count > 1, let x = n(p[0]), let y = n(p[1]) else { return nil }
                return CGPoint(x: x, y: y)
            }
            let lugares = (s["seats"] as? [[String: Any]] ?? []).compactMap { q -> CGPoint? in
                guard let x = n(q["x"]), let y = n(q["y"]) else { return nil }
                return CGPoint(x: x, y: y)
            }
            return Seccion(color: s["color"] as? String ?? "", contorno: puntos, lugares: lugares)
        }
        let st = (mapa["venue"] as? [String: Any])?["stage"] as? [String: Any]
        if let st, let x = n(st["x"]), let y = n(st["y"]), let w = n(st["width"]) {
            escenario = CGRect(x: x, y: y, width: w, height: n(st["depth"]) ?? w * 0.2)
        } else {
            escenario = nil
        }
        var caja = escenario ?? .null
        for p in secciones.flatMap({ $0.contorno + $0.lugares }) {
            caja = caja.union(CGRect(origin: p, size: .zero))
        }
        marco = caja.isNull ? .zero : caja
    }

    static func color(_ hex: String) -> Color {
        let limpio = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
        guard limpio.count == 6, let n = UInt32(limpio, radix: 16) else { return EbtColors.muted }
        return Color(ebtHex: n)
    }
}

struct PlanoRecintoVista: View {
    let plano: PlanoRecinto

    var body: some View {
        if plano.marco.width <= 0 || plano.marco.height <= 0 {
            EbtEmpty("Este recinto no tiene plano", body: "Súbelo desde el panel y aquí aparece.")
        } else {
            Canvas { ctx, medida in
                let m = plano.marco
                let k = min(medida.width / m.width, medida.height / m.height)
                let dx = (medida.width - m.width * k) / 2 - m.minX * k
                let dy = (medida.height - m.height * k) / 2 - m.minY * k
                func p(_ q: CGPoint) -> CGPoint { CGPoint(x: q.x * k + dx, y: q.y * k + dy) }
                if let e = plano.escenario {
                    let r = CGRect(origin: p(e.origin), size: CGSize(width: e.width * k, height: e.height * k))
                    ctx.fill(Path(roundedRect: r, cornerRadius: 4), with: .color(EbtColors.muted.opacity(0.45)))
                }
                for s in plano.secciones {
                    let tinta = PlanoRecinto.color(s.color)
                    if s.contorno.count > 2 {
                        var ruta = Path()
                        ruta.addLines(s.contorno.map(p))
                        ruta.closeSubpath()
                        ctx.fill(ruta, with: .color(tinta.opacity(s.lugares.isEmpty ? 0.85 : 0.18)))
                    }
                    guard !s.lugares.isEmpty else { continue }
                    let lado = max(1.4, min(7, 18 * k))
                    var puntos = Path()
                    for q in s.lugares {
                        let c = p(q)
                        puntos.addEllipse(in: CGRect(x: c.x - lado / 2, y: c.y - lado / 2, width: lado, height: lado))
                    }
                    ctx.fill(puntos, with: .color(tinta))
                }
            }
        }
    }
}
