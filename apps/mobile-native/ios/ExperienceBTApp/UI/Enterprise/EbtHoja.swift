import SwiftUI

/// Hoja de abajo para cambiar algo: título grande, X para cerrar y un solo botón
/// ancho. Mientras se guarda no se puede cerrar ni mandar dos veces. Las
/// confirmaciones destructivas cortas siguen siendo alertas.
struct EbtHoja<Content: View>: View {

    let titulo: String
    var subtitulo: String?
    /// `nil`: solo se mira y se cierra.
    var accion: String?
    var activa = true
    var cargando = false
    /// Lo que no se deshace: el botón va en rojo.
    var peligro = false
    var error: String?
    var onAccion: () -> Void = {}
    let onCerrar: () -> Void
    @ViewBuilder let contenido: () -> Content

    var body: some View {
        EbtScreen {
            VStack(spacing: 0) {
                HStack(alignment: .top, spacing: EbtDimens.gap) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(titulo).font(EbtTipo.pantalla).foregroundStyle(EbtColors.paper).accessibilityAddTraits(.isHeader)
                        if let subtitulo, !subtitulo.isEmpty { Text(subtitulo).font(.footnote).foregroundStyle(EbtColors.muted) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Button(action: onCerrar) {
                        Image(systemName: "xmark")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(EbtColors.paper)
                            .frame(width: 34, height: 34)
                            .background(EbtColors.surfaceHigh, in: Circle())
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .disabled(cargando)
                    .accessibilityLabel("Cerrar")
                }
                .padding(.leading, 20)
                .padding(.trailing, 10)
                .padding(.top, 20)
                .padding(.bottom, EbtDimens.gapSmall)
                ScrollView {
                    VStack(alignment: .leading, spacing: EbtDimens.gap) {
                        contenido()
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 20)
                    .padding(.vertical, EbtDimens.gapSmall)
                }
                VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                    if let error, !error.isEmpty { Text(error).font(.footnote).foregroundStyle(EbtColors.danger) }
                    if let accion {
                        if peligro { EbtDangerButton(cargando ? "Enviando…" : accion, isEnabled: activa && !cargando, action: onAccion) }
                        else { EbtPrimaryButton(accion, isEnabled: activa, isLoading: cargando, action: onAccion) }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.vertical, EbtDimens.gap)
            }
        }
        .interactiveDismissDisabled(cargando)
    }
}
