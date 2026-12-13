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
                    Text(texto).font(Tipo.boton()).lineLimit(1).minimumScaleFactor(0.75)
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
                Text(texto).font(Tipo.boton()).lineLimit(1).minimumScaleFactor(0.75)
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
            Text(texto).font(Tipo.nota()).lineLimit(1)
        }
        .fixedSize()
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

/// Encabezado de la app: el boleto de ExperienceBT y su nombre, arriba del Inicio.
struct EncabezadoMarca: View {
    @Environment(\.paleta) private var p
    var body: some View {
        HStack(spacing: 10) {
            Image("ebt_marca").resizable().scaledToFit().frame(width: 36, height: 36)
            VStack(alignment: .leading, spacing: 1) {
                Text("ExperienceBT").font(.custom("Geist", size: 19, relativeTo: .headline).weight(.bold)).foregroundStyle(p.texto)
                Text("Boletos oficiales").font(Tipo.nota()).foregroundStyle(p.apagado)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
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

/// Filo de cromo con un destello que recorre el borde (quieto si el usuario pidió menos movimiento).
struct BordeCromo<S: InsettableShape>: View {
    @Environment(\.accessibilityReduceMotion) private var quieto
    let forma: S
    var grosor: CGFloat = 1.5

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: quieto)) { ctx in
            let giro = quieto ? 35.0 : ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 6) / 6 * 360
            forma.strokeBorder(
                AngularGradient(stops: [
                    .init(color: Color(hex: 0x8E96A1), location: 0),
                    .init(color: .white, location: 0.12),
                    .init(color: Color(hex: 0xB4BBC4), location: 0.3),
                    .init(color: Color(hex: 0x6E7681), location: 0.5),
                    .init(color: Color(hex: 0xF1F4F7), location: 0.68),
                    .init(color: Color(hex: 0x9AA2AD), location: 0.85),
                    .init(color: Color(hex: 0x8E96A1), location: 1),
                ], center: .center, angle: .degrees(giro)),
                lineWidth: grosor
            )
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Píldora de vidrio oscuro para ir sobre fotos.
struct PastillaVidrio: View {
    let texto: String
    var icono: String?
    var body: some View {
        HStack(spacing: 6) {
            if let icono { Image(systemName: icono).font(.system(size: 13, weight: .semibold)) }
            Text(texto).font(Tipo.nota())
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 12).padding(.vertical, 7)
        .background(.ultraThinMaterial, in: Capsule())
        .environment(\.colorScheme, .dark)
        .overlay(Capsule().strokeBorder(.white.opacity(0.18)))
    }
}

extension Pestana {
    var titulo: String { switch self { case .inicio: "Inicio"; case .comprar: "Comprar"; case .cartera: "Mis boletos"; case .info: "Info" } }
    var icono: String { switch self { case .inicio: "sparkles"; case .comprar: "ticket"; case .cartera: "qrcode"; case .info: "map" } }
    /// Color de la sección: marca su título, su pestaña y sus acentos.
    var color: Color {
        switch self {
        case .inicio: Catalogo.rosa
        case .comprar: Catalogo.ambar
        case .cartera: Catalogo.turquesa
        case .info: Catalogo.lavanda
        }
    }
}

struct BarraFlotante: View {
    @Environment(\.paleta) private var p
    @Binding var pestana: Pestana
    let insignia: Int

    var body: some View {
        HStack(spacing: 4) {
            ForEach([Pestana.inicio, .comprar, .cartera, .info], id: \.self) { t in
                let activa = t == pestana
                let tinta = p.oscuro ? t.color : t.color.oscurecido(0.6)
                Button {
                    withAnimation(.snappy(duration: 0.25)) { pestana = t }
                } label: {
                    VStack(spacing: 3) {
                        Image(systemName: activa ? t.icono + (t == .comprar || t == .info ? ".fill" : "") : t.icono)
                            .font(.system(size: 19, weight: activa ? .semibold : .regular))
                            .frame(height: 24)
                            .overlay(alignment: .topTrailing) {
                                if t == .cartera && insignia > 0 {
                                    Text("\(insignia)").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
                                        .frame(minWidth: 17, minHeight: 17).background(Circle().fill(Color(hex: 0xE5383B)))
                                        .offset(x: 10, y: -6)
                                }
                            }
                        Text(t.titulo).font(.custom("Geist", size: 11, relativeTo: .caption2).weight(activa ? .semibold : .medium))
                            .lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(activa ? tinta : p.apagado)
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .background {
                        if activa { RoundedRectangle(cornerRadius: 18, style: .continuous).fill(t.color.opacity(p.oscuro ? 0.18 : 0.14)) }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(t.titulo)
                // Como la barra de pestañas de iOS: no crece con la letra; con letra grande se mantiene presionado para verla en grande.
                .accessibilityShowsLargeContentViewer { Label(t.titulo, systemImage: t.icono) }
                .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
                .sensoryFeedback(.selection, trigger: pestana)
            }
        }
        .padding(6)
        .dynamicTypeSize(...DynamicTypeSize.large)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(p.linea.opacity(0.8)))
        .shadow(color: .black.opacity(p.oscuro ? 0.4 : 0.10), radius: 18, y: 6)
        .padding(.horizontal, 14)
        .padding(.bottom, 4)
    }
}

/// Título grande de sección con la raya de su color encima (canon ARTA/NEXARA).
struct TituloSeccion: View {
    @Environment(\.paleta) private var p
    let texto: String
    let color: Color
    var subtitulo: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Capsule().fill(color).frame(width: 30, height: 4)
            Text(texto).font(Tipo.titulo()).foregroundStyle(p.texto).accessibilityAddTraits(.isHeader)
            if let subtitulo { Text(subtitulo).font(Tipo.cuerpo()).foregroundStyle(p.apagado) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
