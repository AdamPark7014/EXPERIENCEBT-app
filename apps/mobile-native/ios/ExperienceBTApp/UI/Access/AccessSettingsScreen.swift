import SwiftUI

/// Ajustes de la puerta. Todo lo que cambia entre un turno y otro: qué zona se
/// cubre, cómo se llama esta puerta, si se registra entrada o salida, linterna y
/// sonido. Se guarda por evento en el dispositivo.
struct AccessSettingsScreen: View {

    @ObservedObject var viewModel: AccessViewModel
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
                    zoneSection
                    stationSection
                    directionSection
                    deviceSection
                    syncSection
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

    // MARK: Zona

    @ViewBuilder
    private var zoneSection: some View {
        EbtEyebrow("Zona")
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 8)

        Text(state.zoneRequired
             ? "Este recinto cuenta a la gente por zona. Elige la tuya para empezar a escanear."
             : "Este recinto no exige zona. Elegir una hace que el aforo se atribuya a esta puerta.")
            .font(.caption)
            .foregroundStyle(EbtColors.muted)
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.bottom, EbtDimens.gapSmall)

        if state.zones.isEmpty {
            EbtCard {
                Text(state.zonesOffline
                     ? "No se pudieron leer las zonas: no hay red."
                     : "Este recinto no tiene zonas configuradas.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                EbtSecondaryButton("Volver a intentar") {
                    Task { await viewModel.reload() }
                }
                .padding(.top, 4)
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.bottom, EbtDimens.gap)
        } else {
            ForEach(state.zones) { zone in
                EbtRow(
                    title: zone.name,
                    subtitle: zone.capacity.map { "\(EbtFormat.int($0)) lugares" } ?? "Sin límite de aforo",
                    icon: "mod-llegar",
                    action: { viewModel.setZone(zone.id) }
                ) {
                    if zone.id == state.zoneId {
                        EbtChip("Elegida", tone: .success)
                    }
                }
                EbtRowDivider()
            }
            EbtSecondaryButton("Actualizar zonas") {
                Task { await viewModel.reload() }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.top, EbtDimens.gapSmall)
            .padding(.bottom, EbtDimens.gap)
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

    // MARK: Dirección

    @ViewBuilder
    private var directionSection: some View {
        EbtEyebrow("Dirección")
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 8)

        HStack(spacing: EbtDimens.gapSmall) {
            if state.isExit {
                EbtSecondaryButton("Entrada") { viewModel.setDirection(AccessDirection.entry) }
                EbtSelectedButton("Salida") { viewModel.setDirection(AccessDirection.exit) }
            } else {
                EbtSelectedButton("Entrada") { viewModel.setDirection(AccessDirection.entry) }
                EbtSecondaryButton("Salida") { viewModel.setDirection(AccessDirection.exit) }
            }
        }
        .padding(.horizontal, EbtDimens.gutter)

        Text("La salida solo aplica a boletos que ya entraron: libera el reingreso y descuenta del aforo.")
            .font(.caption)
            .foregroundStyle(EbtColors.muted)
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.top, 6)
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
                subtitle: "Un tono distinto para admitido, denegado y en cola",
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
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
            }
            Spacer(minLength: EbtDimens.gapSmall)
            Toggle("", isOn: isOn)
                .labelsHidden()
                .tint(EbtColors.silver)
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
                .font(.caption)
                .foregroundStyle(EbtColors.muted)
            EbtSecondaryButton("Reenviar ahora", isEnabled: pending > 0 && !queue.isReplaying) {
                queue.requestSync()
            }
            .padding(.top, 4)
        }
        .padding(.horizontal, EbtDimens.gutter)
    }

    private var syncHeadline: String {
        if queue.isReplaying { return "Enviando los escaneos guardados…" }
        if pending > 0 { return "\(pending) escaneos guardados sin enviar" }
        return "No hay nada pendiente de enviar"
    }
}
