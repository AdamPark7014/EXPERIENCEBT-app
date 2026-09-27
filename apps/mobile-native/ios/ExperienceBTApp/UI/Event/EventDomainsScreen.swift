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
        var id: String { label }
    }

    private var rows: [HostRow] {
        let hosts = event.hosts
        return [
            HostRow(label: "Página pública del evento", value: hosts.publicUrl, hint: "Lo que ve quien compra"),
            HostRow(label: "Tienda", value: hosts.storefront, hint: "Catálogo y compra en línea"),
            HostRow(label: "Taquilla", value: hosts.boxoffice, hint: "Punto de venta presencial"),
            HostRow(label: "Gestión", value: hosts.manager, hint: "Consola del organizador"),
            HostRow(label: "Administración", value: hosts.admin, hint: "Consola interna"),
            HostRow(label: "Control de acceso", value: hosts.access, hint: "Escaneo en puerta")
        ].filter { !$0.value.isEmpty }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: EbtDimens.gap) {
                EbtSectionHeader(
                    "Dominios de \(event.organization.name)",
                    subtitle: "Los hosts que ya resuelven para este cliente"
                )
                .padding(.horizontal, EbtDimens.gutter)

                if rows.isEmpty {
                    ConsoleNote("El perfil no trae hosts para esta organización. Vuelve a entrar para refrescarlo.")
                        .padding(.horizontal, EbtDimens.gutter)
                }

                ForEach(rows) { row in
                    hostCard(row)
                }

                ConsoleNote("Conectar un dominio propio, cambiar el subdominio o tocar el DNS se hace desde la consola web: la API móvil solo expone estos hosts para consultarlos.")
                    .padding(.horizontal, EbtDimens.gutter)
            }
            .padding(.bottom, 32)
        }
    }

    private func hostCard(_ row: HostRow) -> some View {
        EbtCard {
            Text(row.label)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(EbtColors.paper)
            Text(row.hint)
                .font(.caption)
                .foregroundStyle(EbtColors.faint)
            Text(row.value)
                .font(.subheadline)
                .foregroundStyle(EbtColors.silver)
                .lineLimit(2)
                .padding(.top, EbtDimens.gapSmall)
            HStack(spacing: EbtDimens.gapSmall) {
                EbtSecondaryButton(copied == row.label ? "Copiado" : "Copiar") {
                    UIPasteboard.general.string = row.value
                    copied = row.label
                }
                if let onOpenPublicPage, row.value == event.hosts.publicUrl {
                    EbtSecondaryButton("Ver página", action: onOpenPublicPage)
                }
            }
            .padding(.top, EbtDimens.gapSmall)
        }
        .padding(.horizontal, EbtDimens.gutter)
    }
}
