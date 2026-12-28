import SwiftUI
import UIKit

/// Los cinco hosts del cliente más la URL pública del evento.
///
/// Todo sale del bootstrap (`EventCard.hosts`): son los dominios que Traefik ya
/// enruta. El alta de dominios y el DNS no están en la API móvil, así que aquí
/// solo se consultan y se copian.
struct EventDomainsScreen: View {

    let event: EventCard
    let onOpenPublicPage: (() -> Void)?

    @State private var copied: String?
    @State private var comparte = false

    private struct HostRow: Identifiable {
        let label: String
        let value: String
        let hint: String
        let icon: String
        var id: String { label }
    }

    private var venta: [HostRow] {
        [
            HostRow(label: "Tienda", value: event.hosts.storefront, hint: "Donde compra el público", icon: "mod-comprar"),
            HostRow(label: "Taquilla", value: event.hosts.boxoffice, hint: "Venta en persona", icon: "mod-taquilla")
        ].filter { !$0.value.isEmpty }
    }

    private var equipo: [HostRow] {
        [
            HostRow(label: "Gestión", value: event.hosts.manager, hint: "Panel del organizador", icon: "mod-reportes"),
            HostRow(label: "Administración", value: event.hosts.admin, hint: "Panel de administración", icon: "mod-ajustes"),
            HostRow(label: "Control de acceso", value: event.hosts.access, hint: "Escaneo en puerta", icon: "mod-accesos")
        ].filter { !$0.value.isEmpty }
    }

    var body: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                if !event.hosts.publicUrl.isEmpty {
                    portada.padding(.horizontal, EbtDimens.gutter).celda()
                }

                if event.hosts.publicUrl.isEmpty, venta.isEmpty, equipo.isEmpty {
                    ConsoleNote("Este cliente todavía no tiene direcciones web.")
                        .padding(.horizontal, EbtDimens.gutter)
                }

                if !venta.isEmpty { direcciones("Para vender", venta) }
                if !equipo.isEmpty { direcciones("Para tu equipo", equipo) }

                ConsoleNote("Para usar un dominio propio, pídeselo a ExperienceBT.")
                    .padding(.horizontal, EbtDimens.gutter)
            }
            .padding(.bottom, 32)
        }
    }

    private var portada: some View {
        VStack(spacing: EbtDimens.gap) {
            EbtPortada(
                url: event.image,
                titulo: event.title,
                linea: sinEsquema(event.hosts.publicUrl),
                estado: event.organization.name
            )
            HStack(spacing: EbtDimens.gapSmall) {
                if let onOpenPublicPage { EbtPrimaryButton("Ver página", action: onOpenPublicPage) }
                EbtSecondaryButton("Compartir") { comparte = true }
            }
        }
        .sheet(isPresented: $comparte) {
            HojaCompartirLiga(texto: "\(event.title)\n\(event.hosts.publicUrl)")
                .presentationDetents([.medium, .large])
        }
    }

    private func direcciones(_ titulo: String, _ filas: [HostRow]) -> some View {
        EbtCard {
            EbtSectionHeader(titulo)
            VStack(spacing: 0) {
                ForEach(filas) { row in
                    if row.id != filas.first?.id { EbtDivider().padding(.leading, 52) }
                    fila(row)
                }
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    /// Toda la fila copia: es lo único que se hace con una dirección que se abre en otro equipo.
    private func fila(_ row: HostRow) -> some View {
        EbtRow(
            title: row.label,
            subtitle: sinEsquema(row.value),
            meta: row.hint,
            icon: row.icon,
            action: {
                UIPasteboard.general.string = row.value
                copied = row.label
            },
            showsChevron: false
        ) {
            Image(systemName: copied == row.label ? "checkmark" : "doc.on.doc")
                .foregroundStyle(copied == row.label ? EbtColors.success : EbtColors.muted)
                .accessibilityLabel(copied == row.label ? "Copiado" : "Copiar")
        }
    }

    private func sinEsquema(_ url: String) -> String {
        let limpia = url.replacingOccurrences(of: "https://", with: "")
        return limpia.hasSuffix("/") ? String(limpia.dropLast()) : limpia
    }
}

/// La hoja del sistema para mandar la dirección del evento.
private struct HojaCompartirLiga: UIViewControllerRepresentable {
    let texto: String

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [texto], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
