import AVFoundation
import SwiftUI

/// La pantalla que se mira toda la noche: cámara, veredicto y nada más.
///
/// Reglas de la puerta que se ven aquí:
///  - Si el recinto tiene aforo por zona, no se escanea hasta elegir zona. El
///    servidor rechazaría todo y el operador no sabría por qué.
///  - El resultado tapa la pantalla ~1.2 s con color, vibra y suena. No hay que
///    leer para saber si pasa o no pasa.
///  - Sin red no se bloquea nada: se guarda con su clave y se avisa en ámbar.
struct ScanScreen: View {

    @ObservedObject var viewModel: AccessViewModel
    let onOpenSettings: () -> Void

    @Environment(\.ancho) private var ancho
    @State private var feedback = ScanFeedback()
    @State private var cameraError: String?
    @State private var manualOpen = false
    @State private var permission: AVAuthorizationStatus = CameraPermission.status

    private var state: AccessUiState { viewModel.state }

    var body: some View {
        ZStack {
            EbtColors.ink.ignoresSafeArea()
            if ancho.doble {
                // iPad acostado: la cámara a todo lo alto y los mandos a la
                // derecha, donde cae el pulgar.
                HStack(spacing: 0) {
                    ZStack { cameraArea }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .clipped()
                    ScrollView {
                        VStack(spacing: 0) {
                            contextBar
                            EbtDivider()
                            if !state.needsZone {
                                controls
                                EbtDivider()
                            }
                            KpiGrid(items: [
                                Kpi(label: "Admitidos", value: String(state.counters.admitted), tone: .success),
                                Kpi(label: "Denegados", value: String(state.counters.denied), tone: .danger),
                                Kpi(label: "Duplicados", value: String(state.counters.duplicates)),
                                Kpi(label: "En cola", value: String(state.counters.queued), tone: .warning)
                            ])
                            .padding(EbtDimens.gutter)
                        }
                    }
                    .frame(width: 360)
                    .background(EbtColors.inkSoft)
                }
            } else {
                VStack(spacing: 0) {
                    contextBar
                    EbtDivider()
                    ZStack {
                        cameraArea
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    // Sin zona no se puede escanear: primero la elección, después los mandos.
                    if !state.needsZone {
                        EbtDivider()
                        controls
                        counterStrip
                    }
                }
            }
            if let flash = state.flash {
                flashOverlay(flash)
            }
        }
        .task {
            feedback.prepare()
            if permission == .notDetermined {
                _ = await CameraPermission.request()
                permission = CameraPermission.status
            }
        }
        // El aviso físico va en `onChange` y no en la tarea: vibrar y sonar es
        // trabajo de interfaz y tiene que salir en el hilo principal, en el
        // mismo instante en que aparece el color.
        .onChange(of: state.flash?.id) { _, newId in
            guard let flash = viewModel.state.flash, flash.id == newId else { return }
            feedback.soundEnabled = viewModel.state.sound
            feedback.play(flash.verdict)
        }
        .task(id: state.flash?.id) {
            guard let flash = viewModel.state.flash else { return }
            await viewModel.autoDismissFlash(id: flash.id)
        }
        .sheet(isPresented: $manualOpen) {
            ManualCaptureSheet { code in
                manualOpen = false
                viewModel.submitManual(code)
            } onCancel: {
                manualOpen = false
            }
        }
    }

    // MARK: Cabecera

    private var contextBar: some View {
        Button(action: onOpenSettings) {
            HStack(spacing: EbtDimens.gapSmall) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(state.zoneName ?? (state.zoneRequired ? "Sin zona elegida" : "Todo el recinto"))
                        .font(.body)
                        .foregroundStyle(EbtColors.paper)
                        .lineLimit(1)
                    Text(state.station.isEmpty ? "Sin estación · toca para nombrarla" : state.station)
                        .font(.caption)
                        .foregroundStyle(EbtColors.muted)
                        .lineLimit(1)
                }
                Spacer(minLength: EbtDimens.gapSmall)
                EbtChip(
                    accessDirectionLabel(state.direction),
                    tone: state.isExit ? .info : .success
                )
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Ajustes de la puerta")
    }

    // MARK: Cámara y estados

    @ViewBuilder
    private var cameraArea: some View {
        if state.loading {
            EbtLoading("Preparando la puerta…")
        } else if state.forbidden {
            EbtForbidden("el control de acceso de este evento")
        } else if let error = state.error {
            EbtError(error) { Task { await viewModel.reload() } }
        } else if permission != .authorized {
            cameraPermissionBlock
        } else if state.needsZone {
            ZonePicker(
                zones: state.zones,
                selected: state.zoneId,
                title: "Elige la zona de esta puerta",
                message: "Así contamos a la gente que entra por cada puerta.",
                onPick: { viewModel.setZone($0) }
            )
        } else if let cameraError {
            EbtError(cameraError) { self.cameraError = nil }
        } else {
            liveCamera
        }
    }

    private var liveCamera: some View {
        ZStack {
            QrCameraView(
                isActive: state.canScan && !state.submitting && state.flash == nil,
                torch: state.torch,
                onCode: { viewModel.onCode($0) },
                onError: { cameraError = $0 }
            )
            .ignoresSafeArea(edges: .horizontal)

            reticle

            if state.submitting {
                VStack {
                    ProgressView()
                        .progressViewStyle(.linear)
                        .tint(EbtColors.silver)
                    Spacer()
                }
            }

            if state.zonesOffline {
                VStack {
                    Spacer()
                    offlineZonesNote
                        .padding(EbtDimens.gutter)
                }
            }
        }
        .keepScreenOn()
    }

    /// Marco de puntería: dice dónde poner el código sin tapar la imagen.
    private var reticle: some View {
        RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous)
            .stroke(Color.white, lineWidth: 2)
            .frame(width: 232, height: 232)
            .allowsHitTesting(false)
    }

    private var offlineZonesNote: some View {
        EbtCard(padding: 12) {
            Text("Sin red al abrir la puerta")
                .font(.headline)
                .foregroundStyle(EbtColors.paper)
            Text("No se pudo leer la lista de zonas. Puedes seguir escaneando: cada lectura se guarda y se envía sola.")
                .font(.caption)
                .foregroundStyle(EbtColors.muted)
            EbtSecondaryButton("Reintentar") { Task { await viewModel.reload() } }
                .padding(.top, 4)
        }
    }

    private var cameraPermissionBlock: some View {
        ScrollView {
            EbtCard {
                Text("La cámara es la puerta")
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                Text("ExperienceBT usa la cámara solo para leer el código del boleto en esta pantalla. No graba ni guarda imágenes.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                    .padding(.top, 2)
                if permission == .notDetermined {
                    EbtPrimaryButton("Permitir cámara") {
                        Task {
                            _ = await CameraPermission.request()
                            permission = CameraPermission.status
                        }
                    }
                    .padding(.top, EbtDimens.gap)
                }
                EbtSecondaryButton("Abrir ajustes de la app") {
                    CameraPermission.openSettings()
                }
                .padding(.top, EbtDimens.gapSmall)
                Text("Si ya la negaste antes, iOS no vuelve a preguntar: se activa desde Ajustes › ExperienceBT › Cámara.")
                    .font(.caption2)
                    .foregroundStyle(EbtColors.faint)
                    .padding(.top, EbtDimens.gapSmall)
            }
            .padding(EbtDimens.gutter)
        }
    }

    // MARK: Controles

    private var controls: some View {
        VStack(spacing: EbtDimens.gapSmall) {
            HStack(spacing: EbtDimens.gapSmall) {
                if state.isExit {
                    EbtSecondaryButton("Entrada") { viewModel.setDirection(AccessDirection.entry) }
                    EbtSelectedButton("Salida") { viewModel.setDirection(AccessDirection.exit) }
                } else {
                    EbtSelectedButton("Entrada") { viewModel.setDirection(AccessDirection.entry) }
                    EbtSecondaryButton("Salida") { viewModel.setDirection(AccessDirection.exit) }
                }
            }
            HStack(spacing: EbtDimens.gapSmall) {
                EbtSecondaryButton("Capturar código", isEnabled: state.canScan) {
                    manualOpen = true
                }
                Button {
                    viewModel.toggleTorch()
                } label: {
                    Image(systemName: state.torch ? "flashlight.on.fill" : "flashlight.off.fill")
                        .font(.system(size: 20))
                        .foregroundStyle(state.torch ? EbtColors.silver : EbtColors.muted)
                        .frame(width: EbtDimens.touch, height: EbtDimens.touch)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(state.torch ? "Apagar linterna" : "Encender linterna")
            }
        }
        .padding(EbtDimens.gutter)
    }

    private var counterStrip: some View {
        HStack(spacing: 0) {
            counter("Admitidos", state.counters.admitted, .success)
            counter("Denegados", state.counters.denied, .danger)
            counter("Duplicados", state.counters.duplicates, .neutral)
            counter("En cola", state.counters.queued, .warning)
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity)
        .background(EbtColors.inkSoft)
    }

    private func counter(_ label: String, _ value: Int, _ tone: EbtTone) -> some View {
        VStack(spacing: 1) {
            Text(String(value))
                .font(.headline)
                .foregroundStyle(tone.fg)
            Text(label)
                .font(.caption2)
                .foregroundStyle(EbtColors.faint)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }

    // MARK: Veredicto

    /// Color primero, letra después: a dos metros y de noche lo único que se
    /// distingue es el color.
    private func flashOverlay(_ flash: ScanFlash) -> some View {
        Button {
            viewModel.dismissFlash()
        } label: {
            VStack(spacing: EbtDimens.gapSmall) {
                Text(flash.verdict.title)
                    .font(.system(size: 34, weight: .bold))
                    .foregroundStyle(EbtColors.ink)
                    .multilineTextAlignment(.center)
                Text(accessDirectionLabel(flash.direction))
                    .font(.headline)
                    .foregroundStyle(EbtColors.ink)
                if let ticket = flash.ticket {
                    if let code = ticket.code {
                        Text(code)
                            .font(.title3.weight(.semibold))
                            .foregroundStyle(EbtColors.ink)
                            .multilineTextAlignment(.center)
                            .padding(.top, EbtDimens.gapSmall)
                    }
                    if let seat = ticket.seatDescription {
                        Text(seat)
                            .font(.subheadline)
                            .foregroundStyle(EbtColors.ink)
                            .multilineTextAlignment(.center)
                    }
                }
                Text(flash.message)
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.ink)
                    .multilineTextAlignment(.center)
                    .padding(.top, EbtDimens.gapSmall)
                if flash.verdict == .offlineQueued {
                    Text("Todavía no está validado: se confirma al volver la red.")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(EbtColors.ink)
                        .multilineTextAlignment(.center)
                }
            }
            .padding(28)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(flash.verdict.tone.fg)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .ignoresSafeArea()
        .accessibilityLabel("\(flash.verdict.title). \(flash.message)")
    }
}

/// Selector de zona. Se usa como bloqueo en Escanear y como ajuste en Ajustes.
struct ZonePicker: View {

    let zones: [ZoneOption]
    let selected: String?
    let title: String
    let message: String
    let onPick: (String) -> Void

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(title)
                        .font(.title3.weight(.bold))
                        .foregroundStyle(EbtColors.paper)
                    Text(message)
                        .font(.subheadline)
                        .foregroundStyle(EbtColors.muted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(EbtDimens.gutter)

                if zones.isEmpty {
                    Text("Este recinto no tiene zonas configuradas.")
                        .font(.caption)
                        .foregroundStyle(EbtColors.muted)
                        .padding(.horizontal, EbtDimens.gutter)
                } else {
                    ForEach(zones) { zone in
                        EbtCard(padding: 0) {
                            EbtRow(
                                title: zone.name,
                                subtitle: zone.capacity.map { "\(EbtFormat.int($0)) lugares" } ?? "Sin límite de lugares",
                                icon: "mod-accesos",
                                action: { onPick(zone.id) },
                                showsChevron: zone.id != selected
                            ) {
                                if zone.id == selected {
                                    EbtChip("Elegida", tone: .success)
                                }
                            }
                        }
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.bottom, EbtDimens.gap)
                    }
                }
            }
            .padding(.bottom, 24)
        }
    }
}

/// Captura manual, para boletos impresos o QR que la cámara no lee.
private struct ManualCaptureSheet: View {

    let onSubmit: (String) -> Void
    let onCancel: () -> Void

    @State private var code = ""
    @FocusState private var focused: Bool

    var body: some View {
        EbtScreen {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                EbtSectionHeader(
                    "Capturar código",
                    subtitle: "Para boletos impresos o QR que no lee la cámara. Escribe el código tal cual aparece."
                )
                EbtTextField(
                    "Código del boleto",
                    text: $code,
                    submitLabel: .go,
                    focused: $focused,
                    onSubmit: submit
                )
                EbtPrimaryButton("Validar", isEnabled: !trimmed.isEmpty, action: submit)
                EbtTextButton("Cancelar", action: onCancel)
                    .frame(maxWidth: .infinity)
                Spacer(minLength: 0)
            }
            .padding(EbtDimens.gutter)
        }
        .onAppear { focused = true }
    }

    private var trimmed: String {
        code.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func submit() {
        guard !trimmed.isEmpty else { return }
        onSubmit(trimmed)
    }
}
