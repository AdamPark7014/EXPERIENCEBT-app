import SwiftUI

/// Lo que se ve donde un evento o un cliente no tiene foto, o no se pudo bajar: su inicial en grande sobre el color de su
/// marca (`marca`, o la de la paleta en uso). `discreto`: la inicial se va a la esquina, para llevar el nombre encima.
struct RespaldoEvento: View {
    @Environment(\.paleta) private var p
    let nombre: String
    var marca: ConfigCliente.Marca?
    var discreto = false

    var body: some View {
        LinearGradient(colors: colores, startPoint: .topLeading, endPoint: .bottomTrailing)
            .overlay {
                GeometryReader { g in
                    let lado = discreto ? min(g.size.height * 0.6, 150) : min(min(g.size.width, g.size.height) * 0.5, 120)
                    Text(Self.inicial(nombre))
                        .font(.custom(Tipo.titular, fixedSize: max(1, lado)))
                        .foregroundStyle(Color.white.opacity(discreto ? 0.3 : 0.95))
                        .fixedSize()
                        .padding(.trailing, discreto ? 20 : 0)
                        .frame(width: g.size.width, height: g.size.height, alignment: discreto ? .topTrailing : .center)
                }
            }
            .clipped()
            .accessibilityHidden(true)
    }

    /// Del color vivo de la marca a su tono hondo; la letra blanca se lee (≥ 4.5:1) en los dos. Una marca de grises se
    /// queda en el hondo.
    private var colores: [Color] {
        let vivo: String?
        let hondo: Color
        if let m = marca {
            vivo = MarcaCliente.colorAccion(primario: m.primario, secundario: m.secundario, acento: m.acento)
            hondo = Color(hexTexto: MarcaCliente.tokens(primario: m.primario, secundario: m.secundario, acento: m.acento, oscuro: false).profundo)
        } else {
            vivo = p.marca.flatMap { MarcaCliente.saturacion($0.acento) >= 0.28 ? $0.acento : nil }
            hondo = p.profundo
        }
        return [vivo.map { Color(hexTexto: MarcaCliente.asegurarContraste($0, "#ffffff", 4.5)) } ?? hondo, hondo]
    }

    /// La primera letra o cifra del nombre, en mayúscula.
    static func inicial(_ nombre: String) -> String {
        nombre.first { $0.isLetter || $0.isNumber }.map { String($0).uppercased() } ?? ""
    }
}
