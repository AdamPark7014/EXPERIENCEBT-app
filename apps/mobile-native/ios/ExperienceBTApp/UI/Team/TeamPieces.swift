import SwiftUI

/*
 * Piezas compartidas por las cinco pantallas de equipo. Espejo de
 * `TeamPieces.kt`. Nada de esto declara color propio: todo sale de EbtColors.
 */

/// Los cinco estados obligatorios en un solo sitio: cargando, sin permiso, sin
/// conexión, error con reintento y vacío. Ninguna pantalla se queda en blanco.
struct TeamStateHost<Content: View>: View {

    let loading: Bool
    let forbidden: Bool
    let offline: Bool
    let error: String?
    let isEmpty: Bool
    let loadingMessage: String
    let forbiddenWhat: String
    let emptyTitle: String
    let emptyBody: String
    var emptyActionLabel: String?
    var onEmptyAction: (() -> Void)?
    let onRetry: () -> Void
    @ViewBuilder let content: () -> Content

    var body: some View {
        if loading {
            EbtLoading(loadingMessage)
        } else if forbidden {
            EbtForbidden(forbiddenWhat)
        } else if offline {
            EbtOffline(onRetry: onRetry)
        } else if let error {
            EbtError(error, onRetry: onRetry)
        } else if isEmpty {
            EbtEmpty(emptyTitle, body: emptyBody, actionLabel: emptyActionLabel, onAction: onEmptyAction)
        } else {
            content()
        }
    }
}

struct ChoiceChip: View {

    let text: String
    let isSelected: Bool
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            EbtChip(text, tone: isSelected ? .brand : .neutral)
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
    }
}

/// Selector de organización: solo aparece cuando el usuario alcanza varias.
struct OrgSelectorBar: View {

    let organizations: [OrgRef]
    let selectedId: String?
    let onSelect: (String) -> Void

    var body: some View {
        if organizations.count >= 2 {
            VStack(alignment: .leading, spacing: 6) {
                EbtEyebrow("Organización")
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: EbtDimens.gapSmall) {
                        ForEach(organizations) { org in
                            ChoiceChip(text: org.name, isSelected: org.id == selectedId) {
                                onSelect(org.id)
                            }
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 8)
        }
    }
}

struct TeamSectionCard<Content: View>: View {

    let title: String
    var subtitle: String?
    @ViewBuilder let content: () -> Content

    var body: some View {
        EbtCard {
            EbtSectionHeader(title, subtitle: subtitle)
            VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                content()
            }
            .padding(.top, EbtDimens.gap)
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 6)
    }
}

struct OriginChip: View {

    let origin: PermissionOrigin

    var body: some View {
        switch origin {
        case .base: EbtChip("Del rol", tone: .neutral)
        case .granted: EbtChip("Concedido", tone: .success)
        case .revoked: EbtChip("Retirado", tone: .danger)
        case .absent: EmptyView()
        }
    }
}

/// Permisos del catálogo, agrupados, con su origen a la vista.
///
/// La misma lista sirve para leer (`isEditable = false`) y para editar: un solo
/// interruptor por permiso, porque «conceder» y «retirar» son las dos caras de
/// encender y apagar sobre la base del rol.
struct PermissionStateList: View {

    let catalog: PermissionCatalog
    let base: Set<String>
    let draft: PolicyDraft
    let isEditable: Bool
    var showsOrigin: Bool = true
    var onToggle: (String) -> Void = { _ in }

    var body: some View {
        let effective = draft.effective(base: base)
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(catalog.groupedEntries().enumerated()), id: \.element.id) { index, group in
                EbtEyebrow(group.label)
                    .padding(.top, index > 0 ? EbtDimens.gap : 0)
                ForEach(group.entries) { entry in
                    row(entry, isOn: effective.contains(entry.key))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row(_ entry: PermissionEntry, isOn: Bool) -> some View {
        Button {
            guard isEditable else { return }
            onToggle(entry.key)
        } label: {
            HStack(spacing: EbtDimens.gapSmall) {
                Image(systemName: isOn ? "checkmark.square.fill" : "square")
                    .font(.system(size: 20))
                    .foregroundStyle(isOn ? EbtColors.silver : EbtColors.borderStrong)
                VStack(alignment: .leading, spacing: 1) {
                    Text(entry.label)
                        .font(.subheadline)
                        .foregroundStyle(isOn ? EbtColors.paper : EbtColors.muted)
                        .multilineTextAlignment(.leading)
                    if let hint = entry.hint, !hint.isEmpty {
                        Text(hint)
                            .font(.caption)
                            .foregroundStyle(EbtColors.faint)
                            .multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: EbtDimens.gapSmall)
                if showsOrigin {
                    OriginChip(origin: draft.origin(of: entry.key, base: base))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .frame(minHeight: EbtDimens.touch)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!isEditable)
        .accessibilityLabel(entry.label)
        .accessibilityValue(isOn ? "Concedido" : "Sin conceder")
    }
}

struct TeamSwitchRow: View {

    let title: String
    var subtitle: String?
    let isOn: Bool
    let isEnabled: Bool
    let onChange: (Bool) -> Void

    var body: some View {
        HStack(spacing: EbtDimens.gapSmall) {
            VStack(alignment: .leading, spacing: 1) {
                Text(title)
                    .font(.body)
                    .foregroundStyle(EbtColors.paper)
                if let subtitle, !subtitle.isEmpty {
                    Text(subtitle)
                        .font(.caption)
                        .foregroundStyle(EbtColors.muted)
                }
            }
            Spacer(minLength: EbtDimens.gapSmall)
            Toggle("", isOn: Binding(get: { isOn }, set: { onChange($0) }))
                .labelsHidden()
                .tint(EbtColors.silver)
                .disabled(!isEnabled)
        }
        .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(title)
    }
}

struct TeamRadioRow: View {

    let title: String
    var subtitle: String?
    let isSelected: Bool
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: EbtDimens.gapSmall) {
                Image(systemName: isSelected ? "largecircle.fill.circle" : "circle")
                    .font(.system(size: 20))
                    .foregroundStyle(isSelected ? EbtColors.silver : EbtColors.borderStrong)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title)
                        .font(.body)
                        .foregroundStyle(EbtColors.paper)
                        .multilineTextAlignment(.leading)
                    if let subtitle, !subtitle.isEmpty {
                        Text(subtitle)
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                            .multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
    }
}

struct TeamCheckRow: View {

    let title: String
    var subtitle: String?
    let isOn: Bool
    let isEnabled: Bool
    let onChange: (Bool) -> Void

    var body: some View {
        Button {
            onChange(!isOn)
        } label: {
            HStack(spacing: EbtDimens.gapSmall) {
                Image(systemName: isOn ? "checkmark.square.fill" : "square")
                    .font(.system(size: 20))
                    .foregroundStyle(isOn ? EbtColors.silver : EbtColors.borderStrong)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title)
                        .font(.body)
                        .foregroundStyle(EbtColors.paper)
                        .multilineTextAlignment(.leading)
                    if let subtitle, !subtitle.isEmpty {
                        Text(subtitle)
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                            .multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!isEnabled)
    }
}

/// Hoja de edición casi a pantalla completa: los formularios de permisos no
/// caben en un diálogo estándar y partirlos en pasos esconde el efecto de lo que
/// marcas.
struct TeamSheet<Content: View>: View {

    let title: String
    var subtitle: String?
    var confirmLabel: String?
    var onConfirm: (() -> Void)?
    var isConfirmEnabled: Bool = true
    var busy: Bool = false
    var error: String?
    let onDismiss: () -> Void
    @ViewBuilder let content: () -> Content

    var body: some View {
        EbtScreen {
            VStack(spacing: 0) {
                EbtSectionHeader(title, subtitle: subtitle)
                    .padding(EbtDimens.gutter)
                EbtDivider()
                ScrollView {
                    VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                        content()
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.vertical, EbtDimens.gap)
                }
                if let error, !error.isEmpty {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(EbtColors.danger)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.vertical, 6)
                }
                EbtDivider()
                HStack(spacing: EbtDimens.gapSmall) {
                    if let confirmLabel, let onConfirm {
                        EbtSecondaryButton("Cancelar", isEnabled: !busy, action: onDismiss)
                        EbtPrimaryButton(confirmLabel, isEnabled: isConfirmEnabled, isLoading: busy, action: onConfirm)
                    } else {
                        EbtSecondaryButton("Cerrar", isEnabled: !busy, action: onDismiss)
                    }
                }
                .padding(EbtDimens.gutter)
            }
        }
        .interactiveDismissDisabled(busy)
    }
}
