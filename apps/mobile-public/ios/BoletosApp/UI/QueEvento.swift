import SwiftUI

/// De qué evento se trata, en un renglón: su foto, cuándo es y dónde. Con letra muy grande la foto se quita: el nombre
/// va primero.
struct QueEvento: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let pr: Presentacion
    var lado: CGFloat = 96
    /// Sin la miniatura cuando la foto ya va de fondo.
    var conFoto = true

    var body: some View {
        HStack(alignment: .center, spacing: Medida.l) {
            if conFoto, !letra.isAccessibilitySize {
                Color.clear.frame(width: lado, height: lado)
                    .overlay { ImagenCliente(ref: pr.portada, nombre: pr.titulo) }
                    .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(pr.titulo).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(3)
                if let fechas = pr.fechas, !fechas.isEmpty { Text(fechas).font(Tipo.secundario()).foregroundStyle(p.apagado) }
                if let lugar = pr.sede ?? pr.lugarCorto, !lugar.isEmpty {
                    Text(lugar).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2)
                }
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}
