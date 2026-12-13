import SwiftUI

/// Píldora metálica: botón principal de ExperienceBT.
struct BotonCromo: View {
    @Environment(\.paleta) private var p
    let texto: String
    var icono: String?
    var habilitado = true
    var cargando = false
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            HStack(spacing: 8) {
                if cargando {
                    ProgressView().tint(p.sobreCromo)
                } else {
                    if let icono { Image(systemName: icono) }
                    Text(texto).font(Tipo.boton())
                }
            }
            .foregroundStyle(habilitado ? p.sobreCromo : p.apagado)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background {
                Capsule().fill(habilitado ? AnyShapeStyle(Cromo.boton) : AnyShapeStyle(p.superficie2))
            }
            .overlay { Capsule().strokeBorder(habilitado ? Color(hex: 0x9AA2AD, alpha: p.oscuro ? 0.35 : 0.6) : p.linea) }
        }
        .buttonStyle(Presionable())
        .disabled(!habilitado || cargando)
        .sensoryFeedback(.impact(weight: .light), trigger: cargando)
    }
}

struct BotonVidrio: View {
    @Environment(\.paleta) private var p
    let texto: String
    var icono: String?
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            HStack(spacing: 8) {
                if let icono { Image(systemName: icono) }
                Text(texto).font(Tipo.boton())
            }
            .foregroundStyle(p.texto)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Capsule().fill(p.superficie))
            .overlay(Capsule().strokeBorder(p.linea))
        }
        .buttonStyle(Presionable())
    }
}

/// Respuesta al tocar: se hunde un poco, como un botón físico.
struct Presionable: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.snappy(duration: 0.18), value: configuration.isPressed)
    }
}

struct Etiqueta: View {
    @Environment(\.paleta) private var p
    let texto: String
    var color: Color?
    var body: some View {
        Text(texto.uppercased()).font(Tipo.etiqueta()).tracking(1.3).foregroundStyle(color ?? p.apagado)
    }
}

struct Pastilla: View {
    @Environment(\.paleta) private var p
    let texto: String
    var icono: String?
    var tinta: Color?

    var body: some View {
        let color: Color = {
            guard let tinta else { return p.texto }
            return p.oscuro ? tinta : tinta.oscurecido(0.55)
        }()
        HStack(spacing: 6) {
            if let icono { Image(systemName: icono).font(.system(size: 13, weight: .semibold)) }
            Text(texto).font(Tipo.nota())
        }
        .foregroundStyle(color)
        .padding(.horizontal, 12).padding(.vertical, 7)
        .background(Capsule().fill(tinta.map { $0.opacity(p.oscuro ? 0.16 : 0.12) } ?? p.superficie2))
    }
}

/// Ícono a color sobre su tinta: identidad por módulo, nunca gris.
struct IconoTinta: View {
    @Environment(\.paleta) private var p
    let sistema: String
    let color: Color
    var lado: CGFloat = 48

    var body: some View {
        Image(systemName: sistema)
            .font(.system(size: lado * 0.42, weight: .medium))
            .foregroundStyle(p.oscuro ? color : color.oscurecido(0.62))
            .frame(width: lado, height: lado)
            .background(RoundedRectangle(cornerRadius: lado * 0.3, style: .continuous).fill(color.opacity(p.oscuro ? 0.18 : 0.14)))
            .accessibilityHidden(true)
    }
}

extension Color {
    /// Oscurece un acento vivo para que pase el contraste sobre claro.
    func oscurecido(_ f: Double) -> Color {
        let ui = UIColor(self)
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        ui.getRed(&r, green: &g, blue: &b, alpha: &a)
        return Color(.sRGB, red: r * f, green: g * f, blue: b * f, opacity: a)
    }
}

struct SelloEbt: View {
    @Environment(\.paleta) private var p
    var body: some View {
        HStack(spacing: 8) {
            Image("ebt_marca").resizable().scaledToFit().frame(width: 18, height: 18)
            Text("Tecnología desarrollada por ExperienceBT").font(Tipo.nota()).foregroundStyle(p.apagado)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 20)
    }
}

struct Tarjeta<Contenido: View>: View {
    @Environment(\.paleta) private var p
    var relleno: CGFloat = 18
    @ViewBuilder let contenido: Contenido
    var body: some View {
        contenido
            .padding(relleno)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(p.superficie))
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(p.linea))
    }
}

/// Forma de boleto: esquinas redondas y dos muescas a la altura de la perforación.
struct FormaBoleto: Shape {
    var radio: CGFloat = 22
    var muesca: CGFloat = 12
    var corteY: CGFloat = 0.62

    func path(in rect: CGRect) -> Path {
        let base = Path(roundedRect: rect, cornerRadius: radio, style: .continuous)
        let y = rect.height * corteY
        var cortes = Path()
        cortes.addEllipse(in: CGRect(x: -muesca, y: y - muesca, width: muesca * 2, height: muesca * 2))
        cortes.addEllipse(in: CGRect(x: rect.width - muesca, y: y - muesca, width: muesca * 2, height: muesca * 2))
        return base.subtracting(cortes)
    }
}

/// Perforación punteada a todo lo ancho.
struct Perforacion: View {
    let color: Color
    var body: some View {
        GeometryReader { g in
            Path { $0.move(to: CGPoint(x: 0, y: 1)); $0.addLine(to: CGPoint(x: g.size.width, y: 1)) }
                .stroke(color, style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [1, 7]))
        }
        .frame(height: 2)
        .accessibilityHidden(true)
    }
}

enum Formato {
    static func pesos(_ monto: Double) -> String {
        let f = NumberFormatter()
        f.numberStyle = .currency
        f.locale = Locale(identifier: "es_MX")
        f.maximumFractionDigits = monto.truncatingRemainder(dividingBy: 1) == 0 ? 0 : 2
        return f.string(from: NSNumber(value: monto)) ?? "$\(Int(monto))"
    }
}
