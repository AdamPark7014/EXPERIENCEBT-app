import SwiftUI

/// La entrada de quien cuida una puerta: la cámara primero, y cuánta gente hay. Espejo de `AccessInicioScreen.kt`.
struct AccessInicioScreen: View {

    @ObservedObject var viewModel: AccessViewModel
    @ObservedObject var aforo: AforoViewModel
    let evento: EventCard
    let canReadReports: Bool
    let pendientes: Int
    let sinLeer: Int
    /// Lleva a otra ruta de `AccessRoutes`.
    let ir: (String) -> Void
    let onSalir: () -> Void

    private static let accesos = [
        ModuleDef("zona", "Mi zona", "mod-llegar", ""),
        ModuleDef("actividad", "Actividad", "mod-reportes", ""),
        ModuleDef("mensajes", "Mensajes", "mod-chat", ""),
        ModuleDef("teclear", "Teclear código", "mod-accesos", "")
    ]

    private var state: AccessUiState { viewModel.state }

    var body: some View {
        let puerta = state.station.isEmpty ? (state.zoneName ?? "Tu puerta") : state.station
        PantallaConFoto(titulo: puerta, onRefresh: { if canReadReports { await aforo.load(silent: true) } }) {
            PortadaModulos(titulo: puerta, evento: evento, linea: evento.title, onAtras: onSalir)
        } contenido: {
            VStack(spacing: 10) {
                Ficha(
                    "Escanear", state.needsZone ? "Primero elige tu zona" : "Abre la cámara al instante", fondo: .escaner, grande: true, veces: 1.6,
                    onAbrir: { ir(AccessRoutes.scan) }
                ) {
                    Mira()
                        .frame(width: 108, height: 108)
                        .padding(.top, 26)
                        .padding(.trailing, 28)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
                }
                gente
            }
            .padding(.horizontal, EbtDimens.gutter)
            RejillaModulos(modulos: Self.accesos, globos: ["mensajes": sinLeer]) { clave in
                switch clave {
                case "zona": ir(AccessRoutes.settings)
                case "actividad": ir(AccessRoutes.activity)
                case "mensajes": ir(AccessRoutes.mensajes)
                default: ir(AccessRoutes.teclear)
                }
            }
            .padding(.top, 18)
            FilaModulo(icono: "mod-escudo", titulo: "Sin señal también lee", linea: guardadas) { ir(AccessRoutes.activity) }
                .padding(.top, 10)
        }
        .task(id: evento.id) {
            guard canReadReports else { return }
            await aforo.bind(eventId: evento.id, organizationId: evento.organization.id)
            if let leido = aforo.state.updatedAt, Date().timeIntervalSince(leido) > 10 { await aforo.load(silent: true) }
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 30_000_000_000)
                guard !Task.isCancelled else { return }
                await aforo.load(silent: true)
            }
        }
    }

    private var guardadas: String {
        switch pendientes {
        case 0: return "Lo que leas se guarda y se envía solo"
        case 1: return "1 lectura guardada por enviar"
        default: return "\(EbtFormat.int(pendientes)) lecturas guardadas por enviar"
        }
    }

    /// Con zona elegida, la gente de esa zona; si no, la del recinto. Sin ese permiso, lo que lleva este teléfono.
    @ViewBuilder
    private var gente: some View {
        let fila = aforo.state.data?.zones.first { $0.zoneId != nil && $0.zoneId == state.zoneId }
        let dentro = fila?.inside ?? aforo.state.data?.insideNow
        let lugares = fila?.inside != nil ? (fila?.capacity ?? 0) : (aforo.state.data?.zones.reduce(0) { $0 + ($1.capacity ?? 0) } ?? 0)
        let abrir: (() -> Void)? = canReadReports ? { ir(AccessRoutes.aforo) } : nil
        if let dentro, lugares > 0 {
            let lleno = Double(dentro) / Double(lugares)
            Ficha("\(EbtFormat.int(dentro)) dentro", "De \(EbtFormat.int(lugares)) lugares", fondo: .negro, grande: true, veces: 0.86, onAbrir: abrir) {
                AnilloFicha(ratio: lleno, texto: EbtFormat.percent(lleno))
            }
        } else if let dentro {
            Ficha("\(EbtFormat.int(dentro)) dentro", "Sin límite de lugares", fondo: .negro, grande: true, veces: 0.86, onAbrir: abrir)
        } else {
            Ficha(
                "\(EbtFormat.int(state.counters.admitted)) admitidos", "\(EbtFormat.int(state.counters.denied)) rechazos en este turno",
                fondo: .negro, grande: true, veces: 0.86, onAbrir: abrir
            )
        }
    }
}

/// El marco de la cámara, dibujado.
private struct Mira: View {
    var body: some View {
        ZStack {
            Esquinas().stroke(.white, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
            Capsule().fill(Color(ebtHex: 0x5FF0C0)).frame(height: 3).padding(.horizontal, 10)
        }
        .accessibilityHidden(true)
    }

    private struct Esquinas: Shape {
        func path(in rect: CGRect) -> Path {
            let l = rect.width
            let r = l * 0.18
            let brazo = l * 0.32
            var p = Path()
            for dx in [false, true] {
                for dy in [false, true] {
                    func punto(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: dx ? l - x : x, y: dy ? l - y : y) }
                    p.move(to: punto(0, brazo))
                    p.addLine(to: punto(0, r))
                    p.addQuadCurve(to: punto(r, 0), control: punto(0, 0))
                    p.addLine(to: punto(brazo, 0))
                }
            }
            return p
        }
    }
}
