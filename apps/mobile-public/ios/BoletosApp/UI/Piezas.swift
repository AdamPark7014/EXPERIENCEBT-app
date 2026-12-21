import SwiftUI

// MARK: - Botones (un primario por pantalla, tonal, texto)

/// Primario: relleno rosa mexicano, texto blanco, 52 de alto. Uno por pantalla, con golpe háptico ligero.
struct BotonPrimario: View {
    @Environment(\.paleta) private var p
    let texto: String
    var icono: String?
    var habilitado = true
    var cargando = false
    /// `false` en barras: el botón toma su ancho natural.
    var completo = true
    let accion: () -> Void
    @State private var toques = 0

    var body: some View {
        Button {
            toques += 1
            accion()
        } label: {
            HStack(spacing: Medida.s) {
                if cargando {
                    ProgressView().tint(p.sobreAcento)
                } else {
                    if let icono { Image(systemName: icono).accessibilityHidden(true) }
                    Text(texto).lineLimit(1).minimumScaleFactor(0.7)
                }
            }
            .font(Tipo.boton())
            .foregroundStyle(habilitado ? p.sobreAcento : p.apagado)
            .padding(.horizontal, Medida.xl)
            // Con letra grande el texto ya no cabe en 52: la cápsula crece y el texto no toca el borde.
            .padding(.vertical, Medida.s)
            .frame(maxWidth: completo ? .infinity : nil, minHeight: Medida.boton)
            .background(Capsule().fill(habilitado ? p.acento : p.superficie2))
            .contentShape(Capsule())
        }
        .buttonStyle(Presionable())
        .disabled(!habilitado || cargando)
        .sensoryFeedback(.impact(weight: .light), trigger: toques)
    }
}

/// Secundario tonal: superficie elevada y texto en tinta.
struct BotonTonal: View {
    @Environment(\.paleta) private var p
    let texto: String
    var icono: String?
    var completo = true
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            HStack(spacing: Medida.s) {
                if let icono { Image(systemName: icono).accessibilityHidden(true) }
                Text(texto).lineLimit(1).minimumScaleFactor(0.7)
            }
            .font(Tipo.boton())
            .foregroundStyle(p.texto)
            .padding(.horizontal, Medida.xl)
            .padding(.vertical, Medida.s)
            .frame(maxWidth: completo ? .infinity : nil, minHeight: Medida.boton)
            .background(Capsule().fill(p.superficie2))
            .contentShape(Capsule())
        }
        .buttonStyle(Presionable())
    }
}

/// Terciario: solo texto en tinta, con objetivo táctil de 48.
struct BotonTexto: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let texto: String
    var icono: String?
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            HStack(spacing: 6) {
                if let icono { Image(systemName: icono).accessibilityHidden(true) }
                // Con letra de accesibilidad pasa a dos renglones en vez de cortarse con «…».
                Text(texto).lineLimit(letra.isAccessibilitySize ? 2 : 1).minimumScaleFactor(0.8)
                    .multilineTextAlignment(.leading)
            }
            .font(Tipo.boton())
            .foregroundStyle(p.texto)
            .padding(.horizontal, Medida.m)
            .frame(minHeight: Medida.toque)
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
    }
}

/// Estado presionado: se hunde un poco y baja la opacidad, como un botón físico.
struct Presionable: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
            .animation(.snappy(duration: 0.18), value: configuration.isPressed)
    }
}

/// Fila presionable dentro de una lista agrupada: capa de presión en vez de escala.
struct PresionFila: ButtonStyle {
    @Environment(\.paleta) private var p
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(configuration.isPressed ? p.texto.opacity(0.06) : .clear)
    }
}

// MARK: - Texto pequeño

/// Etiqueta en mayúsculas, 13 con +6 % de tracking.
struct Etiqueta: View {
    @Environment(\.paleta) private var p
    let texto: String
    var color: Color?
    var body: some View {
        Text(texto.uppercased()).font(Tipo.etiqueta()).tracking(0.78).foregroundStyle(color ?? p.apagado)
    }
}

/// Chip de estado. Verde solo para «válido / listo».
struct Chip: View {
    enum Tono { case exito, neutro, aviso, error }
    @Environment(\.paleta) private var p
    let texto: String
    var icono: String?
    var tono: Tono = .neutro

    var body: some View {
        let color: Color = {
            switch tono {
            case .exito: p.exito
            case .neutro: p.apagado
            case .aviso: p.aviso
            case .error: p.error
            }
        }()
        HStack(spacing: 6) {
            if let icono { Image(systemName: icono).accessibilityHidden(true) }
            Text(texto).lineLimit(1)
        }
        .font(Tipo.nota())
        .foregroundStyle(color)
        .padding(.horizontal, 10).padding(.vertical, 6)
        .background(Capsule().fill(tono == .neutro ? p.superficie2 : color.opacity(p.oscuro ? 0.16 : 0.12)))
        .fixedSize()
    }
}

/// Píldora de vidrio oscuro para ir sobre fotos.
struct PastillaVidrio: View {
    let texto: String
    var icono: String?
    var body: some View {
        HStack(spacing: 6) {
            if let icono { Image(systemName: icono).accessibilityHidden(true) }
            Text(texto)
        }
        .font(Tipo.nota())
        .foregroundStyle(.white)
        .padding(.horizontal, 12).padding(.vertical, 7)
        .background(.ultraThinMaterial, in: Capsule())
        .environment(\.colorScheme, .dark)
    }
}

// MARK: - Superficies y listas agrupadas

/// Tarjeta sin borde: en claro se separa del fondo por superficie y sombra suave; en oscuro, superficie más clara y
/// línea de 1 px al 8 %.
struct Superficie: ViewModifier {
    @Environment(\.paleta) private var p
    var radio: CGFloat
    var color: Color?

    func body(content: Content) -> some View {
        let forma = RoundedRectangle(cornerRadius: radio, style: .continuous)
        content
            .background(forma.fill(color ?? p.superficie))
            .clipShape(forma)
            .overlay {
                if p.oscuro { forma.strokeBorder(p.linea, lineWidth: 1) }
            }
            .shadow(color: p.sombra, radius: 12, x: 0, y: 4)
    }
}

extension View {
    func tarjeta(radio: CGFloat = Medida.radioTarjeta, color: Color? = nil) -> some View {
        modifier(Superficie(radio: radio, color: color))
    }
}

/// Lista agrupada tipo «Ajustes»: una superficie, encabezado en etiqueta y divisores con sangría (`DivisorFila`).
struct Grupo<Contenido: View>: View {
    @Environment(\.paleta) private var p
    var titulo: String?
    var pie: String?
    @ViewBuilder let contenido: Contenido

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.s) {
            if let titulo {
                Etiqueta(texto: titulo).padding(.horizontal, Medida.l).accessibilityAddTraits(.isHeader)
            }
            VStack(alignment: .leading, spacing: 0) { contenido }
                .frame(maxWidth: .infinity, alignment: .leading)
                .tarjeta()
            if let pie {
                Text(pie).font(Tipo.nota()).foregroundStyle(p.apagado).padding(.horizontal, Medida.l)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

/// Divisor de lista agrupada, con sangría para alinear con el texto de la fila.
struct DivisorFila: View {
    @Environment(\.paleta) private var p
    @ScaledMetric(relativeTo: .body) private var escala: CGFloat = 1
    /// Sin valor: alinea con el texto de una fila con ícono (margen + ícono + separación), aunque crezca la letra.
    let sangria: CGFloat?
    init(sangria: CGFloat? = nil) { self.sangria = sangria }
    var body: some View {
        let s = sangria ?? (Medida.l + IconoFila.ladoEscalado(32, escala: escala) + Medida.m)
        Rectangle().fill(p.linea).frame(height: 0.5).padding(.leading, s).accessibilityHidden(true)
    }
}

/// Ícono de fila: blanco sobre el color de su tema (fechas, lugar, boleto, persona…), para encontrarlo de un vistazo.
struct IconoFila: View {
    @ScaledMetric(relativeTo: .body) private var escala: CGFloat = 1
    let sistema: String
    var lado: CGFloat = 32

    /// Crece con la letra (como los íconos de Ajustes), con tope de 1.6× para no comerse el ancho del texto.
    static func ladoEscalado(_ base: CGFloat, escala: CGFloat) -> CGFloat { (base * min(max(escala, 1), 1.6)).rounded() }

    var body: some View {
        let l = Self.ladoEscalado(lado, escala: escala)
        Image(systemName: sistema)
            .font(.system(size: l * 0.45, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: l, height: l)
            .background(RoundedRectangle(cornerRadius: l * 0.28, style: .continuous).fill(Self.color(sistema)))
            .accessibilityHidden(true)
    }

    /// Todos dan al menos 3:1 con el blanco del ícono.
    static func color(_ sistema: String) -> Color {
        let temas: [([String], UInt32)] = [
            (["calendar"], 0xD6336C),
            (["clock", "door", "hourglass", "timer", "sun", "flame"], 0xD9480F),
            (["mappin", "map", "car", "bus", "tram", "location", "figure.walk", "parkingsign"], 0x0B7A4B),
            (["ticket", "qrcode", "doc", "number", "seal", "wallet", "tag"], 0x6741D9),
            (["person", "iphone", "envelope", "phone", "questionmark", "bubble", "message", "globe", "link"], 0x1864AB),
            (["creditcard", "arrow.uturn", "banknote", "lock", "shield", "wifi"], 0x0B7285),
            (["music", "mic", "guitar", "star", "sparkle", "theatermasks", "party"], 0x9C36B5),
            (["fork", "cup", "wineglass", "cart", "bag"], 0xC2410C),
        ]
        for (claves, color) in temas where claves.contains(where: { sistema.contains($0) }) { return Color(hex: color) }
        return Color(hex: 0x495057)
    }
}

/// Fila de lista agrupada: ícono, título, detalle y, a la derecha, un dato en mono y/o un accesorio.
struct FilaGrupo: View {
    enum Accesorio { case ninguno, flecha, externo }
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    var icono: String?
    let titulo: String
    var detalle: String?
    var valor: String?
    var accesorio: Accesorio = .ninguno

    var body: some View {
        HStack(spacing: Medida.m) {
            if let icono { IconoFila(sistema: icono) }
            if let valor, detalle == nil, !letra.isAccessibilitySize {
                // Título y dato en una línea solo si caben enteros; si no, el dato baja bajo el título.
                // Así una fecha nunca se parte a media frase («22 abr – 9 / may, 2027»).
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: Medida.s) {
                        tituloTexto.fixedSize()
                        Spacer(minLength: Medida.s)
                        valorTexto(valor).fixedSize()
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        tituloTexto
                        valorTexto(valor).multilineTextAlignment(.leading)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            } else {
                // Con letra de accesibilidad el dato baja bajo el título: nada se parte a media palabra.
                let pila = letra.isAccessibilitySize
                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
                    : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.s))
                pila {
                    VStack(alignment: .leading, spacing: 2) {
                        tituloTexto
                        if let detalle {
                            Text(detalle).font(Tipo.secundario()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
                        }
                    }
                    if !letra.isAccessibilitySize { Spacer(minLength: Medida.s) }
                    if let valor { valorTexto(valor).multilineTextAlignment(letra.isAccessibilitySize ? .leading : .trailing) }
                }
                if letra.isAccessibilitySize { Spacer(minLength: 0) }
            }
            switch accesorio {
            case .ninguno:
                EmptyView()
            case .flecha:
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado.opacity(0.7))
                    .accessibilityHidden(true)
            case .externo:
                Image(systemName: "arrow.up.right").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado.opacity(0.7))
                    .accessibilityHidden(true)
            }
        }
        .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private var tituloTexto: some View {
        Text(titulo).font(Tipo.fila()).foregroundStyle(p.texto).multilineTextAlignment(.leading)
    }

    private func valorTexto(_ v: String) -> some View {
        Text(v).font(Tipo.dato()).foregroundStyle(p.apagado)
    }
}

/// Franja informativa (sin botón propio): ícono en tinta y un texto.
struct FranjaInfo: View {
    @Environment(\.paleta) private var p
    let icono: String
    let titulo: String
    var detalle: String?

    var body: some View {
        HStack(alignment: .top, spacing: Medida.m) {
            Image(systemName: icono).font(Tipo.renglon()).foregroundStyle(p.texto).frame(width: 24).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(titulo).font(Tipo.renglon()).foregroundStyle(p.texto)
                if let detalle { Text(detalle).font(Tipo.secundario()).foregroundStyle(p.apagado) }
            }
            Spacer(minLength: 0)
        }
        .padding(Medida.l)
        .tarjeta(radio: Medida.radioFila)
        // Es un aviso, no el contenido: con letra 2.0 llenaba la pantalla y escondía el boleto.
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Títulos y marca

/// Título grande de pantalla (34, Inter Tight 800), con un accesorio opcional a la derecha (como la barra de iOS).
struct TituloPantalla<Accesorio: View>: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let texto: String
    let subtitulo: String?
    let accesorio: Accesorio

    init(_ texto: String, subtitulo: String? = nil, @ViewBuilder accesorio: () -> Accesorio) {
        self.texto = texto
        self.subtitulo = subtitulo
        self.accesorio = accesorio()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            let pila = letra.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.s))
                : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: Medida.s))
            pila {
                Text(texto).font(Tipo.titulo()).tracking(Tipo.apretado(34)).foregroundStyle(p.texto)
                    .lineLimit(1).minimumScaleFactor(0.6)
                    .accessibilityAddTraits(.isHeader)
                if !letra.isAccessibilitySize { Spacer(minLength: 0) }
                accesorio
            }
            if let subtitulo {
                Text(subtitulo).font(Tipo.secundario()).foregroundStyle(p.apagado)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, Medida.m)
    }
}

extension TituloPantalla where Accesorio == EmptyView {
    init(_ texto: String, subtitulo: String? = nil) {
        self.init(texto, subtitulo: subtitulo) { EmptyView() }
    }
}

/// Título de sección dentro de una pantalla (22, Inter Tight 800).
struct TituloBloque: View {
    @Environment(\.paleta) private var p
    let texto: String
    var body: some View {
        Text(texto).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Encabezado compacto de marca: el boleto 3D (28) y el nombre.
struct EncabezadoMarca: View {
    @Environment(\.paleta) private var p
    var body: some View {
        HStack(spacing: Medida.s) {
            Image("ebt_marca").resizable().scaledToFit().frame(width: 28, height: 28).accessibilityHidden(true)
            Text("ExperienceBT").font(Tipo.renglon()).foregroundStyle(p.texto)
            Spacer(minLength: 0)
        }
        .frame(minHeight: 44)
        // Es la marca, como el título de una barra de navegación: crece hasta xxxLarge, no más.
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

struct SelloEbt: View {
    @Environment(\.paleta) private var p
    var body: some View {
        HStack(spacing: Medida.s) {
            Image("ebt_marca").resizable().scaledToFit().frame(width: 18, height: 18).accessibilityHidden(true)
            Text("Tecnología desarrollada por ExperienceBT").font(Tipo.nota()).foregroundStyle(p.apagado)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, Medida.xl)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Boleto

/// Forma de boleto: esquinas redondas y dos muescas a la altura de la perforación.
struct FormaBoleto: Shape {
    var radio: CGFloat = Medida.radioPase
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

/// Foto con degradado inferior para poner texto blanco encima (cabeceras de pase y tarjetas).
struct FotoConVelo: View {
    let foto: String
    var alto: CGFloat
    var body: some View {
        Color.clear.frame(maxWidth: .infinity).frame(height: alto)
            .overlay { Image(foto).resizable().scaledToFill() }
            .clipped()
            .overlay {
                LinearGradient(stops: [
                    .init(color: .black.opacity(0.05), location: 0),
                    .init(color: .black.opacity(0.25), location: 0.4),
                    .init(color: .black.opacity(0.85), location: 1),
                ], startPoint: .top, endPoint: .bottom)
            }
            .accessibilityHidden(true)
    }
}

enum Formato {
    private static let moneda: NumberFormatter = {
        let f = NumberFormatter()
        f.numberStyle = .currency
        f.locale = Locale(identifier: "es_MX")
        return f
    }()

    static func pesos(_ monto: Double) -> String {
        moneda.maximumFractionDigits = monto.truncatingRemainder(dividingBy: 1) == 0 ? 0 : 2
        return moneda.string(from: NSNumber(value: monto)) ?? "$\(Int(monto))"
    }

    private static let reloj: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "es_MX")
        f.dateFormat = "HH:mm:ss"
        return f
    }()

    /// Hora con segundos (24 h) para el reloj en vivo del pase.
    static func hora(_ fecha: Date) -> String { reloj.string(from: fecha) }

    /// «15 de enero, 10:00» en la hora de la sede (Puebla), no la del teléfono.
    private static let diaYHora: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "es_MX")
        f.timeZone = TimeZone(identifier: "America/Mexico_City")
        f.dateFormat = "d 'de' MMMM, HH:mm"
        return f
    }()

    /// «La venta abre el 15 de enero, 10:00» desde la fecha real de apertura que manda la API.
    static func aperturaVenta(_ fecha: Date) -> String { "La venta abre el \(sinCorte(diaYHora.string(from: fecha)))" }

    /// Une con espacios duros: «15 de enero, 10:00» baja entero de renglón y no deja «10:00» huérfano.
    static func sinCorte(_ texto: String) -> String { texto.replacingOccurrences(of: " ", with: "\u{00A0}") }

    // MARK: Fechas de eventos (ronda 9), siempre en la hora de la sede

    static let zonaSede = TimeZone(identifier: "America/Mexico_City")!

    private static func formateador(_ patron: String) -> DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier: "es_MX")
        f.timeZone = zonaSede
        f.dateFormat = patron
        return f
    }
    private static let fDiaCorto = formateador("EEE d MMM")
    private static let fDiaAnio = formateador("EEE d MMM yyyy")
    private static let fDiaMes = formateador("d MMM")
    private static let fAnio = formateador("yyyy")
    private static let fHora = formateador("HH:mm")

    private static func limpio(_ s: String) -> String { s.replacingOccurrences(of: ".", with: "") }

    /// «20:30» en la hora de la sede.
    static func horaSede(_ fecha: Date) -> String { fHora.string(from: fecha) }

    /// «vie 16 may» (tarjetas de la cartelera).
    static func diaCorto(_ fecha: Date) -> String { limpio(fDiaCorto.string(from: fecha)) }

    /// «sáb 25 abr 2027 · 20:30»; si el evento dura varios días, «22 abr – 9 may, 2027».
    static func rangoFechas(_ inicio: Date, _ fin: Date?) -> String {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = zonaSede
        // Un evento que termina de madrugada (antes de las 6) sigue siendo «del mismo día».
        if let fin, !cal.isDate(inicio, inSameDayAs: fin.addingTimeInterval(-6 * 3600)), fin > inicio {
            return "\(limpio(fDiaMes.string(from: inicio))) – \(limpio(fDiaMes.string(from: fin))), \(fAnio.string(from: fin))"
        }
        return "\(limpio(fDiaAnio.string(from: inicio))) · \(horaSede(inicio))"
    }
}

// MARK: - Barra de pestañas

extension Pestana {
    var titulo: String { switch self { case .inicio: "Inicio"; case .comprar: "Comprar"; case .cartera: "Mis boletos"; case .info: "Info" } }
    var icono: String { switch self { case .inicio: "house"; case .comprar: "ticket"; case .cartera: "wallet.pass"; case .info: "info.circle" } }
    var iconoActivo: String { icono + ".fill" }
}

/// Barra flotante en cápsula: la pestaña activa va llena con el color del cliente y los pendientes llevan un globo rojo.
struct BarraPestanas: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    @Binding var pestana: Pestana
    /// En modo cartelera no hay Comprar (se compra desde el detalle de cada evento).
    var pestanas: [Pestana] = [.inicio, .comprar, .cartera, .info]
    /// Boletos sin abrir y boletos enviados que esperan respuesta: el globo de «Mis boletos».
    let pendientes: Int

    var body: some View {
        HStack(spacing: 0) {
            ForEach(pestanas, id: \.self) { t in
                let activa = t == pestana
                let n = t == .cartera && !activa ? pendientes : 0
                Button {
                    withAnimation(Movimiento.corto(quieto)) { pestana = t }
                } label: {
                    VStack(spacing: 2) {
                        Image(systemName: activa ? t.iconoActivo : t.icono)
                            .font(.system(size: 18, weight: .semibold))
                            .foregroundStyle(activa ? p.sobreAcento : p.apagado)
                            .frame(width: 56, height: 30)
                            .background(Capsule().fill(activa ? p.acento : .clear))
                            .overlay(alignment: .topTrailing) { if n > 0 { Globo(n: n).offset(x: 0, y: -4) } }
                        Text(t.titulo).font(Tipo.pestana(activa)).foregroundStyle(activa ? p.texto : p.apagado)
                            .lineLimit(1).minimumScaleFactor(0.85)
                    }
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(n > 0 ? "\(t.titulo), \(n) por ver" : t.titulo)
                // Como la barra del sistema: no crece con la letra; con letra grande se mantiene presionado para verla.
                .accessibilityShowsLargeContentViewer { Label(t.titulo, systemImage: t.icono) }
                .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(6)
        .dynamicTypeSize(...DynamicTypeSize.large)
        .background {
            Capsule().fill(p.superficie)
                .shadow(color: .black.opacity(p.oscuro ? 0 : 0.12), radius: 16, y: 6)
                .overlay { if p.oscuro { Capsule().strokeBorder(p.linea, lineWidth: 1) } }
        }
        .padding(.horizontal, Medida.l).padding(.top, Medida.l).padding(.bottom, Medida.xs)
        // El contenido se desvanece antes de la barra, en vez de cortarse en seco.
        .background {
            LinearGradient(stops: [.init(color: p.fondo.opacity(0), location: 0), .init(color: p.fondo, location: 0.35)],
                           startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea(edges: .bottom)
        }
        .sensoryFeedback(.selection, trigger: pestana)
    }
}
