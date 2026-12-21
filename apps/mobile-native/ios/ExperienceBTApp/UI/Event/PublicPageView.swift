import SafariServices
import SwiftUI
import UIKit

/// Vista previa segura del navegador del sistema.
///
/// Es `SFSafariViewController` y no `WKWebView` a propósito: la tienda usa la
/// sesión y las cookies de Safari, el pago pasa por Apple Pay y los bancos, y un
/// motor propio obligaría a mantener un segundo navegador con sus fugas de
/// memoria y sus problemas de 3-D Secure. Además, Safari enseña el candado y el
/// dominio real, que es justo lo que el operador tiene que poder verificar.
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
    var onHome: (() -> Void)?

    @ObservedObject private var network = NetworkMonitor.shared
    @State private var showPreview = false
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
            onBack: onBack,
            onHome: onHome
        ) {
            content
        }
        .topExtra {
            if !network.isOnline {
                EbtSyncBar("Sin conexión · la vista previa no cargará", tone: .warning)
            }
        }
        .fullScreenCover(isPresented: $showPreview) {
            if let url {
                SafariView(url: url)
                    .ignoresSafeArea()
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
                body: "Este evento no tiene una URL pública válida en tu perfil. Vuelve a entrar para refrescarlo o revisa el dominio del cliente en la consola web.",
                actionLabel: "Volver",
                onAction: onBack
            )
        }
    }

    private func loaded(_ url: URL) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                EbtCard {
                    EbtSectionHeader(eventTitle, subtitle: "Así se ve el evento para quien compra") {
                        EbtChip(EbtFormat.eventStatusLabel(eventStatus), tone: EbtFormat.statusTone(eventStatus))
                    }
                    Text("Enlace")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(EbtColors.muted)
                        .padding(.top, EbtDimens.gap)
                    Text(url.absoluteString)
                        .font(.subheadline)
                        .foregroundStyle(EbtColors.silver)
                    EbtPrimaryButton("Abrir vista previa", isEnabled: network.isOnline) {
                        showPreview = true
                    }
                    .padding(.top, EbtDimens.gap)
                    EbtSecondaryButton(copied ? "Enlace copiado" : "Copiar enlace") {
                        UIPasteboard.general.string = url.absoluteString
                        copied = true
                    }
                    .padding(.top, EbtDimens.gapSmall)
                }

                if !network.isOnline {
                    EbtCard(padding: 14) {
                        Text("Sin conexión no se puede abrir la tienda. El enlace se puede copiar y abrir después.")
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                    }
                }

                EbtCard(padding: 14) {
                    Text("La vista previa se abre en Safari dentro de la app, con la barra en el negro de ExperienceBT. Se ve exactamente lo que ve el comprador, incluidos precios y disponibilidad en vivo.")
                        .font(.caption)
                        .foregroundStyle(EbtColors.muted)
                }
            }
            .padding(EbtDimens.gutter)
        }
    }
}
