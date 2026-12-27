import SwiftUI

/// La persona que entró: el círculo de arriba a la derecha. Su cuenta no vive en «Más».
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

extension EnvironmentValues {
    var cuenta: EbtCuenta? {
        get { self[LlaveCuenta.self] }
        set { self[LlaveCuenta.self] = newValue }
    }
}

/// Reparto de la barra de abajo.
enum EbtBarraInferior {
    /// Cinco lugares; cuatro en un teléfono angosto.
    static func lugares(_ ancho: CGFloat) -> Int { ancho < 360 ? 4 : 5 }

    /// Si todos caben van todos y no hay «Más»; si no, «Más» toma el último lugar y lleva solo los que no cupieron.
    static func repartir<T>(_ items: [T], lugares: Int) -> (barra: [T], mas: [T]) {
        if items.count <= lugares { return (items, []) }
        return (Array(items.prefix(lugares - 1)), Array(items.dropFirst(lugares - 1)))
    }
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
                if let bottomBarView { bottomBarView }
                if !ancho.grande, let pestanasView { pestanasView }
            }
        }
        .background(EbtColors.ink)
        .toolbar(.hidden, for: .navigationBar)
    }

    /// En un destino del menú lateral ya se ve dónde estás y cómo salir.
    private var conAtras: Bool { showBack && onBack != nil && !(ancho.grande && enMenu) }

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

    var id: String { route }

    init(route: String, label: String, icon: String) {
        self.route = route
        self.label = label
        self.icon = icon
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
            barra
        }
    }

    /// Acoplada a la orilla, con la pastilla de cromo en la activa.
    private var barra: some View {
        HStack(spacing: 0) {
            ForEach(tabs) { tab in
                let isSelected = tab.route == selected
                Button {
                    guard !isSelected else { return }
                    onSelect(tab.route)
                } label: {
                    VStack(spacing: 3) {
                        EbtModuleIcon(tab.icon, size: 23)
                            .foregroundStyle(isSelected ? EbtColors.sobreCromo : EbtColors.muted)
                            .frame(width: 56, height: 31)
                            .background { if isSelected { Capsule().fill(EbtColors.cromo) } }
                        Text(tab.label)
                            .font(.system(size: 13, weight: isSelected ? .semibold : .medium))
                            .foregroundStyle(isSelected ? EbtColors.paper : EbtColors.muted)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.label)
                .accessibilityAddTraits(isSelected ? [.isSelected] : [])
            }
        }
        .padding(.horizontal, 6)
        .padding(.top, 5)
        .background(EbtColors.ink.ignoresSafeArea(edges: .bottom))
        .overlay(alignment: .top) { EbtDivider() }
        .sensoryFeedback(.selection, trigger: selected)
    }
}
