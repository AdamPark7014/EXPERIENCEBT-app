import SwiftUI

/// Chrome de toda pantalla de consola: titulo, contexto (el evento en el que
/// estas), atras, y "volver al inicio" siempre a mano. Espejo de
/// `EbtModuleScaffold` de Android.
///
/// Es una barra propia y no la de `NavigationStack` porque tiene que enseñar dos
/// lineas —contexto encima, titulo debajo— y porque en las cuatro superficies el
/// gesto de salir no es "atras", es "vuelve al hub". Eso es lo que evita que el
/// usuario se pierda al entrar a un evento: sabe donde esta y como salir.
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
    private let onHome: (() -> Void)?
    private let content: Content

    fileprivate var actionsView: AnyView?
    fileprivate var topExtraView: AnyView?
    fileprivate var bottomBarView: AnyView?

    init(
        title: String,
        context: String? = nil,
        showBack: Bool = true,
        onBack: (() -> Void)? = nil,
        onHome: (() -> Void)? = nil,
        @ViewBuilder content: () -> Content
    ) {
        self.title = title
        self.context = context
        self.showBack = showBack
        self.onBack = onBack
        self.onHome = onHome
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

    var body: some View {
        VStack(spacing: 0) {
            header
            if let topExtraView { topExtraView }
            content
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            if let bottomBarView { bottomBarView }
        }
        .background(EbtColors.ink)
        .toolbar(.hidden, for: .navigationBar)
    }

    private var header: some View {
        HStack(spacing: EbtDimens.gapSmall) {
            if showBack, let onBack {
                Button(action: onBack) {
                    Image(systemName: "chevron.left")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(EbtColors.paper)
                        .frame(width: 40, height: 40)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Volver")
            }
            VStack(alignment: .leading, spacing: 1) {
                if let context, !context.isEmpty {
                    Text(context)
                        .font(.caption2)
                        .foregroundStyle(EbtColors.muted)
                        .lineLimit(1)
                }
                Text(title)
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                    .lineLimit(1)
            }
            Spacer(minLength: EbtDimens.gapSmall)
            if let actionsView { actionsView }
            if let onHome {
                Button(action: onHome) {
                    Image(systemName: "house")
                        .font(.body)
                        .foregroundStyle(EbtColors.muted)
                        .frame(width: 40, height: 40)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Inicio")
            }
        }
        .padding(.horizontal, showBack && onBack != nil ? 4 : EbtDimens.gutter)
        .padding(.vertical, 6)
        .frame(maxWidth: .infinity)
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

    init(tabs: [EbtTab], selected: String, onSelect: @escaping (String) -> Void) {
        self.tabs = tabs
        self.selected = selected
        self.onSelect = onSelect
    }

    var body: some View {
        HStack(spacing: 0) {
            ForEach(tabs) { tab in
                let isSelected = tab.route == selected
                Button {
                    guard !isSelected else { return }
                    onSelect(tab.route)
                } label: {
                    VStack(spacing: 3) {
                        EbtModuleIcon(tab.icon, size: 28)
                            .foregroundStyle(isSelected ? EbtColors.paper : EbtColors.muted)
                            .opacity(isSelected || !tab.icon.hasPrefix("mod-") ? 1 : 0.62)
                            .frame(width: 52, height: 32)
                            .background(isSelected ? EbtColors.borderStrong : Color.clear)
                            .clipShape(Capsule())
                        Text(tab.label)
                            .font(.caption2)
                            .foregroundStyle(isSelected ? EbtColors.paper : EbtColors.muted)
                            .lineLimit(1)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.label)
                .accessibilityAddTraits(isSelected ? [.isSelected] : [])
            }
        }
        .frame(maxWidth: .infinity)
        .background(EbtColors.inkSoft)
        .overlay(alignment: .top) { EbtDivider() }
    }
}
