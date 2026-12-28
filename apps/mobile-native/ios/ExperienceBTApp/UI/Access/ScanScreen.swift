import AVFoundation
import SwiftUI

/// La pantalla que se mira toda la noche: la cámara completa y, encima, solo lo
/// que hace falta para decidir si alguien pasa.
///
///  - Lee sin parar. El veredicto no detiene nada: el siguiente código distinto
///    lo reemplaza (ver `LecturaContinua`).
///  - Color, vibración y sonido dicen el resultado sin leer.
///  - Entrada va en blanco y Salida en azul, con flecha y con su nombre: no se
///    pueden confundir.
///  - Sin red no se bloquea nada: se guarda con su clave y se avisa en ámbar.
struct ScanScreen: View {

    @ObservedObject var viewModel: AccessViewModel
    let aforo: AforoViewModel
    let eventId: String
    let organizationId: String?
    let canReadReports: Bool
    let onBack: () -> Void
    /// Lleva a otra ruta de `AccessRoutes`.
    let onOpen: (String) -> Void
    /// Se entró a teclear un código, no a leerlo.
    var teclear = false

    private enum Hoja: String, Identifiable {
        case puerta, teclear
        var id: String { rawValue }
    }

    @Environment(\.ancho) private var ancho
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @ObservedObject private var sync = SyncStatusBus.shared
    @State private var feedback = ScanFeedback()
    @State private var cameraError: String?
    @State private var hoja: Hoja?
    @State private var yaPregunto = false
    @State private var permission: AVAuthorizationStatus = CameraPermission.status

    private var state: AccessUiState { viewModel.state }
    /// En iPad la cámara empieza bajo la barra de estado: la hora cruza del menú claro a la imagen y no se leía.
    private var orillas: Edge.Set { ancho.grande ? [.bottom, .horizontal] : .all }

    var body: some View {
        ZStack {
            fondo
            if let flash = state.flash { MarcoDeVeredicto(verdict: flash.verdict, orillas: orillas) }
            VStack(spacing: EbtDimens.gapSmall) {
                arriba
                avisoDeRed
                Spacer(minLength: 0)
                if let flash = state.flash {
                    TarjetaDeVeredicto(flash: flash) { viewModel.dismissFlash() }
                        .transition(.opacity)
                } else {
                    indicacion
                }
                if puedeOperar {
                    PanelDePuerta(
                        aforo: aforo,
                        eventId: eventId,
                        organizationId: organizationId,
                        canReadReports: canReadReports,
                        zona: state.zoneId,
                        contadores: state.counters,
                        ultima: state.history.first,
                        puedeTeclear: state.canScan,
                        onAforo: { onOpen(AccessRoutes.aforo) },
                        onTeclear: { hoja = .teclear },
                        onHistorial: { onOpen(AccessRoutes.activity) }
                    )
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, EbtDimens.gapSmall)
            .frame(maxWidth: 620)
            .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        }
        .animation(sinMovimiento ? nil : .easeOut(duration: 0.15), value: state.flash)
        .environment(\.colorScheme, .dark)
        .preferredColorScheme(ancho.grande ? nil : .dark)
        .task {
            feedback.prepare()
            if permission == .notDetermined {
                _ = await CameraPermission.request()
                permission = CameraPermission.status
            }
        }
        .task(id: state.loading) {
            // Hay varias puertas y nadie ha dicho cuál es esta: se pregunta una vez.
            guard !state.loading, !yaPregunto else { return }
            guard state.pideZona || (teclear && state.canScan) else { return }
            yaPregunto = true
            hoja = state.pideZona ? .puerta : .teclear
        }
        // El aviso físico sale en el mismo instante en que aparece el color.
        .onChange(of: state.flash?.id) { _, _ in
            guard let flash = viewModel.state.flash else { return }
            feedback.soundEnabled = viewModel.state.sound
            feedback.play(flash.verdict)
            AccessibilityNotification.Announcement("\(flash.verdict.title). \(flash.detalle ?? "")").post()
        }
        .task(id: state.flash?.id) {
            guard let flash = viewModel.state.flash else { return }
            await viewModel.autoDismissFlash(id: flash.id)
        }
        .sheet(item: $hoja) { cual in
            switch cual {
            case .puerta:
                HojaDePuerta(viewModel: viewModel) {
                    hoja = nil
                } onAjustes: {
                    hoja = nil
                    onOpen(AccessRoutes.settings)
                }
            case .teclear:
                ManualCaptureSheet { code in
                    hoja = nil
                    viewModel.submitManual(code)
                } onCancel: {
                    hoja = nil
                }
            }
        }
    }

    private var puedeOperar: Bool { !state.loading && !state.forbidden && state.error == nil }

    // MARK: Cámara y estados

    @ViewBuilder
    private var fondo: some View {
        Color(ebtHex: 0x07080A).ignoresSafeArea(edges: orillas)
        if state.loading {
            EbtLoading("Preparando la puerta…")
        } else if state.forbidden {
            EbtForbidden("el control de acceso de este evento")
        } else if let error = state.error {
            EbtError(error) { Task { await viewModel.reload() } }
        } else if permission != .authorized {
            sinPermiso
        } else if let cameraError {
            EbtError(cameraError) { self.cameraError = nil }
        } else {
            camara
        }
    }

    private var camara: some View {
        GeometryReader { geo in
            let lado = min(geo.size.width * 0.66, 320)
            ZStack {
                QrCameraView(
                    isActive: state.canScan && hoja == nil,
                    torch: state.torch,
                    mira: CGSize(width: lado, height: lado),
                    onCode: { viewModel.onCode($0) },
                    onError: { cameraError = $0 }
                )
                Esquinas()
                    .stroke(colorDeMira, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
                    .frame(width: lado, height: lado)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .ignoresSafeArea(edges: orillas)
        .keepScreenOn()
    }

    private var colorDeMira: Color {
        if let flash = state.flash { return flash.verdict.marco }
        return state.isExit ? Color(ebtHex: 0x7FB0FF) : .white
    }

    private var sinPermiso: some View {
        VStack(spacing: EbtDimens.gap) {
            Text("Falta el permiso de la cámara")
                .font(.headline)
                .foregroundStyle(EbtColors.paper)
            Text("Solo se usa para leer el código del boleto. No graba ni guarda imágenes.")
                .font(.footnote)
                .foregroundStyle(EbtColors.muted)
                .multilineTextAlignment(.center)
            if permission == .notDetermined {
                EbtPrimaryButton("Permitir cámara") {
                    Task {
                        _ = await CameraPermission.request()
                        permission = CameraPermission.status
                    }
                }
            } else {
                EbtSecondaryButton("Abrir Ajustes del iPhone") { CameraPermission.openSettings() }
            }
        }
        .frame(maxWidth: 420)
        .padding(32)
    }

    // MARK: Arriba

    private var arriba: some View {
        HStack(spacing: 0) {
            circulo("chevron.left", etiqueta: "Volver", accion: onBack)
            Spacer(minLength: 6)
            if puedeOperar { pastilla }
            Spacer(minLength: 6)
            if puedeOperar {
                circulo(
                    state.torch ? "bolt.fill" : "bolt.slash",
                    etiqueta: state.torch ? "Apagar linterna" : "Encender linterna",
                    encendido: state.torch
                ) { viewModel.toggleTorch() }
            } else {
                Color.clear.frame(width: EbtDimens.touch, height: EbtDimens.touch)
            }
        }
    }

    private func circulo(_ icono: String, etiqueta: String, encendido: Bool = false, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: icono)
                .font(.system(size: 19, weight: .semibold))
                .foregroundStyle(encendido ? Color.black : Color.white)
                .frame(width: EbtDimens.touch, height: EbtDimens.touch)
                .background(encendido ? Color.white : Color.black.opacity(0.62), in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(etiqueta)
    }

    /// Qué puerta es y en qué sentido se cuenta. Abre la hoja para cambiarlo.
    private var pastilla: some View {
        Button { hoja = .puerta } label: {
            HStack(spacing: 6) {
                if state.isExit {
                    Image(systemName: "arrow.left").accessibilityHidden(true)
                } else {
                    Circle()
                        .fill(state.needsZone ? EbtColors.warning : Color(ebtHex: 0x34D399))
                        .frame(width: 8, height: 8)
                }
                // Si no cabe en un renglón, el sentido baja: nunca se corta.
                ViewThatFits(in: .horizontal) {
                    Text("\(state.puerta) · \(accessDirectionLabel(state.direction))").lineLimit(1).fixedSize()
                    VStack(alignment: .leading, spacing: 0) {
                        Text(state.puerta).lineLimit(1)
                        Text(accessDirectionLabel(state.direction)).fixedSize()
                    }
                }
                Image(systemName: "chevron.down")
                    .font(.footnote.weight(.bold))
                    .accessibilityHidden(true)
            }
            .font(.subheadline.weight(.bold))
            .foregroundStyle(.white)
            .padding(.horizontal, 14)
            .padding(.vertical, 4)
            .frame(minHeight: EbtDimens.touch)
            .background(state.isExit ? Color(ebtHex: 0x1D4ED8) : Color.black.opacity(0.62), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Puerta: \(state.puerta), \(accessDirectionLabel(state.direction))")
        .accessibilityHint("Cambia la zona o el sentido")
    }

    /// Solo sale si hay algo que atender. Al tocarlo se reenvía lo guardado.
    @ViewBuilder
    private var avisoDeRed: some View {
        if puedeOperar, let aviso = accessSyncBar(sync.status) {
            Button { ScanQueueSync.shared.requestSync() } label: {
                HStack(spacing: 6) {
                    EbtStatusDot(aviso.tone)
                    Text(aviso.text).font(.footnote.weight(.semibold))
                }
                .foregroundStyle(aviso.tone.fg)
                .padding(.horizontal, 14)
                .frame(minHeight: 36)
                .background(Color.black.opacity(0.78), in: Capsule())
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: Abajo

    @ViewBuilder
    private var indicacion: some View {
        if !puedeOperar {
            EmptyView()
        } else if state.needsZone {
            EbtPrimaryButton("Elegir la zona de esta puerta") { hoja = .puerta }
        } else if state.submitting {
            HStack(spacing: EbtDimens.gapSmall) {
                ProgressView().tint(.white)
                Text(state.enEspera > 0 ? "Validando… · \(state.enEspera) en espera" : "Validando…")
            }
            .modifier(Letrero())
        } else if permission == .authorized && cameraError == nil {
            Text(state.isExit ? "Salida: apunta al código de quien se va." : "Apunta al código. Se lee solo.")
                .modifier(Letrero())
        }
    }
}

private struct Letrero: ViewModifier {
    func body(content: Content) -> some View {
        content
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(.white)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 14)
            .padding(.vertical, 9)
            .background(Color.black.opacity(0.55), in: Capsule())
    }
}

/// Las cuatro esquinas de la mira.
private struct Esquinas: Shape {
    func path(in r: CGRect) -> Path {
        let largo = r.width * 0.2
        let radio: CGFloat = 22
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.minY + largo))
        p.addArc(tangent1End: CGPoint(x: r.minX, y: r.minY), tangent2End: CGPoint(x: r.minX + largo, y: r.minY), radius: radio)
        p.addLine(to: CGPoint(x: r.minX + largo, y: r.minY))
        p.move(to: CGPoint(x: r.maxX - largo, y: r.minY))
        p.addArc(tangent1End: CGPoint(x: r.maxX, y: r.minY), tangent2End: CGPoint(x: r.maxX, y: r.minY + largo), radius: radio)
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY + largo))
        p.move(to: CGPoint(x: r.maxX, y: r.maxY - largo))
        p.addArc(tangent1End: CGPoint(x: r.maxX, y: r.maxY), tangent2End: CGPoint(x: r.maxX - largo, y: r.maxY), radius: radio)
        p.addLine(to: CGPoint(x: r.maxX - largo, y: r.maxY))
        p.move(to: CGPoint(x: r.minX + largo, y: r.maxY))
        p.addArc(tangent1End: CGPoint(x: r.minX, y: r.maxY), tangent2End: CGPoint(x: r.minX, y: r.maxY - largo), radius: radio)
        p.addLine(to: CGPoint(x: r.minX, y: r.maxY - largo))
        return p
    }
}

// MARK: - Veredicto

private extension ScanVerdict {
    /// Fondo de la tarjeta; el texto va en blanco.
    var fondo: Color {
        switch self {
        case .admitted: return Color(ebtHex: 0x0F7A43)
        case .exited: return Color(ebtHex: 0x1D4ED8)
        case .offlineQueued, .tooEarly: return Color(ebtHex: 0x8A5A00)
        default: return Color(ebtHex: 0xB42318)
        }
    }

    /// Marco de la pantalla y mira: más vivos, para verse de reojo.
    var marco: Color {
        switch self {
        case .admitted: return Color(ebtHex: 0x34D399)
        case .exited: return Color(ebtHex: 0x7FB0FF)
        case .offlineQueued, .tooEarly: return Color(ebtHex: 0xFBBF24)
        default: return Color(ebtHex: 0xFF4D42)
        }
    }

    var icono: String {
        switch self {
        case .admitted: return "checkmark"
        case .exited: return "arrow.left"
        case .tooEarly: return "clock"
        case .offlineQueued: return "clock.arrow.circlepath"
        default: return "xmark"
        }
    }
}

private extension ScanFlash {
    /// Al que pasa, su lugar; al que no, por qué no.
    var detalle: String? {
        switch verdict {
        case .admitted, .exited: return ticket?.seatDescription ?? ticket?.code
        case .offlineQueued: return "Se confirma al volver la red."
        default: return message
        }
    }
}

/// El color rodea toda la pantalla. En un rechazo además la tiñe: no se puede
/// confundir con un pase.
private struct MarcoDeVeredicto: View {
    let verdict: ScanVerdict
    let orillas: Edge.Set

    var body: some View {
        ZStack {
            if !verdict.pasa { Color(ebtHex: 0xB42318).opacity(0.42) }
            RoundedRectangle(cornerRadius: 46, style: .continuous)
                .strokeBorder(verdict.marco, lineWidth: 10)
        }
        .ignoresSafeArea(edges: orillas)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

private struct TarjetaDeVeredicto: View {
    let flash: ScanFlash
    let onCerrar: () -> Void

    var body: some View {
        Button(action: onCerrar) {
            HStack(spacing: 14) {
                Image(systemName: flash.verdict.icono)
                    .font(.system(size: 26, weight: .heavy))
                    .foregroundStyle(flash.verdict.fondo)
                    .frame(width: 54, height: 54)
                    .background(Color.white, in: Circle())
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(flash.verdict.title)
                        .font(EbtTipo.pantalla)
                        .lineLimit(2)
                        .minimumScaleFactor(0.7)
                    if let detalle = flash.detalle, !detalle.isEmpty {
                        Text(detalle).font(.body.weight(.semibold))
                    }
                }
                .foregroundStyle(.white)
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(EbtDimens.gutter)
            .background(flash.verdict.fondo, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Toca para quitar el aviso")
    }
}

// MARK: - Panel de abajo

/// Cuánta gente hay dentro, teclear un código e historial. Se refresca solo y
/// en su propia vista: la cámara no se entera.
private struct PanelDePuerta: View {
    @ObservedObject var aforo: AforoViewModel
    let eventId: String
    let organizationId: String?
    let canReadReports: Bool
    let zona: String?
    let contadores: ScanCounters
    let ultima: ScanEntry?
    let puedeTeclear: Bool
    let onAforo: () -> Void
    let onTeclear: () -> Void
    let onHistorial: () -> Void

    /// Con zona elegida, la gente de esa zona; si no, la del recinto.
    private var dentro: (cuantos: Int, lugares: Int)? {
        guard let data = aforo.state.data else { return nil }
        if let zona, let fila = data.zones.first(where: { $0.zoneId == zona }) {
            return fila.inside.map { ($0, fila.capacity ?? 0) }
        }
        return data.insideNow.map { ($0, data.zones.reduce(0) { $0 + ($1.capacity ?? 0) }) }
    }

    private var texto: (cifra: String, detalle: String) {
        guard let dentro else {
            return ("\(EbtFormat.int(contadores.admitted)) pasaron", "\(EbtFormat.int(contadores.denied)) rechazos en este turno")
        }
        let cifra = "\(EbtFormat.int(dentro.cuantos)) dentro"
        guard dentro.lugares > 0 else { return (cifra, "\(EbtFormat.int(contadores.denied)) rechazos en este turno") }
        let parte = EbtFormat.percent(Double(dentro.cuantos) / Double(dentro.lugares))
        return (cifra, "\(parte) de \(EbtFormat.int(dentro.lugares))")
    }

    var body: some View {
        HStack(spacing: 10) {
            Button(action: onAforo) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(texto.cifra)
                        .font(EbtTipo.cifra)
                        .foregroundStyle(.white)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .contentTransition(.numericText())
                    Text(texto.detalle)
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity, minHeight: EbtDimens.touch, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .combine)
            .accessibilityHint("Abre el aforo")
            .accessibilityIdentifier("puerta-aforo")
            boton("keyboard", "Teclear código", onTeclear).disabled(!puedeTeclear).opacity(puedeTeclear ? 1 : 0.4)
            boton("list.bullet", "Lecturas del turno", onHistorial)
        }
        .padding(.leading, 18)
        .padding(.trailing, 12)
        .padding(.vertical, 12)
        .background(Color(ebtHex: 0x111317, opacity: 0.94), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        .task(id: eventId) {
            guard canReadReports else { return }
            await aforo.bind(eventId: eventId, organizationId: organizationId)
            // De regreso de otra pantalla: se ve lo último y se actualiza detrás.
            if let leido = aforo.state.updatedAt, Date().timeIntervalSince(leido) > 10 { await aforo.load(silent: true) }
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 30_000_000_000)
                guard !Task.isCancelled else { return }
                await aforo.load(silent: true)
            }
        }
        .onChange(of: ultima?.id) { _, _ in
            guard let ultima else { return }
            if ultima.verdict == .admitted { aforo.sumar(1, zona: zona) }
            if ultima.verdict == .exited { aforo.sumar(-1, zona: zona) }
        }
    }

    private func boton(_ icono: String, _ etiqueta: String, _ accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: icono)
                .font(.system(size: 20, weight: .medium))
                .foregroundStyle(.white)
                .frame(width: 52, height: 52)
                .background(Color.white.opacity(0.12), in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(etiqueta)
    }
}

// MARK: - Hojas

/// Qué puerta es y en qué sentido se cuenta. Se recuerda por evento.
private struct HojaDePuerta: View {
    @ObservedObject var viewModel: AccessViewModel
    let onCerrar: () -> Void
    let onAjustes: () -> Void

    private var state: AccessUiState { viewModel.state }

    var body: some View {
        EbtScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Text("¿Qué cuentas aquí?")
                        .font(EbtTipo.cifra)
                        .foregroundStyle(EbtColors.paper)
                        .accessibilityAddTraits(.isHeader)
                    HStack(spacing: 10) {
                        sentido("Entrada", "arrow.right", AccessDirection.entry)
                        sentido("Salida", "arrow.left", AccessDirection.exit)
                    }
                    .padding(.top, 14)

                    if state.zonesOffline {
                        aviso("Sin red no se pudo leer la lista de zonas. Puedes seguir escaneando.")
                    } else if !state.zones.isEmpty {
                        Text("Zona de esta puerta")
                            .font(.headline)
                            .foregroundStyle(EbtColors.paper)
                            .padding(.top, 24)
                            .padding(.bottom, 4)
                        ForEach(state.zones) { zona in
                            fila(zona.name, zona.capacity.map { "\(EbtFormat.int($0)) lugares" }, elegida: zona.id == state.zoneId) {
                                elegir(zona.id)
                            }
                            EbtDivider()
                        }
                        if !state.zoneRequired {
                            fila("Todo el recinto", nil, elegida: state.zonaElegida && state.zoneId == nil) { elegir(nil) }
                            EbtDivider()
                        }
                    }

                    HStack {
                        EbtTextButton("Ajustes de la puerta", action: onAjustes)
                        Spacer()
                        EbtTextButton("Actualizar zonas") { Task { await viewModel.reload() } }
                    }
                    .padding(.top, 10)
                    if !state.needsZone {
                        EbtPrimaryButton("Listo", action: onCerrar)
                            .padding(.top, 10)
                    }
                }
                .padding(20)
                .padding(.top, 8)
            }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .sensoryFeedback(.selection, trigger: state.direction)
    }

    private func elegir(_ id: String?) {
        viewModel.setZone(id)
        onCerrar()
    }

    private func aviso(_ texto: String) -> some View {
        Text(texto)
            .font(.footnote)
            .foregroundStyle(EbtColors.muted)
            .padding(.top, 20)
    }

    private func sentido(_ nombre: String, _ icono: String, _ valor: String) -> some View {
        let elegido = state.direction == valor
        let fondo = valor == AccessDirection.exit ? Color(ebtHex: 0x1D4ED8) : Color(ebtHex: 0x0F7A43)
        return Button { viewModel.setDirection(valor) } label: {
            HStack(spacing: EbtDimens.gapSmall) {
                Image(systemName: icono).accessibilityHidden(true)
                Text(nombre)
            }
            .font(.body.weight(.bold))
            .foregroundStyle(elegido ? Color.white : EbtColors.paper)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(elegido ? fondo : EbtColors.surfaceHigh, in: RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(elegido ? [.isSelected] : [])
    }

    private func fila(_ nombre: String, _ detalle: String?, elegida: Bool, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(nombre)
                        .font(.body.weight(elegida ? .bold : .medium))
                        .foregroundStyle(EbtColors.paper)
                    if let detalle {
                        Text(detalle).font(.footnote).foregroundStyle(EbtColors.muted)
                    }
                }
                Spacer(minLength: EbtDimens.gapSmall)
                if elegida {
                    Image(systemName: "checkmark")
                        .font(.body.weight(.bold))
                        .foregroundStyle(EbtColors.paper)
                }
            }
            .frame(minHeight: 56)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(elegida ? [.isSelected] : [])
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
                EbtSectionHeader("Teclear código", subtitle: "Escríbelo como viene en el boleto.")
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
            .padding(20)
            .padding(.top, 8)
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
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
