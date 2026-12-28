import SwiftUI

struct EbtMenuItem: Identifiable, Hashable, Sendable {
    let key: String
    let label: String
    let icon: String

    var id: String { key }
}

struct EbtMenuGrupo: Identifiable, Hashable, Sendable {
    let id: String
    let label: String?
    let items: [EbtMenuItem]

    init(id: String, label: String?, items: [EbtMenuItem]) {
        self.id = id
        self.label = label
        self.items = items
    }

    init(_ group: ModuleGroup) {
        self.init(
            id: group.id,
            label: group.label,
            items: group.modules.filter { $0.dentroDe == nil }.map { EbtMenuItem(key: $0.key, label: $0.label, icon: $0.icon) }
        )
    }
}

/// Menú lateral de iPad, con el mismo orden y los mismos nombres que el panel
/// web. Con espacio (`amplio`) lleva los nombres al lado; si no, debajo del ícono.
struct EbtMenuLateral: View {

    let grupos: [EbtMenuGrupo]
    let activo: String?
    let amplio: Bool
    var titulo = "ExperienceBT"
    var subtitulo: String?
    var salirLabel = "Volver"
    var onSalir: (() -> Void)?
    var pie: [EbtMenuItem] = []
    let onSelect: (String) -> Void

    var body: some View {
        VStack(spacing: 0) {
            // La salida y de quién es el evento no se van al bajar por el menú.
            VStack(alignment: .leading, spacing: 2) {
                if let onSalir { salir(onSalir) }
                cabecera
            }
            .padding(.top, 14)
            .background(EbtColors.inkSoft.ignoresSafeArea(edges: .top))
            .zIndex(1)
            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(Array(grupos.enumerated()), id: \.element.id) { indice, grupo in
                        if amplio, let label = grupo.label {
                            Text(label)
                                .font(.footnote.weight(.medium))
                                .foregroundStyle(EbtColors.faint)
                                .padding(.leading, 10)
                                .padding(.top, indice == 0 ? 4 : 14)
                                .padding(.bottom, 4)
                        } else if indice > 0 {
                            Color.clear.frame(height: 10)
                        }
                        ForEach(grupo.items) { lugar($0) }
                    }
                }
                .padding(.bottom, 14)
            }
            .clipped()
            if !pie.isEmpty {
                EbtDivider()
                VStack(spacing: 2) { ForEach(pie) { lugar($0) } }
                    .padding(.vertical, 10)
            }
        }
        .padding(.horizontal, amplio ? 12 : 6)
        .frame(width: amplio ? 248 : 96)
        .background(EbtColors.inkSoft.ignoresSafeArea())
        .overlay(alignment: .trailing) {
            Rectangle().fill(EbtColors.border).frame(width: 1).ignoresSafeArea()
        }
    }

    private func salir(_ accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            HStack(spacing: 10) {
                Image(systemName: "chevron.left").font(.body.weight(.semibold))
                if amplio {
                    Text(salirLabel).font(.subheadline.weight(.medium))
                    Spacer(minLength: 0)
                }
            }
            .foregroundStyle(EbtColors.muted)
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, minHeight: 48)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(salirLabel)
    }

    private var cabecera: some View {
        HStack(spacing: 10) {
            EbtMark(size: 34)
            if amplio {
                VStack(alignment: .leading, spacing: 1) {
                    Text(titulo)
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                        .lineLimit(2)
                    if let subtitulo, !subtitulo.isEmpty {
                        Text(subtitulo)
                            .font(.footnote)
                            .foregroundStyle(EbtColors.muted)
                            .lineLimit(1)
                    }
                }
                Spacer(minLength: 0)
            }
        }
        .padding(.horizontal, amplio ? 8 : 0)
        .padding(.top, 4)
        .padding(.bottom, 12)
        .frame(maxWidth: .infinity)
    }

    private func lugar(_ item: EbtMenuItem) -> some View {
        let esActivo = item.key == activo
        return Button {
            onSelect(item.key)
        } label: {
            Group {
                if amplio {
                    HStack(spacing: 10) {
                        icono(item.icon)
                        Text(item.label)
                            .font(.body.weight(esActivo ? .semibold : .regular))
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                        Spacer(minLength: 0)
                    }
                    .foregroundStyle(esActivo ? EbtColors.sobreCromo : EbtColors.paper)
                    .padding(.horizontal, 10)
                    .frame(minHeight: 48)
                } else {
                    VStack(spacing: 3) {
                        icono(item.icon)
                        Text(item.label)
                            .font(.footnote)
                            .lineLimit(2)
                            .multilineTextAlignment(.center)
                    }
                    .foregroundStyle(esActivo ? EbtColors.sobreCromo : EbtColors.muted)
                    .padding(.horizontal, 2)
                    .padding(.vertical, 8)
                    .frame(maxWidth: .infinity, minHeight: 64)
                }
            }
            .background(esActivo ? AnyShapeStyle(EbtColors.cromo) : AnyShapeStyle(Color.clear))
            .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(item.label)
        .accessibilityAddTraits(esActivo ? [.isSelected] : [])
    }

    private func icono(_ nombre: String) -> some View {
        EbtModuleIcon(nombre, size: 25)
    }
}
