import SwiftUI

/// La persona que entró: el círculo de arriba a la derecha. Su cuenta no vive en «Módulos».
struct EbtCuenta {
    let nombre: String
    let abrir: () -> Void

    var iniciales: String { nombre.iniciales }
}

extension String {
    /// «Producciones Ágora» → «PÁ»; «Feria de Puebla» → «FP»: las palabras de enlace no cuentan.
    var iniciales: String {
        let enlaces: Set<String> = ["de", "del", "la", "las", "el", "los", "y", "en"]
        let letras = split(separator: " ").filter { !enlaces.contains($0.lowercased()) }.prefix(2).compactMap(\.first).map { String($0).uppercased() }.joined()
        return letras.isEmpty ? "·" : letras
    }
}

private struct LlaveCuenta: EnvironmentKey { static var defaultValue: EbtCuenta? { nil } }

private struct LlaveBarra: EnvironmentKey { static var defaultValue: AnyView? { nil } }

extension EnvironmentValues {
    /// La barra de abajo de un evento: la pantalla es una de sus pestañas y no lleva flecha.
    var barra: AnyView? {
        get { self[LlaveBarra.self] }
        set { self[LlaveBarra.self] = newValue }
    }

    var cuenta: EbtCuenta? {
        get { self[LlaveCuenta.self] }
        set { self[LlaveCuenta.self] = newValue }
    }
}

/// Reparto de la barra de abajo.
enum EbtBarraInferior {
    /// Cinco lugares; cuatro en un teléfono angosto.
    static func lugares(_ ancho: CGFloat) -> Int { ancho < 360 ? 4 : 5 }

}

/// Marco de toda pantalla: un renglón con la salida, el título y sus acciones.
/// `context` va debajo del título y solo se pasa cuando hace falta para no
/// equivocarse: en taquilla, de qué evento se vende.
///
/// Uso:
///
///     EbtModuleScaffold(title: "Órdenes", onBack: cerrar) {
///         contenido
///     }
///     .actions { Button(...) }
///     .bottomBar { EbtBottomBar(...) }
struct EbtModuleScaffold<Content: View>: View {

    private let title: String
    private let context: String?
    private let showBack: Bool
    private let onBack: (() -> Void)?
    private let content: Content

    fileprivate var actionsView: AnyView?
    fileprivate var topExtraView: AnyView?
    fileprivate var bottomBarView: AnyView?
    fileprivate var pestanasView: AnyView?
    fileprivate var ocultarEncabezado = false

    @Environment(\.ancho) private var ancho
    @Environment(\.enMenu) private var enMenu
    @Environment(\.cuenta) private var cuenta
    @Environment(\.barra) private var barra

    init(
        title: String,
        context: String? = nil,
        showBack: Bool = true,
        onBack: (() -> Void)? = nil,
        @ViewBuilder content: () -> Content
    ) {
        self.title = title
        self.context = context
        self.showBack = showBack
        self.onBack = onBack
        self.content = content()
    }

    /// Botones a la derecha de la barra.
    func actions<A: View>(@ViewBuilder _ builder: () -> A) -> Self {
        var copy = self
        copy.actionsView = AnyView(builder())
        return copy
    }

    /// Franja justo debajo de la barra (estado de red, filtros, pestanas).
    func topExtra<A: View>(@ViewBuilder _ builder: () -> A) -> Self {
        var copy = self
        copy.topExtraView = AnyView(builder())
        return copy
    }

    func bottomBar<A: View>(@ViewBuilder _ builder: () -> A) -> Self {
        var copy = self
        copy.bottomBarView = AnyView(builder())
        return copy
    }

    /// La pantalla trae sus controles sobre la foto.
    func sinEncabezado(_ oculto: Bool) -> Self {
        var copy = self
        copy.ocultarEncabezado = oculto
        return copy
    }

    /// Un `EbtBottomBar`: abajo en iPhone, a la izquierda en iPad.
    func pestanas<A: View>(@ViewBuilder _ builder: () -> A) -> Self {
        var copy = self
        copy.pestanasView = AnyView(builder())
        return copy
    }

    var body: some View {
        HStack(spacing: 0) {
            if ancho.grande, let pestanasView { pestanasView }
            VStack(spacing: 0) {
                if !ocultarEncabezado { header }
                if let topExtraView { topExtraView }
                content
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    // La barra flota: lo de abajo pasa por detrás.
                    .safeAreaInset(edge: .bottom, spacing: 0) {
                        VStack(spacing: 0) {
                            if let bottomBarView { bottomBarView }
                            if !ancho.grande, let abajo = pestanasView ?? barra { abajo }
                        }
                    }
            }
        }
        .background(EbtColors.ink)
        .toolbar(.hidden, for: .navigationBar)
    }

    /// En un destino del menú lateral ya se ve dónde estás y cómo salir.
    private var conAtras: Bool { showBack && onBack != nil && barra == nil && !(ancho.grande && enMenu) }

    private func circulo(_ cuenta: EbtCuenta) -> some View {
        Button(action: cuenta.abrir) {
            Text(cuenta.iniciales)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(EbtColors.paper)
                .frame(width: 44, height: 44)
                .background(EbtColors.surfaceHigh, in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .padding(.trailing, 8)
        .accessibilityLabel("Tu cuenta")
    }

    private var header: some View {
        HStack(spacing: 4) {
            if conAtras, let onBack {
                Button(action: onBack) {
                    Image(systemName: "chevron.left")
                        .font(.title3.weight(.medium))
                        .foregroundStyle(EbtColors.paper)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Volver")
            }
            VStack(alignment: .leading, spacing: 0) {
                Text(title)
                    .font(conAtras ? EbtTipo.modulo : EbtTipo.pantalla)
                    .foregroundStyle(EbtColors.paper)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .accessibilityAddTraits(.isHeader)
                if let context, !context.isEmpty, context != title {
                    Text(context)
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                        .lineLimit(1)
                }
            }
            Spacer(minLength: EbtDimens.gapSmall)
            if let actionsView { actionsView }
            if let cuenta, !ancho.grande { circulo(cuenta) }
        }
        .padding(.leading, conAtras ? 6 : EbtDimens.gutter)
        .padding(.trailing, EbtDimens.gapSmall)
        .frame(maxWidth: .infinity, minHeight: 56)
        .background(EbtColors.ink)
    }
}

struct EbtTab: Identifiable, Hashable, Sendable {
    let route: String
    let label: String
    /// Clave de módulo (`mod-*`) o símbolo del sistema; se pinta de línea.
    let icon: String
    /// Lo que espera respuesta ahí.
    let globo: Int

    var id: String { route }

    init(route: String, label: String, icon: String, globo: Int = 0) {
        self.route = route
        self.label = label
        self.icon = icon
        self.globo = globo
    }
}

/// Barra inferior de una superficie. No usa `TabView` porque cada superficie
/// controla su propia pila y `TabView` obliga a montarlas todas a la vez: en
/// taquilla eso significa abrir la camara del escaner sin que nadie la pida.
struct EbtBottomBar: View {

    private let tabs: [EbtTab]
    private let selected: String
    private let onSelect: (String) -> Void
    @Environment(\.ancho) private var ancho
    /// Con el teclado abierto la barra se quita: taparía lo que se busca.
    @State private var conTeclado = false

    init(tabs: [EbtTab], selected: String, onSelect: @escaping (String) -> Void) {
        self.tabs = tabs
        self.selected = selected
        self.onSelect = onSelect
    }

    var body: some View {
        if ancho.grande {
            // Taquilla y puerta: siempre angosto, el espacio es para vender y escanear.
            EbtMenuLateral(
                grupos: [EbtMenuGrupo(id: "pestanas", label: nil, items: tabs.map { EbtMenuItem(key: $0.route, label: $0.label, icon: $0.icon) })],
                activo: selected,
                amplio: false,
                onSelect: onSelect
            )
        } else {
            Group { if conTeclado { Color.clear.frame(height: 0) } else { barra } }
                .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in conTeclado = true }
                .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in conTeclado = false }
        }
    }

    /// Una cápsula que flota sobre el contenido; la activa, en cromo.
    private var barra: some View {
        HStack(spacing: 0) {
            ForEach(tabs) { tab in
                let isSelected = tab.route == selected
                Button {
                    guard !isSelected else { return }
                    onSelect(tab.route)
                } label: {
                    VStack(spacing: 2) {
                        EbtModuleIcon(tab.icon, size: 23)
                            .overlay(alignment: .topTrailing) {
                                if tab.globo > 0 { Circle().fill(Color(ebtHex: 0xD92D3A)).frame(width: 10, height: 10).offset(x: 5, y: -2) }
                            }
                        Text(tab.label)
                            .font(.system(size: 12, weight: isSelected ? .semibold : .medium))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(isSelected ? EbtColors.sobreCromo : EbtColors.muted)
                    .padding(.horizontal, 2)
                    .frame(maxWidth: .infinity, minHeight: 56)
                    .background { if isSelected { Capsule().fill(EbtColors.cromo) } }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.globo > 0 ? "\(tab.label), \(tab.globo) sin leer" : tab.label)
                .accessibilityAddTraits(isSelected ? [.isSelected] : [])
            }
        }
        .padding(5)
        .background(Color(claro: 0xFFFFFF, oscuro: 0x17191D), in: Capsule())
        .overlay { Capsule().strokeBorder(EbtColors.border, lineWidth: 1) }
        .shadow(color: Color(ebtHex: 0x0B1A33, opacity: 0.18), radius: 14, y: 6)
        .padding(.horizontal, 14)
        .padding(.top, 12)
        .padding(.bottom, 4)
        .background {
            LinearGradient(stops: [.init(color: EbtColors.ink.opacity(0), location: 0), .init(color: EbtColors.ink, location: 0.5)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea(edges: .bottom)
        }
        .sensoryFeedback(.selection, trigger: selected)
    }
}
