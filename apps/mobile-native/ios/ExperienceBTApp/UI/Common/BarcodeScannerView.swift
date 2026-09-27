import AVFoundation
import SwiftUI
import Vision
import VisionKit

/// Estado del permiso de camara, resuelto sin bloquear la interfaz.
enum CameraPermission {

    static var status: AVAuthorizationStatus {
        AVCaptureDevice.authorizationStatus(for: .video)
    }

    static func request() async -> Bool {
        switch status {
        case .authorized:
            return true
        case .notDetermined:
            return await AVCaptureDevice.requestAccess(for: .video)
        case .denied, .restricted:
            return false
        @unknown default:
            return false
        }
    }

    /// Abre Ajustes para que el usuario reactive la camara. Es la unica salida
    /// cuando ya la denego: iOS no vuelve a preguntar.
    static func openSettings() {
        Task { @MainActor in
            guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
            UIApplication.shared.open(url)
        }
    }
}

/// Lector de QR y codigos de barras para la puerta.
///
/// Escanea en continuo: en una fila no se puede pedir un toque por boleto. El
/// mismo codigo no se reporta dos veces seguidas dentro de `debounce` segundos,
/// que es lo que evita que un boleto pegado al lector dispare veinte lecturas.
struct BarcodeScannerView: View {

    private let prompt: String
    private let isPaused: Bool
    private let debounce: TimeInterval
    private let onResult: (String) -> Void
    private let onCancel: (() -> Void)?

    @State private var permissionGranted: Bool?

    init(
        prompt: String = "Apunta al código del boleto",
        isPaused: Bool = false,
        debounce: TimeInterval = 1.5,
        onResult: @escaping (String) -> Void,
        onCancel: (() -> Void)? = nil
    ) {
        self.prompt = prompt
        self.isPaused = isPaused
        self.debounce = debounce
        self.onResult = onResult
        self.onCancel = onCancel
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            content
            VStack {
                Spacer()
                Text(prompt)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.paper)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(EbtColors.ink.opacity(0.8))
                    .clipShape(Capsule())
                    .padding(.bottom, 24)
            }
        }
        .task {
            if permissionGranted == nil {
                permissionGranted = await CameraPermission.request()
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        switch permissionGranted {
        case .none:
            EbtLoading("Preparando la cámara…")
        case .some(false):
            EbtEmpty(
                "Sin acceso a la cámara",
                body: "ExperienceBT necesita la cámara para leer los boletos. Actívala en Ajustes y vuelve a entrar.",
                actionLabel: "Abrir Ajustes",
                onAction: { CameraPermission.openSettings() }
            )
        case .some(true):
            if DataScannerViewController.isSupported && DataScannerViewController.isAvailable {
                DataScannerRepresentable(
                    isPaused: isPaused,
                    debounce: debounce,
                    onResult: onResult
                )
            } else {
                EbtEmpty(
                    "Este dispositivo no puede escanear",
                    body: "El lector de códigos necesita un iPhone o iPad con chip A12 o superior. Captura el código a mano desde la pantalla de acceso.",
                    actionLabel: onCancel == nil ? nil : "Cerrar",
                    onAction: onCancel
                )
            }
        }
    }
}

/// Envoltura de `DataScannerViewController`.
///
/// La cámara se para al pausar y se vuelve a arrancar al reanudar: mientras el
/// veredicto de un escaneo está en pantalla no queremos que siga leyendo.
private struct DataScannerRepresentable: UIViewControllerRepresentable {

    let isPaused: Bool
    let debounce: TimeInterval
    let onResult: (String) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let controller = DataScannerViewController(
            recognizedDataTypes: [.barcode(symbologies: [.qr, .aztec, .pdf417, .code128, .ean13])],
            qualityLevel: .balanced,
            recognizesMultipleItems: false,
            isHighFrameRateTrackingEnabled: true,
            isPinchToZoomEnabled: true,
            isGuidanceEnabled: true,
            isHighlightingEnabled: true
        )
        controller.delegate = context.coordinator
        controller.view.backgroundColor = .black
        if !isPaused { try? controller.startScanning() }
        return controller
    }

    func updateUIViewController(_ controller: DataScannerViewController, context: Context) {
        context.coordinator.debounce = debounce
        context.coordinator.onResult = onResult
        if isPaused {
            controller.stopScanning()
        } else if !controller.isScanning {
            try? controller.startScanning()
        }
    }

    func makeCoordinator() -> Coordinator {
        Coordinator(debounce: debounce, onResult: onResult)
    }

    @MainActor
    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        var debounce: TimeInterval
        var onResult: (String) -> Void

        private var lastPayload: String?
        private var lastAt: Date?

        init(debounce: TimeInterval, onResult: @escaping (String) -> Void) {
            self.debounce = debounce
            self.onResult = onResult
        }

        func dataScanner(
            _ dataScanner: DataScannerViewController,
            didAdd addedItems: [RecognizedItem],
            allItems: [RecognizedItem]
        ) {
            for item in addedItems {
                guard case .barcode(let barcode) = item,
                      let raw = barcode.payloadStringValue?.trimmingCharacters(in: .whitespacesAndNewlines),
                      !raw.isEmpty else { continue }
                report(raw)
                return
            }
        }

        func dataScanner(_ dataScanner: DataScannerViewController, didTapOn item: RecognizedItem) {
            guard case .barcode(let barcode) = item,
                  let raw = barcode.payloadStringValue?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !raw.isEmpty else { return }
            report(raw)
        }

        private func report(_ payload: String) {
            let now = Date()
            if payload == lastPayload, let lastAt, now.timeIntervalSince(lastAt) < debounce { return }
            lastPayload = payload
            lastAt = now
            onResult(payload)
        }
    }
}
