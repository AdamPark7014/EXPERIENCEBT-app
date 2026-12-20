import SwiftUI
import UIKit

/// Fila virtual a pantalla completa (sin barra inferior): esperando → es tu turno → (vencido).
/// Pantalla encendida mientras espera; al volver a primer plano consulta el lugar de inmediato. En iOS no se promete
/// aviso con la app cerrada.
struct FilaVirtual: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.scenePhase) private var fase
    @Environment(\.accessibilityReduceMotion) private var quieto
    /// El lector de pantalla oye el cambio de lugar como mucho cada 30 s.
    @State private var ultimoAnuncio = Date.distantPast

    private var esTurno: Bool { if case .turno = modelo.fila { return true }; return false }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button { modelo.cerrarFila() } label: {
                    Image(systemName: "xmark").font(.system(size: 16, weight: .semibold)).foregroundStyle(p.texto)
                        .frame(width: 44, height: 44)
                        .background(Circle().fill(p.superficie2))
                        .frame(width: Medida.toque, height: Medida.toque)
                        .contentShape(Rectangle())
                }
                .buttonStyle(Presionable())
                .accessibilityLabel("Cerrar la fila")
                .accessibilityHint("Conservas tu lugar mientras no venza")
                Spacer()
            }
            .padding(.horizontal, Medida.l).padding(.top, Medida.s)

            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    contenido
                }
                .padding(.horizontal, Medida.margen).padding(.top, Medida.l).padding(.bottom, Medida.xxl)
                .frame(maxWidth: .infinity, alignment: .leading)
                .animation(Movimiento.corto(quieto), value: modelo.fila)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .background(p.fondo.ignoresSafeArea())
        .sensoryFeedback(.success, trigger: esTurno) { _, nuevo in nuevo }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        // Sondeo mientras esté a la vista: cada 5 s ±1 s (15 s tras un 429).
        .task { await modelo.sondearFila() }
        .onChange(of: fase) { _, nueva in
            if nueva == .active { Task { await modelo.consultarFila() } }
        }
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

    @ViewBuilder private var contenido: some View {
        switch modelo.fila {
        case .fuera, .entrando:
            encabezado(etiqueta: "Fila virtual", titulo: "Te estamos formando…")
            ProgressView().controlSize(.large).frame(maxWidth: .infinity).padding(.top, Medida.xxl)
            nota("Hay mucha demanda en la apertura. En unos segundos verás tu lugar.")
        case let .esperando(turno, delante, segundos):
            esperando(turno: turno, delante: delante, segundos: segundos)
        case let .turno(vence):
            turnoListo(vence: vence)
        case .vencida:
            estadoFinal(icono: "clock.badge.xmark", titulo: "Tu turno venció",
                        texto: "Los turnos duran unos minutos para que todos alcancen a comprar. Vuelve a formarte: es rápido.",
                        boton: "Volver a formarme", iconoBoton: "arrow.clockwise") {
                Task { await modelo.reformarse() }
            }
        case let .error(mensaje, sinRed):
            estadoFinal(icono: sinRed ? "wifi.slash" : "exclamationmark.triangle",
                        titulo: sinRed ? "Sin conexión" : "No pudimos formarte",
                        texto: mensaje, boton: "Reintentar", iconoBoton: "arrow.clockwise") {
                Task { await modelo.entrarFila() }
            }
        }
    }

    private func encabezado(etiqueta: String, titulo: String) -> some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            Etiqueta(texto: etiqueta)
            Text(titulo).font(Tipo.titulo()).tracking(Tipo.apretado(34)).foregroundStyle(p.texto)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
        }
    }

    private func nota(_ texto: String) -> some View {
        Text(texto).font(Tipo.secundario()).foregroundStyle(p.apagado)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, Medida.xl)
    }

    @ViewBuilder
    private func esperando(turno: Int, delante: Int, segundos: Double?) -> some View {
        let avance = turno > 0 ? min(1, max(0, Double(turno - delante) / Double(turno))) : 0
        encabezado(etiqueta: "Fila virtual", titulo: "Estás en la fila")

        VStack(alignment: .leading, spacing: Medida.xs) {
            Text(Self.numero(delante))
                .font(Tipo.dato(56, relativeTo: .largeTitle)).foregroundStyle(p.texto)
                .lineLimit(1).minimumScaleFactor(0.5)
                .contentTransition(.numericText())
                .dynamicTypeSize(...DynamicTypeSize.accessibility1)
            Text(delante == 1 ? "persona delante de ti" : "personas delante de ti")
                .font(Tipo.cuerpo()).foregroundStyle(p.apagado)
        }
        .padding(.top, Medida.xl)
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

        nota("No cierres la app: te pasamos solo cuando sea tu turno. No hace falta recargar.")
    }

    @ViewBuilder
    private func turnoListo(vence: Date) -> some View {
        Image(systemName: "checkmark.circle.fill").font(.system(size: 34, weight: .semibold)).foregroundStyle(p.exito)
            .frame(width: 72, height: 72).background(Circle().fill(p.superficie2))
            .accessibilityHidden(true)
        encabezado(etiqueta: "Fila virtual", titulo: "Es tu turno").padding(.top, Medida.xl)
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let faltan = Int(vence.timeIntervalSince(ctx.date).rounded(.down))
            VStack(alignment: .leading, spacing: Medida.xs) {
                Text("Tienes").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                Text(Formato.minutosSegundos(faltan)).font(Tipo.dato(48, relativeTo: .largeTitle)).foregroundStyle(p.texto)
                    .monospacedDigit()
                    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                Text("para apartar tus boletos").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
            }
            // La cuenta no es región viva: el lector la lee solo si el comprador llega a ella.
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Tienes \(max(0, faltan) / 60) minutos y \(max(0, faltan) % 60) segundos para apartar tus boletos")
        }
        .padding(.top, Medida.l)
        BotonPrimario(texto: "Apartar mis boletos", icono: "ticket") { modelo.irAComprarConTurno() }
            .padding(.top, Medida.xl)
        nota("Tu turno también sirve si cierras esta pantalla: toca «Pagar» en Comprar antes de que venza.")
    }

    @ViewBuilder
    private func estadoFinal(icono: String, titulo: String, texto: String, boton: String, iconoBoton: String,
                             accion: @escaping () -> Void) -> some View {
        Image(systemName: icono).font(.system(size: 28, weight: .semibold)).foregroundStyle(p.texto)
            .frame(width: 72, height: 72).background(Circle().fill(p.superficie2))
            .accessibilityHidden(true)
        encabezado(etiqueta: "Fila virtual", titulo: titulo).padding(.top, Medida.xl)
        Text(texto).font(Tipo.cuerpo()).foregroundStyle(p.apagado)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, Medida.s)
        BotonPrimario(texto: boton, icono: iconoBoton, accion: accion).padding(.top, Medida.xl)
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
