import SwiftUI

/// Ajustes de la puerta: su nombre, linterna, sonido, lo que falta por enviar y
/// la cuenta. La zona y el sentido se cambian sobre la cámara.
struct AccessSettingsScreen: View {

    @ObservedObject var viewModel: AccessViewModel
    let onLogout: () -> Void
    @ObservedObject private var queue = ScanQueueSync.shared

    @State private var pending = 0

    private var state: AccessUiState { viewModel.state }

    private var stationBinding: Binding<String> {
        Binding(
            get: { viewModel.state.station },
            set: { viewModel.setStation($0) }
        )
    }

    var body: some View {
        EbtScreen {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    stationSection
                    deviceSection
                    syncSection
                    accountSection
                }
                .padding(.bottom, 32)
                .columna()
            }
        }
        .task { pending = OfflineQueue.shared.pendingCount }
        .onReceive(NotificationCenter.default.publisher(for: OfflineQueue.changed)) { _ in
            pending = OfflineQueue.shared.pendingCount
        }
    }

    // MARK: Estación

    @ViewBuilder
    private var stationSection: some View {
        EbtEyebrow("Estación")
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 8)

        EbtTextField(
            "Nombre de esta puerta",
            text: stationBinding,
            hint: "Viaja con cada escaneo y aparece en los reportes. Ej: Puerta norte.",
            submitLabel: .done
        )
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.bottom, EbtDimens.gap)
    }

    // MARK: Dispositivo

    @ViewBuilder
    private var deviceSection: some View {
        EbtEyebrow("Dispositivo")
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 8)

        VStack(spacing: 0) {
            toggleRow(
                title: "Linterna",
                subtitle: "Para boletos impresos y pantallas apagadas",
                isOn: Binding(get: { viewModel.state.torch }, set: { _ in viewModel.toggleTorch() })
            )
            EbtDivider()
            toggleRow(
                title: "Sonido",
                subtitle: "Uno distinto si pasa, si no pasa y si se guarda sin red",
                isOn: Binding(get: { viewModel.state.sound }, set: { viewModel.setSound($0) })
            )
        }
        .superficie()
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.bottom, EbtDimens.gap)
    }

    private func toggleRow(title: String, subtitle: String, isOn: Binding<Bool>) -> some View {
        HStack(spacing: EbtDimens.gap) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.body)
                    .foregroundStyle(EbtColors.paper)
                Text(subtitle)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
            }
            Spacer(minLength: EbtDimens.gapSmall)
            Toggle("", isOn: isOn)
                .labelsHidden()
                .tint(EbtColors.success)
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 12)
        .frame(minHeight: EbtDimens.touch)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(title)
    }

    // MARK: Sincronización

    @ViewBuilder
    private var syncSection: some View {
        EbtEyebrow("Sincronización")
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 8)

        EbtCard {
            Text(syncHeadline)
                .font(.headline)
                .foregroundStyle(EbtColors.paper)
            Text("Lo que escanees sin conexión se envía solo al volver la red, y ningún boleto entra dos veces.")
                .font(.footnote)
                .foregroundStyle(EbtColors.muted)
            EbtSecondaryButton("Reenviar ahora", isEnabled: pending > 0 && !queue.isReplaying) {
                queue.requestSync()
            }
            .padding(.top, 4)
        }
        .padding(.horizontal, EbtDimens.gutter)
    }

    // MARK: Cuenta

    @ViewBuilder
    private var accountSection: some View {
        if let verPublico = EquipoPuente.verPublico {
            EbtRow(title: "Ver como comprador", icon: "mod-boletos", action: verPublico)
            EbtRowDivider()
        }
        EbtRow(title: "Cerrar sesión", icon: "rectangle.portrait.and.arrow.right", action: onLogout, showsChevron: false)
    }

    private var syncHeadline: String {
        if queue.isReplaying { return "Enviando los escaneos guardados…" }
        if pending > 0 { return "\(pending) escaneos guardados sin enviar" }
        return "No hay nada pendiente de enviar"
    }
}
