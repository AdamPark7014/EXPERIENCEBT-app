import SwiftUI

/*
 * Sistema de diseno de la app. Todo lo que pinta una pantalla sale de aqui;
 * ninguna pantalla declara colores ni radios propios. Si falta una pieza, se
 * anade aqui y la usan todas.
 *
 * Los nombres son los mismos que en `EbtComponents.kt` de Android para que una
 * pantalla se pueda leer en paralelo en los dos repositorios.
 */

// MARK: - Superficie

/// Fondo de pantalla completa. No trae "tirar para recargar": eso lo pone cada
/// pantalla en su propia `List` o `ScrollView` con `.refreshable`, que es donde
/// SwiftUI lo espera.
struct EbtScreen<Content: View>: View {
    private let content: Content

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        ZStack {
            EbtColors.ink.ignoresSafeArea()
            content
        }
    }
}

private struct LlaveEnTarjeta: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    /// Dentro de una tarjeta las filas van juntas, separadas por una línea.
    var enTarjeta: Bool {
        get { self[LlaveEnTarjeta.self] }
        set { self[LlaveEnTarjeta.self] = newValue }
    }
}

struct EbtCard<Content: View>: View {
    /// Ocupa todo el alto que le ofrezcan: cifras parejas en un mismo renglón.
    private var llena = false
    private let padding: CGFloat
    private let action: (() -> Void)?
    private let content: Content

    init(padding: CGFloat = EbtDimens.gutter, llena: Bool = false, action: (() -> Void)? = nil, @ViewBuilder content: () -> Content) {
        self.padding = padding
        self.llena = llena
        self.action = action
        self.content = content()
    }

    private var card: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            content
        }
        .environment(\.enTarjeta, true)
        .padding(padding)
        .frame(maxWidth: .infinity, maxHeight: llena ? .infinity : nil, alignment: .topLeading)
        .superficie()
        .contentShape(RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
    }

    var body: some View {
        if let action {
            Button(action: action) { card }
                .buttonStyle(.plain)
        } else {
            card
        }
    }
}

struct EbtSectionHeader<Trailing: View>: View {
    private let title: String
    private let subtitle: String?
    private let trailing: Trailing

    init(_ title: String, subtitle: String? = nil, @ViewBuilder trailing: () -> Trailing) {
        self.title = title
        self.subtitle = subtitle
        self.trailing = trailing()
    }

    var body: some View {
        HStack(alignment: .center) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.title3.weight(.bold))
                    .foregroundStyle(EbtColors.paper)
                if let subtitle, !subtitle.isEmpty {
                    Text(subtitle)
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                }
            }
            Spacer(minLength: EbtDimens.gapSmall)
            trailing
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

extension EbtSectionHeader where Trailing == EmptyView {
    init(_ title: String, subtitle: String? = nil) {
        self.init(title, subtitle: subtitle) { EmptyView() }
    }
}

struct EbtEyebrow: View {
    private let text: String

    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(EbtColors.muted)
    }
}

// MARK: - Datos

struct EbtKpi: View {
    private let label: String
    private let value: String
    private let hint: String?
    private let tone: EbtTone

    init(label: String, value: String, hint: String? = nil, tone: EbtTone = .neutral) {
        self.label = label
        self.value = value
        self.hint = hint
        self.tone = tone
    }

    @Environment(\.enTarjeta) private var enTarjeta

    var body: some View {
        // Dentro de una tarjeta la cifra va suelta: caja dentro de caja solo mete ruido.
        if enTarjeta {
            VStack(alignment: .leading, spacing: 3) { cifra }
                .padding(.vertical, 4)
                .frame(maxWidth: .infinity, alignment: .topLeading)
        } else {
            EbtCard(llena: true) { cifra }
        }
    }

    @ViewBuilder
    private var cifra: some View {
            Text(label)
                .font(.footnote.weight(.medium))
                .foregroundStyle(EbtColors.muted)
            Text(value)
                .font(EbtTipo.cifra)
                .foregroundStyle(EbtColors.paper)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            if let hint, !hint.isEmpty {
                Text(hint)
                    .font(.caption)
                    .foregroundStyle(tone == .neutral ? EbtColors.faint : tone.fg)
            }
    }
}

struct EbtChip: View {
    private let text: String
    private let tone: EbtTone

    init(_ text: String, tone: EbtTone = .neutral) {
        self.text = text
        self.tone = tone
    }

    var body: some View {
        Text(text)
            .font(.caption2.weight(.semibold))
            .foregroundStyle(tone.fg)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(tone.bg)
            .clipShape(Capsule())
    }
}

/// Filtro de una fila de opciones. El elegido va lleno en plata: se tiene que
/// ver de lejos cuál está puesto.
struct EbtFilterChip: View {
    private let text: String
    private let isSelected: Bool
    private let action: () -> Void

    init(_ text: String, isSelected: Bool, action: @escaping () -> Void) {
        self.text = text
        self.isSelected = isSelected
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            Text(text)
                .font(.subheadline.weight(.medium))
                .lineLimit(1)
                .foregroundStyle(isSelected ? EbtColors.ink : EbtColors.paper)
                .padding(.horizontal, 14)
                .frame(minHeight: 34)
                .background(isSelected ? EbtColors.silver : EbtColors.surface)
                .clipShape(Capsule())
                .overlay(Capsule().stroke(isSelected ? EbtColors.silver : EbtColors.borderStrong, lineWidth: 1))
                .frame(minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
    }
}

struct EbtStatusDot: View {
    private let tone: EbtTone

    init(_ tone: EbtTone) { self.tone = tone }

    var body: some View {
        Circle()
            .fill(tone.fg)
            .frame(width: 8, height: 8)
    }
}

/// Icono 3D de un modulo (`mod-*`) o, para gestos como «Más», un simbolo del sistema.
struct EbtModuleIcon: View {
    private let name: String
    private let size: CGFloat

    init(_ name: String, size: CGFloat) {
        self.name = name
        self.size = size
    }

    var body: some View {
        if name.hasPrefix("mod-") {
            Image(name)
                .resizable()
                .scaledToFit()
                .frame(width: size, height: size)
                .accessibilityHidden(true)
        } else {
            Image(systemName: name)
                .font(.system(size: 18))
                .frame(width: size, height: size)
        }
    }
}

/// Fila de lista con titulo, subtitulo, meta y galon. Toca toda la fila.
struct EbtRow<Trailing: View>: View {
    @Environment(\.enTarjeta) private var enTarjeta

    private let title: String
    private let subtitle: String?
    private let meta: String?
    private let icon: String?
    private let foto: String?
    private let action: (() -> Void)?
    private let showsChevron: Bool?
    private let trailing: Trailing

    init(
        title: String,
        subtitle: String? = nil,
        meta: String? = nil,
        icon: String? = nil,
        /// Foto del evento a la izquierda; "" pinta el degradado de la marca.
        foto: String? = nil,
        action: (() -> Void)? = nil,
        showsChevron: Bool? = nil,
        @ViewBuilder trailing: () -> Trailing
    ) {
        self.title = title
        self.subtitle = subtitle
        self.meta = meta
        self.icon = icon
        self.foto = foto
        self.action = action
        self.showsChevron = showsChevron
        self.trailing = trailing()
    }

    /// Por omision el galon sale cuando la fila lleva a algun sitio y no hay
    /// nada mas a la derecha. Quien pone contenido a la derecha y ademas quiere
    /// galon lo pide explicitamente.
    private var wantsChevron: Bool {
        if let showsChevron { return showsChevron }
        return action != nil && Trailing.self == EmptyView.self
    }

    private var row: some View {
        HStack(spacing: EbtDimens.gap) {
            if let foto {
                EbtFotoEvento(url: foto)
                    .frame(width: 56, height: 56)
                    .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
            } else if let icon {
                if icon.hasPrefix("mod-") {
                    EbtModuleIcon(icon, size: 44)
                } else {
                    Image(systemName: icon)
                        .font(.system(size: 18))
                        .foregroundStyle(EbtColors.silver)
                        .frame(width: 36, height: 36)
                        .background(EbtColors.surfaceHigh)
                        .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
                }
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                if let subtitle, !subtitle.isEmpty {
                    Text(subtitle)
                        .font(.footnote)
                        .multilineTextAlignment(.leading)
                        .foregroundStyle(EbtColors.muted)
                        .lineLimit(2)
                }
                if let meta, !meta.isEmpty {
                    Text(meta)
                        .font(.caption)
                        .foregroundStyle(EbtColors.faint)
                        .lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            trailing
            if wantsChevron {
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(EbtColors.faint)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 12)
        .frame(minHeight: EbtDimens.touch)
        .contentShape(Rectangle())
    }

    var body: some View {
        if !enTarjeta {
            // Una fila suelta sobre el fondo se pierde: fuera de una tarjeta, cada una lleva la suya.
            contenido
                .superficie()
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, 5)
        } else {
            contenido
        }
    }

    @ViewBuilder
    private var contenido: some View {
        if let action {
            Button(action: action) { row }
                .buttonStyle(.plain)
        } else {
            row
        }
    }
}

extension EbtRow where Trailing == EmptyView {
    init(
        title: String,
        subtitle: String? = nil,
        meta: String? = nil,
        icon: String? = nil,
        /// Foto del evento a la izquierda; "" pinta el degradado de la marca.
        foto: String? = nil,
        action: (() -> Void)? = nil,
        showsChevron: Bool? = nil
    ) {
        self.init(
            title: title,
            subtitle: subtitle,
            meta: meta,
            icon: icon,
            foto: foto,
            action: action,
            showsChevron: showsChevron
        ) { EmptyView() }
    }
}

/// Línea entre dos `EbtRow` de la misma tarjeta. Sueltas no la llevan: cada una ya es una tarjeta.
struct EbtRowDivider: View {
    @Environment(\.enTarjeta) private var enTarjeta

    var body: some View {
        if enTarjeta { EbtDivider() }
    }
}

struct EbtDivider: View {
    var body: some View {
        Rectangle()
            .fill(EbtColors.border)
            .frame(height: 1)
            .frame(maxWidth: .infinity)
    }
}

// MARK: - Estados
//
// Las cinco situaciones que toda pantalla tiene que saber pintar: cargando,
// vacio, error con reintento, sin permiso y sin conexion.

struct EbtLoading: View {
    private let message: String

    init(_ message: String = "Cargando…") { self.message = message }

    var body: some View {
        VStack(spacing: EbtDimens.gap) {
            ProgressView()
                .progressViewStyle(.circular)
                .tint(EbtColors.silver)
            Text(message)
                .font(.caption)
                .foregroundStyle(EbtColors.muted)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .padding(32)
    }
}

/// Bloque comun de los cuatro estados no felices.
private struct EbtStateBlock: View {
    let icon: String
    let title: String
    let message: String?
    let actionLabel: String?
    let onAction: (() -> Void)?
    let tone: EbtTone

    var body: some View {
        VStack(spacing: EbtDimens.gap) {
            Image(systemName: icon)
                .font(.system(size: 26))
                .foregroundStyle(tone.fg)
                .frame(width: 56, height: 56)
                .background(tone.bg)
                .clipShape(Circle())
            Text(title)
                .font(.headline)
                .foregroundStyle(EbtColors.paper)
                .multilineTextAlignment(.center)
            if let message, !message.isEmpty {
                Text(message)
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                    .multilineTextAlignment(.center)
            }
            if let actionLabel, let onAction {
                EbtSecondaryButton(actionLabel, action: onAction)
                    .padding(.top, 4)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(32)
    }
}

struct EbtEmpty: View {
    private let title: String
    private let message: String?
    private let actionLabel: String?
    private let onAction: (() -> Void)?

    init(_ title: String, body message: String? = nil, actionLabel: String? = nil, onAction: (() -> Void)? = nil) {
        self.title = title
        self.message = message
        self.actionLabel = actionLabel
        self.onAction = onAction
    }

    var body: some View {
        EbtStateBlock(
            icon: "tray",
            title: title,
            message: message,
            actionLabel: onAction == nil ? nil : actionLabel,
            onAction: onAction,
            tone: .neutral
        )
    }
}

struct EbtError: View {
    private let message: String
    private let onRetry: (() -> Void)?

    init(_ message: String, onRetry: (() -> Void)? = nil) {
        self.message = message
        self.onRetry = onRetry
    }

    var body: some View {
        EbtStateBlock(
            icon: "exclamationmark.triangle",
            title: "Algo falló",
            message: message,
            actionLabel: onRetry == nil ? nil : "Reintentar",
            onAction: onRetry,
            tone: .danger
        )
    }
}

struct EbtForbidden: View {
    private let what: String

    init(_ what: String = "esta sección") { self.what = what }

    var body: some View {
        EbtStateBlock(
            icon: "lock",
            title: "Sin permiso",
            message: "Tu cuenta no puede ver \(what). Pídele acceso a quien administra el evento.",
            actionLabel: nil,
            onAction: nil,
            tone: .warning
        )
    }
}

struct EbtOffline: View {
    private let pending: Int
    private let onRetry: (() -> Void)?

    init(pending: Int = 0, onRetry: (() -> Void)? = nil) {
        self.pending = pending
        self.onRetry = onRetry
    }

    var body: some View {
        EbtStateBlock(
            icon: "wifi.slash",
            title: "Sin conexión",
            message: pending > 0
                ? "Hay \(pending) operaciones guardadas que se enviarán al volver la red."
                : "Los datos se cargarán cuando vuelva la red.",
            actionLabel: onRetry == nil ? nil : "Reintentar",
            onAction: onRetry,
            tone: .warning
        )
    }
}

// MARK: - Acciones

struct EbtPrimaryButton: View {
    private let text: String
    private let isEnabled: Bool
    private let isLoading: Bool
    private let action: () -> Void

    init(_ text: String, isEnabled: Bool = true, isLoading: Bool = false, action: @escaping () -> Void) {
        self.text = text
        self.isEnabled = isEnabled
        self.isLoading = isLoading
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            ZStack {
                if isLoading {
                    ProgressView()
                        .progressViewStyle(.circular)
                        .tint(EbtColors.paper)
                } else {
                    Text(text).font(.body.weight(.semibold))
                }
            }
            .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
            .foregroundStyle(isEnabled && !isLoading ? Color.white : EbtColors.faint)
            .background(isEnabled && !isLoading ? AnyShapeStyle(EbtColors.cta) : AnyShapeStyle(EbtColors.surfaceHigh))
            .clipShape(Capsule())
        }
        .buttonStyle(.plain)
        .disabled(!isEnabled || isLoading)
    }
}

/// La opcion elegida de un grupo (entrada o salida, este evento o todos). No es
/// una accion: va en plata, no en verde.
struct EbtSelectedButton: View {
    private let text: String
    private let action: () -> Void

    init(_ text: String, action: @escaping () -> Void) {
        self.text = text
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            Text(text)
                .font(.body.weight(.semibold))
                .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
                .foregroundStyle(EbtColors.ink)
                .background(EbtColors.silver)
                .clipShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(.isSelected)
    }
}

struct EbtSecondaryButton: View {
    private let text: String
    private let icon: String?
    private let isEnabled: Bool
    private let action: () -> Void

    init(_ text: String, icon: String? = nil, isEnabled: Bool = true, action: @escaping () -> Void) {
        self.text = text
        self.icon = icon
        self.isEnabled = isEnabled
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            HStack(spacing: EbtDimens.gapSmall) {
                if let icon { EbtModuleIcon(icon, size: 26) }
                Text(text)
            }
                .font(.body.weight(.semibold))
                .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
                .foregroundStyle(isEnabled ? EbtColors.paper : EbtColors.faint)
                .padding(.horizontal, EbtDimens.gutter)
                .overlay(Capsule().strokeBorder(EbtColors.borderStrong, lineWidth: 1))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .disabled(!isEnabled)
    }
}

struct EbtDangerButton: View {
    private let text: String
    private let isEnabled: Bool
    private let action: () -> Void

    init(_ text: String, isEnabled: Bool = true, action: @escaping () -> Void) {
        self.text = text
        self.isEnabled = isEnabled
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            Text(text)
                .font(.body.weight(.medium))
                .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
                .foregroundStyle(isEnabled ? EbtColors.danger : EbtColors.faint)
                .padding(.horizontal, EbtDimens.gutter)
                .overlay(Capsule().strokeBorder(EbtColors.danger.opacity(0.5), lineWidth: 1))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .disabled(!isEnabled)
    }
}

struct EbtTextButton: View {
    private let text: String
    private let action: () -> Void

    init(_ text: String, action: @escaping () -> Void) {
        self.text = text
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            Text(text)
                .font(.subheadline.weight(.medium))
                .foregroundStyle(EbtColors.silver)
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Formularios

struct EbtTextField: View {
    private let label: String
    @Binding private var text: String
    private let error: String?
    private let hint: String?
    private let isSecure: Bool
    private let isEnabled: Bool
    private let keyboard: UIKeyboardType
    private let contentType: UITextContentType?
    private let submitLabel: SubmitLabel
    private let onSubmit: (() -> Void)?
    /// El foco lo tiene que declarar la pantalla (`@FocusState private var x: Bool`)
    /// y pasarlo aqui: aplicar `.focused` por fuera de este componente no llega
    /// al campo real que hay dentro.
    private let focused: FocusState<Bool>.Binding?

    init(
        _ label: String,
        text: Binding<String>,
        error: String? = nil,
        hint: String? = nil,
        isSecure: Bool = false,
        isEnabled: Bool = true,
        keyboard: UIKeyboardType = .default,
        contentType: UITextContentType? = nil,
        submitLabel: SubmitLabel = .next,
        focused: FocusState<Bool>.Binding? = nil,
        onSubmit: (() -> Void)? = nil
    ) {
        self.label = label
        self._text = text
        self.error = error
        self.hint = hint
        self.isSecure = isSecure
        self.isEnabled = isEnabled
        self.keyboard = keyboard
        self.contentType = contentType
        self.submitLabel = submitLabel
        self.focused = focused
        self.onSubmit = onSubmit
    }

    @ViewBuilder
    private var inputField: some View {
        if isSecure {
            SecureField("", text: $text)
        } else {
            TextField("", text: $text)
        }
    }

    @ViewBuilder
    private var focusableField: some View {
        if let focused {
            inputField.focused(focused)
        } else {
            inputField
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label)
                .font(.caption.weight(.medium))
                .foregroundStyle(error == nil ? EbtColors.muted : EbtColors.danger)
            focusableField
            .font(.body)
            .foregroundStyle(EbtColors.paper)
            .keyboardType(keyboard)
            .textContentType(contentType)
            .textInputAutocapitalization(keyboard == .emailAddress ? .never : .sentences)
            .autocorrectionDisabled(keyboard == .emailAddress)
            .submitLabel(submitLabel)
            .onSubmit { onSubmit?() }
            .disabled(!isEnabled)
            .padding(.horizontal, 12)
            .frame(minHeight: EbtDimens.touch)
            .background(EbtColors.inkSoft)
            .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous)
                    .stroke(error == nil ? EbtColors.borderStrong : EbtColors.danger, lineWidth: 1)
            )
            if let error, !error.isEmpty {
                Text(error)
                    .font(.caption2)
                    .foregroundStyle(EbtColors.danger)
            } else if let hint, !hint.isEmpty {
                Text(hint)
                    .font(.caption2)
                    .foregroundStyle(EbtColors.faint)
            }
        }
    }
}

/// Barra fina de estado de red / sincronizacion, siempre visible en operacion.
struct EbtSyncBar: View {
    private let text: String
    private let tone: EbtTone
    private let action: (() -> Void)?

    init(_ text: String, tone: EbtTone = .neutral, action: (() -> Void)? = nil) {
        self.text = text
        self.tone = tone
        self.action = action
    }

    /// Todo bien es lo normal: basta el punto verde. El color de fondo es para lo que hay que atender.
    private var bien: Bool { tone == .success }

    private var bar: some View {
        HStack(spacing: EbtDimens.gapSmall) {
            EbtStatusDot(tone)
            Text(text)
                .font(.caption.weight(.medium))
                .foregroundStyle(bien ? EbtColors.muted : tone.fg)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 6)
        .frame(maxWidth: .infinity)
        .background(bien ? Color.clear : tone.bg)
        .contentShape(Rectangle())
    }

    var body: some View {
        if let action {
            Button(action: action) { bar }
                .buttonStyle(.plain)
        } else {
            bar
        }
    }
}

/// Marca: el boleto de ExperienceBT, siempre sobre negro para que la plata se
/// vea igual en claro y en oscuro.
struct EbtMark: View {
    private let size: CGFloat

    init(size: CGFloat = 40) {
        self.size = size
    }

    var body: some View {
        Image("ebt_marca")
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .clipShape(RoundedRectangle(cornerRadius: size * 0.225, style: .continuous))
            .accessibilityHidden(true)
    }
}
