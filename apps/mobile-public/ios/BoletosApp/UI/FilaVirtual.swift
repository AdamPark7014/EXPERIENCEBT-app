import SwiftUI
import UIKit
import UserNotifications

/// Fila virtual a pantalla completa (sin barra inferior): esperando → es tu turno → (vencido).
/// Pantalla encendida mientras espera; al volver a primer plano consulta el lugar de inmediato. En iOS no se promete
/// aviso exacto con la app cerrada: al salir queda uno local para antes del turno estimado.
struct FilaVirtual: View {
    @Environment(Modelo.self) private var modelo
    /// La foto manda: esta pantalla es oscura en los dos temas, como el boleto.
    @Environment(\.paleta) private var tema
    @Environment(\.scenePhase) private var fase
    @Environment(\.accessibilityReduceMotion) private var quieto
    /// El lector de pantalla oye el cambio de lugar como mucho cada 30 s.
    @State private var ultimoAnuncio = Date.distantPast
    @State private var avisos: UNAuthorizationStatus?

    private var p: Paleta { modelo.paleta(de: modelo.hostCompra, oscuro: true) }
    private var esTurno: Bool { if case .turno = modelo.fila { return true }; return false }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                CarteraCirculoBoton(icono: "xmark", etiqueta: "Cerrar la fila", vidrio: true) { modelo.cerrarFila() }
                .accessibilityHint("Conservas tu lugar mientras no venza")
                Spacer()
            }
            .padding(.horizontal, Medida.l).padding(.top, Medida.s)

            GeometryReader { g in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        QueEvento(pr: modelo.presentacion, conFoto: false).padding(.bottom, Medida.xl)
                        contenido
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
                    .columna(480)
                    .frame(minHeight: g.size.height, alignment: .bottom)
                    .animation(Movimiento.corto(quieto), value: modelo.fila)
                }
                .scrollBounceBehavior(.basedOnSize)
            }
            pie
        }
        .background { fondo }
        .environment(\.paleta, p)
        .environment(\.colorScheme, .dark)
        // Con la app en claro, las letras negras de la barra de estado quedarían sobre la foto oscura.
        .statusBarHidden(!tema.oscuro)
        .sensoryFeedback(.success, trigger: esTurno) { _, nuevo in nuevo }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        // Sondeo mientras esté a la vista: cada 5 s ±1 s (15 s tras un 429).
        .task { await modelo.sondearFila() }
        .onChange(of: fase) { _, nueva in
            if nueva == .active { Task { await modelo.filaPrimerPlano() } }
            if nueva == .background { modelo.filaSegundoPlano() }
        }
        .task { avisos = await Avisos.permiso() }
        .onChange(of: modelo.fila) { anterior, nuevo in anunciar(anterior, nuevo) }
        // Es tu turno: vuelve sola a Comprar con la hoja de datos (con lector de pantalla espera el toque).
        // Si el turno vence aquí, se dice.
        .task(id: modelo.fila) {
            guard case let .turno(vence) = modelo.fila else { return }
            if !modelo.filaDemo && !UIAccessibility.isVoiceOverRunning {
                try? await Task.sleep(for: .seconds(2.5))
                if Task.isCancelled { return }
                modelo.irAComprarConTurno()
                return
            }
            let faltan = vence.timeIntervalSinceNow
            guard faltan > 0, !modelo.filaDemo else { return }
            try? await Task.sleep(for: .seconds(faltan))
            if !Task.isCancelled, esTurno { modelo.fila = .vencida }
        }
    }

    private var fondo: some View {
        GeometryReader { g in
            LinearGradient(colors: [p.profundo, .black], startPoint: .top, endPoint: .bottom)
                .overlay(alignment: .top) {
                    if let foto = modelo.presentacion.portada {
                        Color.clear.frame(height: g.size.height * 0.72)
                            .overlay { ImagenCliente(ref: foto, ambiente: true) }
                            .clipped()
                    }
                }
                .overlay {
                    LinearGradient(stops: [
                        .init(color: .black.opacity(0.45), location: 0),
                        .init(color: .black.opacity(0.2), location: 0.25),
                        .init(color: .black.opacity(0.8), location: 0.55),
                        .init(color: .black, location: 0.75),
                    ], startPoint: .top, endPoint: .bottom)
                }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }

    @ViewBuilder private var contenido: some View {
        switch modelo.fila {
        case .fuera, .entrando:
            encabezado("Te estamos formando…")
            ProgressView().controlSize(.large).frame(maxWidth: .infinity).padding(.top, Medida.xxl)
            nota("Hay mucha demanda en la apertura. En unos segundos verás tu lugar.")
        case let .esperando(turno, delante, segundos):
            esperando(turno: turno, delante: delante, segundos: segundos)
        case let .turno(vence):
            turnoListo(vence: vence)
        case .vencida:
            estadoFinal(titulo: "Tu turno venció",
                        texto: "Los turnos duran unos minutos para que todos alcancen a comprar. Vuelve a formarte: es rápido.")
        case let .error(mensaje, sinRed):
            estadoFinal(titulo: sinRed ? "Sin conexión" : "No pudimos formarte", texto: mensaje)
        }
    }

    /// La acción, siempre abajo y al alcance del pulgar.
    @ViewBuilder private var pie: some View {
        switch modelo.fila {
        case .fuera, .entrando, .esperando:
            EmptyView()
        case .turno:
            barra { BotonPrimario(texto: "Apartar mis boletos", icono: "ticket") { modelo.irAComprarConTurno() } }
        case .vencida:
            barra { BotonPrimario(texto: "Volver a formarme", icono: "arrow.clockwise") { Task { await modelo.reformarse() } } }
        case .error:
            barra { BotonPrimario(texto: "Reintentar", icono: "arrow.clockwise") { Task { await modelo.entrarFila() } } }
        }
    }

    private func barra(@ViewBuilder _ boton: () -> some View) -> some View {
        boton().padding(.horizontal, Medida.margen).padding(.vertical, Medida.m).columna(480)
    }

    private func encabezado(_ titulo: String) -> some View {
        Text(titulo).font(Tipo.titulo()).tracking(Tipo.apretado(34)).foregroundStyle(p.texto)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
    }

    private func nota(_ texto: String) -> some View {
        Text(texto).font(Tipo.secundario()).foregroundStyle(p.apagado)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, Medida.xl)
    }

    @ViewBuilder
    private func esperando(turno: Int, delante: Int, segundos: Double?) -> some View {
        let avance = turno > 0 ? min(1, max(0, Double(turno - delante) / Double(turno))) : 0
        encabezado("Estás en la fila")

        VStack(alignment: .leading, spacing: Medida.xs) {
            Text(Self.numero(delante))
                .font(Tipo.dato(64, relativeTo: .largeTitle)).foregroundStyle(p.texto)
                .lineLimit(1).minimumScaleFactor(0.5)
                .contentTransition(.numericText())
                .dynamicTypeSize(...DynamicTypeSize.accessibility1)
            Text(delante == 1 ? "persona delante de ti" : "personas delante de ti")
                .font(Tipo.cuerpo()).foregroundStyle(p.apagado)
        }
        .padding(.top, Medida.l)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(Self.numero(delante)) \(delante == 1 ? "persona" : "personas") delante de ti")

        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(p.superficie2)
                Capsule().fill(p.texto).frame(width: max(8, g.size.width * avance))
            }
        }
        .frame(height: 8)
        .padding(.top, Medida.l)
        .accessibilityHidden(true)

        Grupo {
            FilaGrupo(icono: "hourglass", titulo: "Tiempo estimado", valor: EstadoEnFila.tiempoEstimado(segundos) ?? "Calculando…")
            DivisorFila()
            FilaGrupo(icono: "number", titulo: "Tu turno", valor: Self.numero(turno))
        }
        .padding(.top, Medida.xl)

        nota(avisos == .authorized
            ? "Te pasamos solo cuando sea tu turno. Si sales de la app, te avisamos cuando se acerque."
            : "No cierres la app: te pasamos solo cuando sea tu turno. No hace falta recargar.")
        if avisos == .notDetermined {
            BotonTonal(texto: "Avisarme si salgo de la app", icono: "bell") {
                Task {
                    await Avisos.pedirPermiso()
                    avisos = await Avisos.permiso()
                }
            }
            .padding(.top, Medida.m)
        }
    }

    @ViewBuilder
    private func turnoListo(vence: Date) -> some View {
        encabezado("Es tu turno")
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let faltan = Int(vence.timeIntervalSince(ctx.date).rounded(.down))
            VStack(alignment: .leading, spacing: Medida.xs) {
                Text(Formato.minutosSegundos(faltan)).font(Tipo.dato(64, relativeTo: .largeTitle)).foregroundStyle(p.texto)
                    .monospacedDigit()
                    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                Text("para apartar tus boletos").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
            }
            // La cuenta no es región viva: el lector la lee solo si el comprador llega a ella.
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Tienes \(max(0, faltan) / 60) minutos y \(max(0, faltan) % 60) segundos para apartar tus boletos")
        }
        .padding(.top, Medida.l)
        nota("Tu turno también sirve si cierras esta pantalla: toca «Pagar» en Comprar antes de que venza.")
    }

    @ViewBuilder
    private func estadoFinal(titulo: String, texto: String) -> some View {
        encabezado(titulo)
        Text(texto).font(Tipo.cuerpo()).foregroundStyle(p.apagado)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, Medida.s)
    }

    /// «Es tu turno» se anuncia de inmediato; el cambio de lugar, como mucho cada 30 s.
    private func anunciar(_ anterior: EstadoEnFila, _ nuevo: EstadoEnFila) {
        switch nuevo {
        case let .turno(vence):
            if case .turno = anterior { return }
            let minutos = max(1, Int(vence.timeIntervalSinceNow / 60))
            UIAccessibility.post(notification: .announcement, argument: "Es tu turno. Tienes \(minutos) minutos para apartar.")
        case let .esperando(_, delante, _):
            guard Date.now.timeIntervalSince(ultimoAnuncio) >= 30 else { return }
            ultimoAnuncio = .now
            UIAccessibility.post(notification: .announcement, argument: "\(Self.numero(delante)) personas delante de ti")
        case .vencida:
            UIAccessibility.post(notification: .announcement, argument: "Tu turno venció")
        default:
            break
        }
    }

    private static let formato: NumberFormatter = {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = Locale(identifier: "es_MX")
        return f
    }()

    static func numero(_ n: Int) -> String { formato.string(from: NSNumber(value: n)) ?? String(n) }
}
