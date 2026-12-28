import SwiftUI

/*
 * Las piezas de la entrada de cada perfil: foto arriba, buscador y fichas con datos vivos.
 * Espejo de `ModulosPiezas.kt`. Lo que habla de un evento lleva su cartel y el color de su cliente.
 */

// MARK: - Color del evento

/// El color del cliente, oscurecido lo justo para que el texto blanco se lea encima. Sin marca, tinta.
enum ColorDeCliente {

    private struct Tono {
        var r: Double
        var g: Double
        var b: Double

        init?(_ texto: String?) {
            guard var limpio = texto?.trimmingCharacters(in: .whitespaces) else { return nil }
            if limpio.hasPrefix("#") { limpio.removeFirst() }
            guard limpio.count == 6, let n = UInt32(limpio, radix: 16) else { return nil }
            r = Double((n >> 16) & 0xFF) / 255
            g = Double((n >> 8) & 0xFF) / 255
            b = Double(n & 0xFF) / 255
        }

        var luz: Double {
            func lineal(_ c: Double) -> Double { c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
            return 0.2126 * lineal(r) + 0.7152 * lineal(g) + 0.0722 * lineal(b)
        }

        var color: Color { Color(.sRGB, red: r, green: g, blue: b, opacity: 1) }
    }

    static func de(_ evento: EventCard) -> Color {
        de(evento.organization.brand?.primary, evento.organization.brand?.accent)
    }

    static func de(_ principal: String?, _ secundario: String?) -> Color {
        let acento = Tono(secundario)
        guard var tono = Tono(principal) ?? acento else { return Color(ebtHex: 0x11141A) }
        // Un negro o un blanco no dicen de quién es: ahí manda el acento.
        if tono.luz < 0.004 || tono.luz > 0.8, let acento { tono = acento }
        while tono.luz > 0.09 {
            tono.r *= 0.86
            tono.g *= 0.86
            tono.b *= 0.86
        }
        return tono.color
    }
}

// MARK: - Portada

/// Foto del evento que sigue, el nombre de la pantalla y el buscador. La hoja blanca se monta encima.
struct PortadaModulos<Buscador: View>: View {
    let titulo: String
    let evento: EventCard?
    var linea: String?
    var onAtras: (() -> Void)?
    @ViewBuilder let buscador: () -> Buscador

    @Environment(\.cuenta) private var cuenta

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 10) {
                if let onAtras {
                    Button(action: onAtras) {
                        Image(systemName: "chevron.left")
                            .font(.system(size: 18, weight: .semibold))
                            .frame(width: 44, height: 44)
                            .background(Color.black.opacity(0.6), in: Circle())
                            .contentShape(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Volver")
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(titulo)
                        .font(.custom("InterTight-ExtraBold", size: 34, relativeTo: .largeTitle))
                        .lineLimit(2)
                        .minimumScaleFactor(0.7)
                        .accessibilityAddTraits(.isHeader)
                    if let linea, !linea.isEmpty { Text(linea).font(.subheadline).opacity(0.94).lineLimit(2) }
                }
                Spacer(minLength: 0)
                if let cuenta {
                    Button(action: cuenta.abrir) {
                        Text(cuenta.iniciales)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(EbtColors.sobreCromo)
                            .frame(width: 48, height: 48)
                            .background(EbtColors.cromo, in: Circle())
                            .contentShape(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Tu cuenta")
                }
            }
            buscador()
        }
        .foregroundStyle(.white)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .padding(.horizontal, 18)
        .padding(.top, 62)
        .padding(.bottom, 44)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            ZStack {
                if let evento {
                    EbtFotoEvento(url: evento.image, nombre: evento.title, letra: 150)
                } else {
                    Color.black.overlay { Image("acceso_fondo").resizable().scaledToFill() }.clipped()
                }
                LinearGradient(
                    stops: [
                        .init(color: .black.opacity(0.62), location: 0),
                        .init(color: .black.opacity(0.40), location: 0.5),
                        .init(color: .black.opacity(0.66), location: 1)
                    ],
                    startPoint: .top, endPoint: .bottom
                )
            }
            .accessibilityHidden(true)
        }
    }
}

extension PortadaModulos where Buscador == EmptyView {
    init(titulo: String, evento: EventCard?, linea: String? = nil, onAtras: (() -> Void)? = nil) {
        self.init(titulo: titulo, evento: evento, linea: linea, onAtras: onAtras) { EmptyView() }
    }
}

/// Buscador de vidrio sobre la foto.
struct BuscadorVidrio: View {
    @Binding var texto: String
    let ayuda: String
    var onBuscar: () -> Void = {}

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass").font(.system(size: 18, weight: .semibold)).accessibilityHidden(true)
            TextField("", text: $texto, prompt: Text(ayuda).foregroundColor(.white.opacity(0.92)))
                .font(.body)
                .tint(.white)
                .submitLabel(.search)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .onSubmit(onBuscar)
                .accessibilityLabel(ayuda)
            if !texto.isEmpty {
                Button { texto = "" } label: {
                    Image(systemName: "xmark").font(.system(size: 15, weight: .bold)).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Limpiar búsqueda")
            }
        }
        .foregroundStyle(.white)
        .padding(.leading, 16)
        .padding(.trailing, texto.isEmpty ? 16 : 4)
        .frame(minHeight: 52)
        .background(Color.black.opacity(0.34), in: Capsule())
        .overlay { Capsule().strokeBorder(.white.opacity(0.34), lineWidth: 1) }
    }
}

/// Una pantalla con foto arriba: la hoja blanca se monta sobre ella y, al subir, el nombre se queda sobre fondo.
struct PantallaConFoto<Portada: View, Contenido: View>: View {
    let titulo: String
    let onRefresh: () async -> Void
    @ViewBuilder let portada: () -> Portada
    @ViewBuilder let contenido: () -> Contenido

    @Environment(\.colorScheme) private var tema
    @State private var sinFoto = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                portada()
                    .background {
                        GeometryReader { geo in
                            Color.clear.onChange(of: geo.frame(in: .global).maxY < 110) { _, subio in sinFoto = subio }
                        }
                    }
                VStack(alignment: .leading, spacing: 0) { contenido() }
                    .padding(.top, 20)
                    .padding(.bottom, 24)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(EbtColors.ink, in: UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous))
                    .padding(.top, -26)
            }
        }
        .scrollDismissesKeyboard(.immediately)
        .ignoresSafeArea(edges: .top)
        .refreshable { await onRefresh() }
        .overlay(alignment: .top) {
            if sinFoto {
                Text(titulo)
                    .font(EbtTipo.modulo)
                    .foregroundStyle(EbtColors.paper)
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                    .padding(.horizontal, 18)
                    .background(EbtColors.ink.ignoresSafeArea(edges: .top))
                    .overlay(alignment: .bottom) { EbtDivider() }
                    .accessibilityHidden(true)
            }
        }
        // En claro, la hora iría en negro sobre la foto.
        .statusBarHidden(tema == .light && !sinFoto)
    }
}

// MARK: - Fichas

enum FondoFicha { case marca, negro, claro, escaner }

private struct FondoDeFicha: View {
    let fondo: FondoFicha

    var body: some View {
        GeometryReader { geo in
            let largo = max(geo.size.width, geo.size.height)
            ZStack {
                switch fondo {
                case .claro:
                    EbtColors.surfaceHigh
                case .negro:
                    Color(claro: 0x0B0C0E, oscuro: 0x15181D)
                    luz(0x2B3140, .topTrailing, largo * 0.95)
                case .marca:
                    Color(ebtHex: 0x0B5F74)
                    luz(0x0F7A43, .topLeading, largo * 0.9)
                    luz(0x1D4ED8, .bottomTrailing, largo * 0.9)
                case .escaner:
                    LinearGradient(colors: [Color(ebtHex: 0x0C5B66), Color(ebtHex: 0x062A3A)], startPoint: .topLeading, endPoint: .bottomTrailing)
                    luz(0x12907B, UnitPoint(x: 0.82, y: 0.2), largo * 0.62)
                }
            }
        }
        .accessibilityHidden(true)
    }

    private func luz(_ hex: UInt32, _ centro: UnitPoint, _ radio: CGFloat) -> some View {
        RadialGradient(colors: [Color(ebtHex: hex), Color(ebtHex: hex, opacity: 0)], center: centro, startRadius: 0, endRadius: radio)
    }
}

/// Alto de una ficha normal; con letra grande crece junto con ella.
struct AltoFicha: DynamicProperty {
    @ScaledMetric(relativeTo: .body) private var medida: CGFloat = 126
    var valor: CGFloat { min(max(medida, 126), 214) }
}

private let esquinaFicha = RoundedRectangle(cornerRadius: 24, style: .continuous)

/// Una entrada con su dato: el texto abajo, y arriba lo que la distingue (una gráfica o su ícono 3D).
struct Ficha<Arriba: View>: View {
    let titulo: String
    var linea: String?
    var fondo: FondoFicha = .claro
    var icono: String?
    /// El título es el dato: se escribe grande.
    var grande = false
    /// Veces el alto de una ficha normal.
    var veces: CGFloat = 1
    var onAbrir: (() -> Void)?
    @ViewBuilder let arriba: () -> Arriba

    private var alto = AltoFicha()

    init(
        _ titulo: String, _ linea: String?, fondo: FondoFicha = .claro, icono: String? = nil, grande: Bool = false, veces: CGFloat = 1,
        onAbrir: (() -> Void)?, @ViewBuilder arriba: @escaping () -> Arriba
    ) {
        self.titulo = titulo
        self.linea = linea
        self.fondo = fondo
        self.icono = icono
        self.grande = grande
        self.veces = veces
        self.onAbrir = onAbrir
        self.arriba = arriba
    }

    var body: some View {
        if let onAbrir {
            Button(action: onAbrir) { cuerpo }.buttonStyle(.plain)
        } else {
            cuerpo
        }
    }

    private var cuerpo: some View {
        let claro = fondo == .claro
        return VStack(alignment: .leading, spacing: 2) {
            Text(titulo)
                .font(grande ? EbtTipo.cifra : .custom("InterTight-ExtraBold", size: 17, relativeTo: .headline))
                .foregroundStyle(claro ? EbtColors.paper : Color.white)
                .lineLimit(2)
            if let linea, !linea.isEmpty {
                Text(linea).font(.footnote).foregroundStyle(claro ? EbtColors.muted : Color.white.opacity(0.92)).lineLimit(2)
            }
        }
        .minimumScaleFactor(0.8)
        .multilineTextAlignment(.leading)
        .padding(15)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
        .background {
            ZStack {
                FondoDeFicha(fondo: fondo)
                // El ícono asoma por la esquina.
                if let icono {
                    EbtIcono3D(icono, size: 74)
                        .rotationEffect(.degrees(8))
                        .offset(x: 7, y: -6)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
                }
                arriba().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .frame(height: alto.valor * veces)
        .clipShape(esquinaFicha)
        .overlay { if fondo == .negro { esquinaFicha.strokeBorder(Color(claro: 0x0B0C0E, oscuro: 0x2C3037), lineWidth: 1) } }
        .contentShape(esquinaFicha)
        .accessibilityElement(children: .combine)
    }
}

extension Ficha where Arriba == EmptyView {
    init(_ titulo: String, _ linea: String?, fondo: FondoFicha = .claro, icono: String? = nil, grande: Bool = false, veces: CGFloat = 1, onAbrir: (() -> Void)?) {
        self.init(titulo, linea, fondo: fondo, icono: icono, grande: grande, veces: veces, onAbrir: onAbrir) { EmptyView() }
    }
}

/// Ocupación en anillo sobre una ficha negra.
struct AnilloFicha: View {
    let ratio: Double
    let texto: String

    var body: some View {
        ZStack {
            Circle().stroke(.white.opacity(0.14), lineWidth: 9)
            if ratio > 0 {
                Circle()
                    .trim(from: 0, to: min(max(ratio, 0.01), 1))
                    .stroke(LinearGradient(colors: [Color(ebtHex: 0x2EE59D), Color(ebtHex: 0x4F86FF)], startPoint: .topLeading, endPoint: .bottomTrailing), style: StrokeStyle(lineWidth: 9, lineCap: .round))
                    .rotationEffect(.degrees(-90))
            }
            Text(texto).font(.subheadline.weight(.bold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6).padding(12)
        }
        .frame(width: 70, height: 70)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
        .padding(.trailing, 20)
    }
}

/// Cartel de un evento con el color de su cliente: cuántos días faltan y para qué.
struct CartelEvento: View {
    let hito: HitoEvento
    var abajo: CGFloat = 15
    let abrir: () -> Void

    var body: some View {
        let evento = hito.evento
        let color = ColorDeCliente.de(evento)
        Button(action: abrir) {
            VStack(alignment: .leading, spacing: 2) {
                if hito.dias > 0 {
                    HStack(alignment: .lastTextBaseline, spacing: 6) {
                        Text("\(hito.dias)").font(.custom("InterTight-ExtraBold", size: 58, relativeTo: .largeTitle)).lineLimit(1).minimumScaleFactor(0.6)
                        Text(hito.dias == 1 ? "día" : "días").font(.subheadline.weight(.semibold))
                    }
                } else {
                    Text(hito.faltan).font(EbtTipo.heroe).lineLimit(1).minimumScaleFactor(0.6)
                }
                Text(evento.title).font(.custom("InterTight-ExtraBold", size: 17, relativeTo: .headline)).lineLimit(2)
                Text(hito.para).font(.footnote).opacity(0.92).lineLimit(1)
            }
            .minimumScaleFactor(0.8)
            .multilineTextAlignment(.leading)
            .foregroundStyle(.white)
            .padding(.horizontal, 15)
            .padding(.bottom, abajo)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
            .overlay(alignment: .topLeading) {
                Text(evento.organization.name)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white)
                    .lineLimit(1)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(Color.black.opacity(0.5), in: Capsule())
                    .padding(12)
            }
            .background {
                ZStack {
                    EbtFotoEvento(url: evento.image, nombre: evento.title, letra: 96)
                    LinearGradient(
                        stops: [
                            .init(color: .black.opacity(0.34), location: 0),
                            .init(color: .clear, location: 0.24),
                            .init(color: color.opacity(0.22), location: 0.40),
                            .init(color: color.opacity(0.95), location: 0.72),
                            .init(color: color, location: 1)
                        ],
                        startPoint: .top, endPoint: .bottom
                    )
                }
            }
            .clipShape(esquinaFicha)
            .contentShape(esquinaFicha)
        }
        .buttonStyle(.plain)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .accessibilityElement(children: .ignore)
        .accessibilityAddTraits(.isButton)
        .accessibilityLabel("\(evento.title), \(evento.organization.name), \(hito.faltan) \(hito.para)")
    }
}

/// Los eventos más próximos en una ficha: se desliza de uno a otro y se toca para entrar.
struct FichaProximos: View {
    let hitos: [HitoEvento]
    let onAbrir: (String) -> Void

    @State private var visto: String?

    var body: some View {
        let vistos = Array(hitos.prefix(5))
        let actual = visto ?? vistos.first?.id
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(spacing: 0) {
                ForEach(vistos) { hito in
                    CartelEvento(hito: hito, abajo: vistos.count > 1 ? 28 : 15) { onAbrir(hito.evento.id) }
                        .containerRelativeFrame([.horizontal, .vertical])
                }
            }
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.paging)
        .scrollPosition(id: $visto)
        .overlay(alignment: .bottomLeading) {
            if vistos.count > 1 {
                HStack(spacing: 5) {
                    ForEach(vistos) { hito in
                        let puesto = hito.id == actual
                        Capsule().fill(.white.opacity(puesto ? 1 : 0.5)).frame(width: puesto ? 16 : 6, height: 6)
                    }
                }
                .padding(.leading, 15)
                .padding(.bottom, 13)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
            }
        }
        .clipShape(esquinaFicha)
    }
}

/// Título de una parte y, si aplica, su acción a la derecha.
struct TituloConAccion: View {
    let texto: String
    var accion: String?
    var onAccion: () -> Void = {}

    var body: some View {
        HStack {
            Text(texto).font(EbtTipo.modulo).foregroundStyle(EbtColors.paper).accessibilityAddTraits(.isHeader)
            Spacer(minLength: 8)
            if let accion {
                Button(action: onAccion) {
                    Text(accion).font(.subheadline.weight(.semibold)).foregroundStyle(EbtColors.enlace).frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
    }
}

/// Barras blancas de una ficha: un día sin venta deja su marca.
struct BarrasFicha: View {
    let valores: [Double]

    var body: some View {
        let tope = max(valores.max() ?? 0, 0.01)
        HStack(alignment: .bottom, spacing: 3) {
            ForEach(valores.indices, id: \.self) { i in
                let parte = CGFloat(max(valores[i], 0) / tope)
                Capsule()
                    .fill(.white.opacity(parte > 0 ? 1 : 0.32))
                    .frame(maxWidth: .infinity)
                    .frame(height: 32 * (parte > 0 ? max(0.14, parte) : 0.07))
            }
        }
        .frame(height: 32, alignment: .bottom)
        .padding(.horizontal, 15)
        .padding(.top, 14)
        .frame(maxHeight: .infinity, alignment: .top)
    }
}

/// Un renglón con su ícono 3D: lo que se atiende de vez en cuando.
struct FilaModulo: View {
    let icono: String
    let titulo: String
    var linea: String?
    var globo = 0
    let abrir: () -> Void

    var body: some View {
        Button(action: abrir) {
            HStack(spacing: 14) {
                EbtIcono3D(icono, size: 50)
                VStack(alignment: .leading, spacing: 2) {
                    Text(titulo).font(.body.weight(.semibold)).foregroundStyle(EbtColors.paper)
                    if let linea { Text(linea).font(.footnote).foregroundStyle(EbtColors.muted).lineLimit(2) }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                if globo > 0 {
                    EbtGlobo(n: globo)
                } else {
                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(EbtColors.faint)
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 8)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }
}
