import AVFoundation
import SwiftUI
import UIKit

/// Permiso de camara, resuelto sin bloquear la interfaz.
enum CameraPermission {

    static var status: AVAuthorizationStatus {
        AVCaptureDevice.authorizationStatus(for: .video)
    }

    /// Pregunta solo si nunca se ha preguntado; despues contesta lo que haya.
    static func request() async -> Bool {
        guard status == .notDetermined else { return status == .authorized }
        return await AVCaptureDevice.requestAccess(for: .video)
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

/// Cámara de puerta: vista previa + lectura de códigos en el dispositivo.
///
/// Reporta TODO lo que lee, muchas veces por segundo; quien la usa decide qué
/// cuenta. `isActive` no desmonta la cámara, solo calla las lecturas mientras
/// hay una hoja encima.
///
/// `mira` es el tamaño del marco que se dibuja al centro: solo se buscan códigos
/// ahí y un poco alrededor. Sin eso se lee el boleto del siguiente en la fila.
///
/// Se usa `AVCaptureMetadataOutput` y no el lector de VisionKit porque este
/// último exige chip A12 en adelante; en la puerta hay teléfonos viejos de
/// repuesto y quedarse sin escáner a mitad de un evento no es una opción. El
/// texto del código va CRUDO a quien lo pide: no se recorta, no se reinterpreta.
struct QrCameraView: UIViewControllerRepresentable {

    let isActive: Bool
    let torch: Bool
    var mira: CGSize?
    let onCode: (String) -> Void
    let onError: (String) -> Void

    func makeUIViewController(context: Context) -> QrCameraController {
        let controller = QrCameraController()
        controller.onCode = onCode
        controller.onError = onError
        controller.isActive = isActive
        controller.torchOn = torch
        controller.mira = mira
        return controller
    }

    func updateUIViewController(_ controller: QrCameraController, context: Context) {
        controller.onCode = onCode
        controller.onError = onError
        controller.isActive = isActive
        controller.torchOn = torch
        controller.mira = mira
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

    var mira: CGSize? {
        didSet { if mira != oldValue { ajustarZona() } }
    }

    private let session = AVCaptureSession()
    private let salida = AVCaptureMetadataOutput()
    private let sessionQueue = DispatchQueue(label: "mx.experiencebt.access.camera")
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private var device: AVCaptureDevice?
    /// Solo la toca la cola de la cámara.
    private var configured = false
    /// Solo la toca el hilo principal: la cámara ya entrega imagen.
    private var lista = false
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
        orientar()
        ajustarZona()
    }

    /// Con el iPad acostado la imagen se endereza; en iPhone siempre va de pie.
    private func orientar() {
        guard lista, let conexion = previewLayer?.connection else { return }
        let angulo: CGFloat
        switch view.window?.windowScene?.interfaceOrientation {
        case .landscapeRight: angulo = 0
        case .landscapeLeft: angulo = 180
        case .portraitUpsideDown: angulo = 270
        default: angulo = 90
        }
        if conexion.isVideoRotationAngleSupported(angulo) { conexion.videoRotationAngle = angulo }
    }

    /// Solo se analiza la zona del marco, con un 40 % de margen: más rápido y sin
    /// leer el código del vecino. La conversión necesita la cámara ya puesta.
    private func ajustarZona() {
        guard lista, let previewLayer, view.bounds.width > 0 else { return }
        var zona = CGRect(x: 0, y: 0, width: 1, height: 1)
        if let mira {
            let ancho = min(mira.width * 1.4, view.bounds.width)
            let alto = min(mira.height * 1.4, view.bounds.height)
            let caja = CGRect(x: view.bounds.midX - ancho / 2, y: view.bounds.midY - alto / 2, width: ancho, height: alto)
            let pedida = previewLayer.metadataOutputRectConverted(fromLayerRect: caja).intersection(zona)
            if !pedida.isNull, pedida.width > 0.05, pedida.height > 0.05 { zona = pedida }
        }
        let final = zona
        sessionQueue.async { [salida] in salida.rectOfInterest = final }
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

        let output = salida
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
        enfocar(camera)
        session.startRunning()
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.lista = true
            self.orientar()
            self.ajustarZona()
            if self.torchOn { self.applyTorch(true) }
        }
    }

    /// Enfoque y exposición continuos al centro, y de cerca: el boleto está a un
    /// palmo, no al fondo de la explanada.
    private func enfocar(_ camera: AVCaptureDevice) {
        guard (try? camera.lockForConfiguration()) != nil else { return }
        defer { camera.unlockForConfiguration() }
        let centro = CGPoint(x: 0.5, y: 0.5)
        if camera.isFocusPointOfInterestSupported { camera.focusPointOfInterest = centro }
        if camera.isFocusModeSupported(.continuousAutoFocus) { camera.focusMode = .continuousAutoFocus }
        if camera.isAutoFocusRangeRestrictionSupported { camera.autoFocusRangeRestriction = .near }
        if camera.isExposurePointOfInterestSupported { camera.exposurePointOfInterest = centro }
        if camera.isExposureModeSupported(.continuousAutoExposure) { camera.exposureMode = .continuousAutoExposure }
        // Los lentes grandes no enfocan a menos de 15 cm: con algo de zoom el
        // código se ve igual de grande sin acercarse tanto.
        if camera.minimumFocusDistance >= 150 {
            camera.videoZoomFactor = min(1.5, camera.activeFormat.videoMaxZoomFactor)
        }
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
