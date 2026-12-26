import SafariServices
import SwiftUI
import UIKit
import WebKit

/// Safari dentro de la app, para lo que no es la tienda.
struct SafariView: UIViewControllerRepresentable {

    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        let configuration = SFSafariViewController.Configuration()
        configuration.entersReaderIfAvailable = false
        configuration.barCollapsingEnabled = true
        let controller = SFSafariViewController(url: url, configuration: configuration)
        controller.preferredBarTintColor = UIColor(EbtColors.ink)
        controller.preferredControlTintColor = UIColor(EbtColors.silver)
        controller.dismissButtonStyle = .close
        return controller
    }

    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}

/// Página pública del evento.
struct PublicPageView: View {

    let eventTitle: String
    let eventStatus: String
    let publicUrl: String
    let onBack: () -> Void

    @ObservedObject private var network = NetworkMonitor.shared
    @State private var estado = EstadoPagina.cargando
    @State private var intento = 0
    @State private var sharing = false
    @State private var afuera: Afuera?
    @State private var copied = false

    /// La API guarda unos hosts con esquema y otros sin él.
    private var url: URL? {
        let trimmed = publicUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        let absolute = (trimmed.hasPrefix("http://") || trimmed.hasPrefix("https://"))
            ? trimmed
            : "https://" + trimmed
        guard let candidate = URL(string: absolute),
              let scheme = candidate.scheme?.lowercased(),
              scheme == "http" || scheme == "https" else {
            return nil
        }
        return candidate
    }

    var body: some View {
        EbtModuleScaffold(
            title: "Página pública",
            context: eventTitle,
            showBack: true,
            onBack: onBack
        ) {
            content
        }
        .topExtra {
            if !network.isOnline {
                EbtSyncBar("Sin conexión · la página no cargará", tone: .warning)
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        if let url {
            loaded(url)
        } else {
            EbtEmpty(
                "Sin página pública",
                body: "Este evento todavía no tiene su página abierta.",
                actionLabel: "Volver",
                onAction: onBack
            )
        }
    }

    private func loaded(_ url: URL) -> some View {
        VStack(spacing: 0) {
            ZStack {
                VistaDePagina(url: url, intento: intento, estado: $estado)
                switch estado {
                case .cargando:
                    ProgressView().controlSize(.large)
                case .falla:
                    EbtOffline(onRetry: { estado = .cargando; intento += 1 }).background(EbtColors.ink)
                case .lista:
                    EmptyView()
                }
            }
            EbtDivider()
            HStack(spacing: EbtDimens.gapSmall) {
                EbtSecondaryButton(copied ? "Copiado" : "Copiar enlace") {
                    UIPasteboard.general.string = url.absoluteString
                    copied = true
                }
                EbtPrimaryButton("Compartir") { sharing = true }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, EbtDimens.gap)
            .background(EbtColors.inkSoft)
        }
        .sheet(isPresented: $sharing) { HojaCompartir(url: url) }
        .sheet(item: $afuera) { a in SafariView(url: a.url).ignoresSafeArea() }
        .environment(\.abrirAfuera, { afuera = Afuera(url: $0) })
    }
}

private struct Afuera: Identifiable {
    let url: URL
    var id: String { url.absoluteString }
}

private struct AbrirAfueraKey: EnvironmentKey {
    static let defaultValue: (URL) -> Void = { _ in }
}

private extension EnvironmentValues {
    var abrirAfuera: (URL) -> Void {
        get { self[AbrirAfueraKey.self] }
        set { self[AbrirAfueraKey.self] = newValue }
    }
}

enum EstadoPagina { case cargando, lista, falla }

/// La tienda a la vista. Lo que sale de ella (el pago del banco, un mapa) se abre en Safari, con su candado y su dirección.
private struct VistaDePagina: UIViewRepresentable {

    let url: URL
    let intento: Int
    @Binding var estado: EstadoPagina
    @Environment(\.abrirAfuera) private var abrirAfuera

    func makeCoordinator() -> Guia { Guia() }

    func makeUIView(context: Context) -> WKWebView {
        let v = WKWebView()
        v.navigationDelegate = context.coordinator
        v.allowsBackForwardNavigationGestures = true
        v.isOpaque = false
        v.backgroundColor = .clear
        context.coordinator.vista = self
        context.coordinator.intento = intento
        v.load(URLRequest(url: url))
        return v
    }

    func updateUIView(_ v: WKWebView, context: Context) {
        context.coordinator.vista = self
        guard context.coordinator.intento != intento else { return }
        context.coordinator.intento = intento
        v.load(URLRequest(url: url))
    }

    @MainActor
    final class Guia: NSObject, WKNavigationDelegate {
        var vista: VistaDePagina?
        var intento = 0

        func webView(_ v: WKWebView, decidePolicyFor accion: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let destino = accion.request.url, accion.targetFrame?.isMainFrame ?? true, let vista else { return decisionHandler(.allow) }
            if destino.host == vista.url.host, accion.targetFrame != nil { return decisionHandler(.allow) }
            decisionHandler(.cancel)
            if destino.host == vista.url.host {
                v.load(accion.request)
            } else if ["http", "https"].contains(destino.scheme ?? "") {
                vista.abrirAfuera(destino)
            }
        }

        // En cuanto pinta algo se quita la rueda: no hay que esperar a la última foto.
        func webView(_ v: WKWebView, didCommit navigation: WKNavigation!) { vista?.estado = .lista }

        func webView(_ v: WKWebView, didFinish navigation: WKNavigation!) { vista?.estado = .lista }

        func webView(_ v: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { falla(error) }

        func webView(_ v: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { falla(error) }

        private func falla(_ error: Error) {
            // Cancelar al cambiar de página no es una falla (102: la detuvimos nosotros para abrirla en Safari).
            let codigo = (error as NSError).code
            if codigo != NSURLErrorCancelled, codigo != 102 { vista?.estado = .falla }
        }
    }
}
