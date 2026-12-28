import SwiftUI

/*
 * Lo que se mira antes de leerse: la cifra principal, las graficas y la foto del
 * evento. Los datos van en tinta; los colores de estado solo dicen estado.
 * Espejo de `EbtGraficas.kt`.
 */

struct EbtDato: Identifiable, Equatable {
    let nombre: String
    let cifra: String
    var id: String { nombre }

    init(_ nombre: String, _ cifra: String) {
        self.nombre = nombre
        self.cifra = cifra
    }
}

/// La cifra por la que se abre la pantalla, en su tarjeta. Una por pantalla. `datos`: lo que la explica, a lo mas tres.
struct EbtCifraPrincipal: View {
    let label: String
    let value: String
    var detalle: String?
    /// Negra donde ya hay un boton con degradado a la vista.
    var oscura = false
    /// Un `nil` es un dato que no llego: se omite.
    var datos: [EbtDato?] = []
    /// El color de un cliente, solo en lo que es suyo.
    var fondo: Color?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(label).font(.footnote).opacity(0.88)
            Text(value).font(EbtTipo.heroe).lineLimit(1).minimumScaleFactor(0.5)
            if let detalle, !detalle.isEmpty { Text(detalle).font(.subheadline).opacity(0.88) }
            DatosDeTarjeta(datos: datos.compactMap { $0 })
        }
        .tarjetaEbt(oscura: oscura, fondo: fondo)
        .accessibilityElement(children: .combine)
    }
}

/// Lo que explica la cifra de una tarjeta, bajo una linea.
struct DatosDeTarjeta: View {
    let datos: [EbtDato]

    var body: some View {
        if !datos.isEmpty {
            Rectangle().fill(.white.opacity(0.22)).frame(height: 1).padding(.vertical, 12)
            HStack(alignment: .top) {
                ForEach(datos) { dato in
                    VStack(alignment: .leading, spacing: 1) {
                        Text(dato.cifra).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
                        Text(dato.nombre).font(.caption).opacity(0.88)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
    }
}

/// Boleto: lo que se entrega como terminado (una venta, un cliente nuevo, la credencial de quien entró).
/// Dos partes separadas por el corte; los bocados se perforan de verdad y dejan ver el fondo.
struct EbtTalon<Contenido: View, Pie: View>: View {
    var fondo = Color(claro: 0x0A0B0D, oscuro: 0x1C1F24)
    @ViewBuilder let contenido: Contenido
    @ViewBuilder let pie: Pie

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 0) { contenido }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(EdgeInsets(top: 20, leading: 20, bottom: 10, trailing: 20))
            corte
            VStack(alignment: .leading, spacing: 8) { pie }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(EdgeInsets(top: 10, leading: 20, bottom: 20, trailing: 20))
        }
        .foregroundStyle(.white)
        .background {
            ZStack {
                fondo
                LinearGradient(colors: [.white.opacity(0.14), .clear], startPoint: .topLeading, endPoint: .bottomTrailing)
            }
        }
        .overlayPreferenceValue(CorteDelTalon.self) { ancla in
            GeometryReader { geo in
                if let ancla {
                    let y = geo[ancla].midY
                    ForEach([0, geo.size.width], id: \.self) { x in
                        Circle().frame(width: 22, height: 22).position(x: x, y: y).blendMode(.destinationOut)
                    }
                }
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
        .compositingGroup()
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private var corte: some View {
        RayaDeTalon()
            .stroke(.white.opacity(0.35), style: StrokeStyle(lineWidth: 1.5, dash: [5, 5]))
            .frame(height: 22)
            .padding(.horizontal, 22)
            .anchorPreference(key: CorteDelTalon.self, value: .bounds) { $0 }
            .accessibilityHidden(true)
    }
}

private struct CorteDelTalon: PreferenceKey {
    static var defaultValue: Anchor<CGRect>? { nil }
    static func reduce(value: inout Anchor<CGRect>?, nextValue: () -> Anchor<CGRect>?) { value = value ?? nextValue() }
}

private struct RayaDeTalon: Shape {
    func path(in rect: CGRect) -> Path {
        Path { $0.move(to: CGPoint(x: rect.minX, y: rect.midY)); $0.addLine(to: CGPoint(x: rect.maxX, y: rect.midY)) }
    }
}

/// Un dato escrito en el boleto.
struct DatoDeTalon: View {
    let nombre: String
    let valor: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: EbtDimens.gap) {
            Text(nombre).font(.subheadline).opacity(0.82)
            Text(valor).font(.subheadline.weight(.semibold)).multilineTextAlignment(.trailing).textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
        .accessibilityElement(children: .combine)
    }
}

extension View {
    /// La superficie con color de una pantalla: el degradado de la marca, o negra.
    func tarjetaEbt(oscura: Bool = false, fondo: Color? = nil) -> some View {
        self
            .foregroundStyle(.white)
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                fondo.map { AnyShapeStyle($0) } ?? (oscura ? AnyShapeStyle(Color(claro: 0x0A0B0D, oscuro: 0x1C1F24)) : AnyShapeStyle(EbtColors.cta)),
                in: RoundedRectangle(cornerRadius: 22, style: .continuous)
            )
    }
}

/// Una persona o un cliente: sus iniciales sobre un color que siempre es el mismo.
struct EbtAvatar: View {
    let nombre: String
    var lado: CGFloat = 44

    var body: some View {
        Text(nombre.iniciales)
            .font(.system(size: lado * 0.36, weight: .bold))
            .foregroundStyle(.white)
            .frame(width: lado, height: lado)
            .background(EbtColors.sinFoto(nombre), in: Circle())
            .accessibilityHidden(true)
    }
}

/// Un dia de una grafica: `eje` va abajo, `texto` es el valor escrito completo.
struct EbtPunto: Equatable {
    let eje: String
    let valor: Double
    let texto: String
}

/// Barras por dia. Tocar o arrastrar sobre una dice su dia y su valor; al llegar
/// se ve el dia mas alto. `corto`: como se escribe una cifra en el eje.
struct EbtBarrasPorDia: View {
    let puntos: [EbtPunto]
    let corto: (Double) -> String
    var alto: CGFloat = 176

    @State private var tocado: Int?

    private var masAlto: Int { puntos.indices.max { puntos[$0].valor < puntos[$1].valor } ?? 0 }

    private var tope: Double {
        let maximo = puntos.map(\.valor).max() ?? 0
        guard maximo > 0 else { return 1 }
        // 63,509 → 80,000: el eje termina en un numero que se lee de un vistazo.
        let base = pow(10, floor(log10(maximo)))
        return ([1, 2, 4, 5, 8, 10].first { $0 * base >= maximo } ?? 10) * base
    }

    var body: some View {
        if !puntos.isEmpty {
            let elegido = min(tocado ?? masAlto, puntos.count - 1)
            VStack(alignment: .leading, spacing: 0) {
                Text(puntos[elegido].texto)
                    .font(EbtTipo.cifra)
                    .foregroundStyle(EbtColors.paper)
                Text(elegido == masAlto ? "\(puntos[elegido].eje), el día más alto" : puntos[elegido].eje)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                HStack(alignment: .top, spacing: 8) {
                    barras(elegido)
                    VStack(alignment: .trailing) {
                        Text(corto(tope))
                        Spacer(minLength: 0)
                        Text(corto(tope / 2))
                        Spacer(minLength: 0)
                        Text(corto(0))
                    }
                    .font(.footnote)
                    .foregroundStyle(EbtColors.faint)
                }
                .frame(height: alto)
                .padding(.top, 14)
                HStack {
                    Text(puntos[0].eje)
                    if puntos.count > 2 {
                        Spacer(minLength: 4)
                        Text(puntos[puntos.count / 2].eje)
                    }
                    if puntos.count > 1 {
                        Spacer(minLength: 4)
                        Text(puntos[puntos.count - 1].eje)
                    }
                }
                .font(.footnote)
                .foregroundStyle(EbtColors.faint)
                .padding(.top, 6)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(puntos.map { "\($0.eje): \($0.texto)" }.joined(separator: ". "))
        }
    }

    private func barras(_ elegido: Int) -> some View {
        GeometryReader { geo in
            let paso = geo.size.width / CGFloat(puntos.count)
            let ancho = min(paso * 0.62, 28)
            ZStack(alignment: .bottomLeading) {
                VStack(spacing: 0) {
                    linea
                    Spacer(minLength: 0)
                    linea
                    Spacer(minLength: 0)
                    linea
                }
                ForEach(puntos.indices, id: \.self) { i in
                    let h = puntos[i].valor > 0 ? max(2, CGFloat(puntos[i].valor / tope) * geo.size.height) : 0
                    UnevenRoundedRectangle(topLeadingRadius: min(6, ancho / 2, h), topTrailingRadius: min(6, ancho / 2, h))
                        .fill(i == elegido ? EbtColors.grafica : EbtColors.graficaSuave)
                        .frame(width: ancho, height: h)
                        .offset(x: paso * CGFloat(i) + (paso - ancho) / 2)
                }
            }
            .contentShape(Rectangle())
            .onTapGesture { punto in
                tocado = min(max(Int(punto.x / paso), 0), puntos.count - 1)
            }
        }
    }

    private var linea: some View { Rectangle().fill(EbtColors.border).frame(height: 1) }
}

/// Que tan lleno va algo.
struct EbtAvance: View {
    let ratio: Double
    var color: Color = EbtColors.grafica
    var alto: CGFloat = 10

    var body: some View {
        GeometryReader { geo in
            Capsule().fill(EbtColors.surfaceHigh)
                .overlay(alignment: .leading) {
                    Capsule().fill(color).frame(width: geo.size.width * CGFloat(min(max(ratio, 0), 1)))
                }
                .clipShape(Capsule())
        }
        .frame(height: alto)
        .accessibilityHidden(true)
    }
}

/// Ocupacion en anillo, con el porcentaje al centro.
struct EbtAnillo: View {
    let ratio: Double
    let texto: String
    var lado: CGFloat = 116

    var body: some View {
        ZStack {
            Circle().stroke(EbtColors.surfaceHigh, lineWidth: 13)
            Circle().trim(from: 0, to: min(max(ratio, 0), 1))
                .stroke(EbtColors.grafica, style: StrokeStyle(lineWidth: 13, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text(texto)
                .font(EbtTipo.cifra)
                .foregroundStyle(EbtColors.paper)
                .minimumScaleFactor(0.7)
                .lineLimit(1)
                .padding(18)
        }
        .padding(6.5)
        .frame(width: lado, height: lado)
    }
}

/// Renglon con barra: nombre, valor y su parte del total. Para canales, zonas y comparaciones.
struct EbtBarra: View {
    let nombre: String
    let valor: String
    let ratio: Double
    var detalle: String?
    var color: Color = EbtColors.grafica

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: EbtDimens.gapSmall) {
                Text(nombre)
                Spacer(minLength: 0)
                Text(valor)
            }
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(EbtColors.paper)
            EbtAvance(ratio: ratio, color: color)
            if let detalle, !detalle.isEmpty {
                Text(detalle).font(.footnote).foregroundStyle(EbtColors.muted)
            }
        }
        .padding(.vertical, 6)
        .accessibilityElement(children: .combine)
    }
}

/// Verde con lugar, ambar desde 85 %, rojo lleno.
func tonoDeAforo(_ ratio: Double) -> EbtTone {
    if ratio >= 1 { return .danger }
    return ratio >= 0.85 ? .warning : .success
}

/// Dato con su punto de color: nunca el color solo.
struct EbtLeyenda: View {
    let nombre: String
    let valor: String
    let color: Color

    var body: some View {
        HStack(spacing: 8) {
            Circle().fill(color).frame(width: 10, height: 10)
            Text(nombre).font(.subheadline).foregroundStyle(EbtColors.muted)
            Spacer(minLength: 0)
            Text(valor).font(.subheadline.weight(.semibold)).foregroundStyle(EbtColors.paper)
        }
        .padding(.vertical, 3)
        .accessibilityElement(children: .combine)
    }
}

/// Aforo: qué tan lleno va y qué queda. Barra en iPhone, anillo en iPad. La usan el evento y Canales.
struct EbtTarjetaAforo: View {
    @Environment(\.ancho) private var ancho

    let titulo: String
    let linea: String?
    let inventario: JsonObject

    var body: some View {
        let ocupacion = JsonMaps.num(inventario, "occupancyPercent")
        let texto = ocupacion.map { EbtFormat.percent($0 / 100) } ?? "—"
        EbtCard {
            if ancho.grande {
                EbtSectionHeader(titulo, subtitle: linea)
                HStack(spacing: 20) {
                    EbtAnillo(ratio: (ocupacion ?? 0) / 100, texto: texto)
                    VStack(spacing: 2) {
                        EbtLeyenda(nombre: "Vendidos", valor: EbtFormat.int(JsonMaps.int(inventario, "sold")), color: EbtColors.grafica)
                        EbtLeyenda(nombre: "Apartados", valor: EbtFormat.int(JsonMaps.int(inventario, "held")), color: EbtColors.warning)
                        EbtLeyenda(nombre: "Disponibles", valor: EbtFormat.int(JsonMaps.int(inventario, "available")), color: EbtColors.borderStrong)
                    }
                }
                .padding(.top, 4)
            } else {
                EbtBarra(nombre: titulo, valor: texto, ratio: (ocupacion ?? 0) / 100, detalle: libres)
            }
        }
    }

    /// «4,484 lugares disponibles de 12,000 · 86 apartados»
    private var libres: String? {
        guard let disponibles = JsonMaps.int(inventario, "available") else { return linea }
        let total = JsonMaps.int(inventario, "total").map { " de \(EbtFormat.int($0))" } ?? ""
        let apartados = JsonMaps.int(inventario, "held").flatMap { $0 > 0 ? " · \(EbtFormat.int($0)) apartados" : nil } ?? ""
        return "\(EbtFormat.int(disponibles)) lugares disponibles\(total)\(apartados)"
    }
}

// MARK: - Foto

/// Foto del evento. Si no tiene, o no se pudo bajar, queda su inicial sobre un color propio.
struct EbtFotoEvento: View {
    let url: String?
    var nombre = ""
    var letra: CGFloat = 26

    @State private var fallida: String?

    @Environment(\.displayScale) private var escala

    var body: some View {
        // El fondo manda en el tamano: una foto con `scaledToFill` empujaria a sus vecinos.
        let ruta = ApiUrls.imageURL(url)
        EbtColors.sinFoto(nombre)
            .overlay {
                if let ruta {
                    GeometryReader { geo in
                        EbtImagenRemota(ruta: ruta, tamano: geo.size, escala: escala) { fallida = $0 ? ruta.absoluteString : nil }
                    }
                }
            }
            .overlay(alignment: letra > 40 ? .topTrailing : .center) {
                if ruta == nil || fallida == ruta?.absoluteString, let inicial = nombre.first(where: \.isLetter) {
                    Text(String(inicial).uppercased())
                        .font(.system(size: letra, weight: .bold, design: .rounded))
                        .foregroundStyle(.white.opacity(letra > 40 ? 0.28 : 0.95))
                        .padding(letra > 40 ? 16 : 0)
                }
            }
            .clipped()
            .accessibilityHidden(true)
    }
}

private struct EbtImagenRemota: View {
    let ruta: URL
    let tamano: CGSize
    let escala: CGFloat
    let alTerminar: (_ fallo: Bool) -> Void

    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @State private var cargada: (clave: String, imagen: UIImage)?

    private var pixeles: CGSize { EbtImagenes.redondear(tamano, escala: escala) }
    private var clave: String { EbtImagenes.clave(ruta, pixeles) }

    var body: some View {
        // Lo que ya está en memoria sale en el primer cuadro, sin parpadeo.
        let imagen = cargada?.clave == clave ? cargada?.imagen : EbtImagenes.shared.enMemoria(clave) ?? EbtImagenes.shared.deOtroTamano(ruta)
        ZStack {
            if let imagen {
                Image(uiImage: imagen)
                    .resizable()
                    .scaledToFill()
                    .frame(width: tamano.width, height: tamano.height)
                    .offset(EbtImagenes.recorte(ruta, imagen: imagen.size, caja: tamano))
                    .transition(.opacity)
            }
        }
        .frame(width: tamano.width, height: tamano.height)
        .task(id: clave) {
            guard pixeles.width > 0, pixeles.height > 0, EbtImagenes.shared.enMemoria(clave) == nil else { return }
            let pedida = clave
            let nueva = await EbtImagenes.shared.imagen(ruta, pixeles: pixeles)
            guard !Task.isCancelled else { return }
            alTerminar(nueva == nil)
            guard let nueva else { return }
            withAnimation(sinMovimiento ? nil : .easeOut(duration: 0.2)) { cargada = (pedida, nueva) }
        }
    }
}

/// Portada: la foto del evento con su nombre encima.
struct EbtPortada: View {
    let url: String?
    let titulo: String
    let linea: String?
    var estado: String?
    var tono: EbtTone = .neutral

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(titulo)
                .font(EbtTipo.pantalla)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
            if let linea, !linea.isEmpty { Text(linea).font(.subheadline) }
        }
        .foregroundStyle(Color.white)
        .multilineTextAlignment(.leading)
        .padding(.horizontal, 18)
        .padding(.top, 56)
        .padding(.bottom, 16)
        .frame(maxWidth: .infinity, minHeight: 196, alignment: .bottomLeading)
        .background {
            ZStack {
                EbtFotoEvento(url: url, nombre: titulo, letra: 96)
                LinearGradient(
                    stops: [
                        .init(color: .black.opacity(0.10), location: 0),
                        .init(color: .black.opacity(0.25), location: 0.35),
                        .init(color: .black.opacity(0.86), location: 1)
                    ],
                    startPoint: .top, endPoint: .bottom
                )
            }
        }
        .overlay(alignment: .topLeading) {
            if let estado { EbtEstadoSobreFoto(texto: estado, tono: tono).padding(14) }
        }
        .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([titulo, linea, estado].joinedNonEmpty() ?? titulo)
    }
}

/// Estado encima de una foto: placa solida para que se lea sobre cualquier imagen.
struct EbtEstadoSobreFoto: View {
    let texto: String
    let tono: EbtTone

    var body: some View {
        HStack(spacing: 6) {
            EbtStatusDot(tono)
            Text(texto)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(tono == .neutral ? EbtColors.paper : tono.fg)
        }
        .padding(.horizontal, 11)
        .padding(.vertical, 5)
        .background(Capsule().fill(EbtColors.surface))
    }
}
