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

    private struct HostRow: Identifiable {
        let label: String
        let value: String
        let hint: String
        let icon: String
        var id: String { label }
    }

    private var rows: [HostRow] {
        let hosts = event.hosts
        return [
            HostRow(label: "Página pública del evento", value: hosts.publicUrl, hint: "Lo que ve quien compra", icon: "mod-pagina"),
            HostRow(label: "Tienda", value: hosts.storefront, hint: "Catálogo y compra en línea", icon: "mod-comprar"),
            HostRow(label: "Taquilla", value: hosts.boxoffice, hint: "Punto de venta presencial", icon: "mod-taquilla"),
            HostRow(label: "Gestión", value: hosts.manager, hint: "Panel del organizador", icon: "mod-reportes"),
            HostRow(label: "Administración", value: hosts.admin, hint: "Panel de administración", icon: "mod-ajustes"),
            HostRow(label: "Control de acceso", value: hosts.access, hint: "Escaneo en puerta", icon: "mod-accesos")
        ].filter { !$0.value.isEmpty }
    }

    var body: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                EbtSectionHeader(
                    "Dominios de \(event.organization.name)",
                    subtitle: "Las direcciones web de este cliente"
                )
                .padding(.horizontal, EbtDimens.gutter)

                if rows.isEmpty {
                    ConsoleNote("Este cliente todavía no tiene direcciones web.")
                        .padding(.horizontal, EbtDimens.gutter)
                }

                if !rows.isEmpty {
                    EbtCard(padding: 0) {
                        VStack(spacing: 0) {
                            ForEach(rows) { row in
                                if row.id != rows.first?.id { EbtDivider().padding(.leading, 72) }
                                fila(row)
                            }
                        }
                    }
                    .padding(.horizontal, EbtDimens.gutter)
                }

                ConsoleNote("Para conectar un dominio propio o cambiar estas direcciones, entra al panel web.")
                    .padding(.horizontal, EbtDimens.gutter)
            }
            .padding(.bottom, 32)
        }
    }

    private func fila(_ row: HostRow) -> some View {
        let abrir = row.value == event.hosts.publicUrl ? onOpenPublicPage : nil
        return EbtRow(
            title: row.label,
            subtitle: row.value.replacingOccurrences(of: "https://", with: ""),
            meta: row.hint,
            icon: row.icon,
            action: abrir
        ) {
            Button {
                UIPasteboard.general.string = row.value
                copied = row.label
            } label: {
                Image(systemName: copied == row.label ? "checkmark" : "doc.on.doc")
                    .foregroundStyle(copied == row.label ? EbtColors.success : EbtColors.muted)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(copied == row.label ? "\(row.label) copiado" : "Copiar \(row.label)")
        }
    }
}
