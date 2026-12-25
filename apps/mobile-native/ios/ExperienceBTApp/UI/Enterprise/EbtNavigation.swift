import SwiftUI

/// La persona que entró: el círculo de arriba a la derecha. Su cuenta no vive en «Más».
struct EbtCuenta {
    let nombre: String
    let abrir: () -> Void
}

private struct LlaveCuenta: EnvironmentKey { static var defaultValue: EbtCuenta? { nil } }

extension EnvironmentValues {
    var cuenta: EbtCuenta? {
        get { self[LlaveCuenta.self] }
        set { self[LlaveCuenta.self] = newValue }
    }
}

/// Reparto de la barra de abajo. La misma cuenta que el panel web (`bottom-bar-fit.ts`) y que Android.
enum EbtBarraInferior {
    /// 5 lugares en un iPhone normal, 6 en uno grande.
    static func lugares(_ ancho: CGFloat) -> Int {
        let orilla: CGFloat = ancho <= 400 ? 16 : 8
        return max(2, Int((ancho - orilla * 2 + 8) / (58 + 8)))
    }

    /// Si todos caben van todos y no hay «Más»; si no, «Más» toma el último lugar y lleva solo los que no cupieron.
    static func repartir<T>(_ items: [T], lugares: Int) -> (barra: [T], mas: [T]) {
        if items.count <= lugares { return (items, []) }
        return (Array(items.prefix(lugares - 1)), Array(items.dropFirst(lugares - 1)))
    }
}

/// Marco de toda pantalla: titulo grande, contexto debajo (el evento en el que
/// estas) y una sola salida, atras. Espejo de `EbtModuleScaffold` de Android.
///
/// Uso:
///
///     EbtModuleScaffold(title: "Órdenes", context: evento.title, onBack: cerrar) {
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
                header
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
        let iniciales = cuenta.nombre.split(separator: " ").prefix(2).compactMap(\.first).map { String($0).uppercased() }.joined()
        return Button(action: cuenta.abrir) {
            Text(iniciales.isEmpty ? "·" : iniciales)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(EbtColors.paper)
                .frame(width: 44, height: 44)
                .superficie(Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .padding(.trailing, 8)
        .accessibilityLabel("Tu cuenta")
    }

    private var header: some View {
        HStack(spacing: EbtDimens.gap) {
            if conAtras, let onBack {
                Button(action: onBack) {
                    Image(systemName: "chevron.left")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(EbtColors.paper)
                        .frame(width: 44, height: 44)
                        .superficie(Circle())
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Volver")
            }
            VStack(alignment: .leading, spacing: 1) {
                Text(title)
                    .font(EbtTipo.pantalla)
                    .foregroundStyle(EbtColors.paper)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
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
        .padding(.leading, EbtDimens.gutter)
        .padding(.trailing, EbtDimens.gapSmall)
        .padding(.top, 6)
        .padding(.bottom, 8)
        .frame(maxWidth: .infinity, minHeight: 64)
        .background(EbtColors.ink)
    }
}

struct EbtTab: Identifiable, Hashable, Sendable {
    let route: String
    let label: String
    /// Icono 3D (`mod-*`) o simbolo del sistema.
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

    /// Capsula flotante con la activa en cromo: la misma barra que la app del publico.
    private var barra: some View {
        HStack(spacing: 0) {
            ForEach(tabs) { tab in
                let isSelected = tab.route == selected
                Button {
                    guard !isSelected else { return }
                    onSelect(tab.route)
                } label: {
                    VStack(spacing: 2) {
                        EbtModuleIcon(tab.icon, size: 28)
                        Text(tab.label)
                            .font(.caption2.weight(isSelected ? .semibold : .medium))
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                    }
                    .foregroundStyle(isSelected ? EbtColors.sobreCromo : EbtColors.muted)
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .background {
                        if isSelected {
                            Capsule().fill(EbtColors.cromo)
                                .overlay(Capsule().strokeBorder(Color.white.opacity(0.7), lineWidth: 1))
                        }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.label)
                .accessibilityAddTraits(isSelected ? [.isSelected] : [])
            }
        }
        .padding(6)
        .dynamicTypeSize(...DynamicTypeSize.large)
        .superficie(Capsule())
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.top, 8)
        .padding(.bottom, 4)
        .background(EbtColors.ink)
        .sensoryFeedback(.selection, trigger: selected)
    }
}
