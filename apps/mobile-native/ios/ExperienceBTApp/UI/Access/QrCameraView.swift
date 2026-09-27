import AVFoundation
import SwiftUI
import UIKit

/// Cámara de puerta: vista previa + lectura de códigos en el dispositivo.
///
/// `isActive` no desmonta la cámara, solo deja de reportar lecturas: apagar y
/// reencender la sesión entre boleto y boleto cuesta cientos de milisegundos y
/// se nota en la fila. Mientras se enseña el veredicto, la cámara sigue viva.
///
/// Se usa `AVCaptureMetadataOutput` y no el lector de VisionKit porque este
/// último exige chip A12 en adelante; en la puerta hay teléfonos viejos de
/// repuesto y quedarse sin escáner a mitad de un evento no es una opción. El
/// texto del código va CRUDO a quien lo pide: no se recorta, no se reinterpreta.
struct QrCameraView: UIViewControllerRepresentable {

    let isActive: Bool
    let torch: Bool
    let onCode: (String) -> Void
    let onError: (String) -> Void

    func makeUIViewController(context: Context) -> QrCameraController {
        let controller = QrCameraController()
        controller.onCode = onCode
        controller.onError = onError
        controller.isActive = isActive
        controller.torchOn = torch
        return controller
    }

    func updateUIViewController(_ controller: QrCameraController, context: Context) {
        controller.onCode = onCode
        controller.onError = onError
        controller.isActive = isActive
        controller.torchOn = torch
    }

    static func dismantleUIViewController(_ controller: QrCameraController, coordinator: ()) {
        controller.shutdown()
    }
}

/// Sesión de captura con salida de metadatos.
///
/// Todo lo que toca `AVCaptureSession` va en su propia cola: configurarla o
/// arrancarla en el hilo principal congela la interfaz medio segundo, y eso en
/// puerta se ve como un tirón cada vez que se abre el escáner.
final class QrCameraController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {

    var onCode: ((String) -> Void)?
    var onError: ((String) -> Void)?

    var isActive: Bool = true
    var torchOn: Bool = false {
        didSet {
            guard torchOn != oldValue else { return }
            applyTorch(torchOn)
        }
    }

    private let session = AVCaptureSession()
    private let sessionQueue = DispatchQueue(label: "mx.experiencebt.access.camera")
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private var device: AVCaptureDevice?
    private var configured = false
    private var reportedError = false

    private static let symbologies: [AVMetadataObject.ObjectType] = [.qr, .code128, .pdf417, .aztec, .ean13]

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        layer.frame = view.bounds
        view.layer.addSublayer(layer)
        previewLayer = layer
        sessionQueue.async { [weak self] in self?.configure() }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer?.frame = view.bounds
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        sessionQueue.async { [weak self] in
            guard let self, self.configured, !self.session.isRunning else { return }
            self.session.startRunning()
        }
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        applyTorch(false)
        sessionQueue.async { [weak self] in
            guard let self, self.session.isRunning else { return }
            self.session.stopRunning()
        }
    }

    /// Apaga la linterna y la sesión al desmontar la vista. Sin esto la luz se
    /// queda encendida al salir de la pestaña y el teléfono se calienta toda la
    /// noche.
    func shutdown() {
        applyTorch(false)
        sessionQueue.async { [weak self] in
            guard let self else { return }
            if self.session.isRunning { self.session.stopRunning() }
        }
    }

    // MARK: Configuración

    private func configure() {
        guard !configured else { return }
        session.beginConfiguration()
        session.sessionPreset = .hd1280x720

        guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
              let input = try? AVCaptureDeviceInput(device: camera),
              session.canAddInput(input) else {
            session.commitConfiguration()
            report("No se pudo abrir la cámara. Revisa que ninguna otra app la esté usando.")
            return
        }
        session.addInput(input)
        device = camera

        let output = AVCaptureMetadataOutput()
        guard session.canAddOutput(output) else {
            session.commitConfiguration()
            report("Este dispositivo no puede leer códigos con la cámara trasera.")
            return
        }
        session.addOutput(output)
        output.setMetadataObjectsDelegate(self, queue: DispatchQueue.main)
        // Solo los tipos que emite el producto: QR de la app, Code 128 y PDF417
        // de los boletos impresos. Pedir más formatos ralentiza cada cuadro.
        output.metadataObjectTypes = Self.symbologies.filter {
            output.availableMetadataObjectTypes.contains($0)
        }

        session.commitConfiguration()
        configured = true
        session.startRunning()

        if torchOn { applyTorch(true) }
    }

    private func applyTorch(_ on: Bool) {
        sessionQueue.async { [weak self] in
            guard let device = self?.device, device.hasTorch, device.isTorchAvailable else { return }
            do {
                try device.lockForConfiguration()
                device.torchMode = on ? .on : .off
                device.unlockForConfiguration()
            } catch {
                // Si el sistema no deja tocar la linterna, escanear sigue
                // funcionando: no es motivo para molestar al operador.
            }
        }
    }

    private func report(_ message: String) {
        guard !reportedError else { return }
        reportedError = true
        DispatchQueue.main.async { [weak self] in self?.onError?(message) }
    }

    // MARK: Lecturas

    func metadataOutput(
        _ output: AVCaptureMetadataOutput,
        didOutput metadataObjects: [AVMetadataObject],
        from connection: AVCaptureConnection
    ) {
        guard isActive else { return }
        for object in metadataObjects {
            guard let readable = object as? AVMetadataMachineReadableCodeObject,
                  Self.symbologies.contains(readable.type),
                  let value = readable.stringValue?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !value.isEmpty else { continue }
            onCode?(value)
            return
        }
    }
}

/// La pantalla no se apaga mientras el escáner está montado: una fila de gente
/// esperando a que el operador despierte el teléfono es tiempo perdido en
/// puerta. Se libera al salir de la pestaña.
struct KeepScreenOn: ViewModifier {
    func body(content: Content) -> some View {
        content
            .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
            .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }
}

extension View {
    func keepScreenOn() -> some View { modifier(KeepScreenOn()) }
}
