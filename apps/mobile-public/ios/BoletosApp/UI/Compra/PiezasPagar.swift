import SwiftUI

/// Cuenta regresiva del apartado en la cabecera de Pagar. Solo existe con un apartado real; a 2 minutos o menos pasa
/// al color de aviso.
struct ComprarRelojChip: View {
    @Environment(\.paleta) private var p
    let vence: Date

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let faltan: Int = max(0, Int(vence.timeIntervalSince(ctx.date).rounded(.down)))
            let poco: Bool = faltan <= 120
            HStack(spacing: 6) {
                Image(systemName: poco ? "exclamationmark.circle.fill" : "clock")
                    .foregroundStyle(poco ? p.aviso : p.texto)
                    .accessibilityHidden(true)
                Text(Formato.minutosSegundos(faltan))
                    .font(Tipo.dato(14, relativeTo: .footnote)).foregroundStyle(poco ? p.aviso : p.texto)
                    .monospacedDigit()
            }
            .padding(.horizontal, Medida.m).frame(minHeight: 36)
            .background(Capsule().fill(p.superficie2))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(LecturaApartado.texto(faltan))
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

/// Qué se compra: foto, nombre, cuándo y los boletos en una línea. Solo datos que el evento trae.
struct ComprarResumenEvento: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let evento: Evento
    let boletos: String

    private var cuando: String? {
        guard let i = evento.startsAt else { return nil }
        if let f = evento.endsAt, f > i, Falta.variosDias(i, f, en: evento.timezone) { return Formato.rangoFechas(i, f, en: evento.timezone) }
        return "\(Formato.diaTitulo(i, en: evento.timezone)), \(Formato.horaSede(i, en: evento.timezone))"
    }

    var body: some View {
        HStack(alignment: .center, spacing: Medida.m) {
            Color.clear.frame(width: 72, height: 72)
                .overlay { ImagenCliente(ref: evento.imagenRef(host: modelo.hostCompra), nombre: evento.title) }
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(evento.title).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(3)
                    .accessibilityAddTraits(.isHeader)
                if let cuando { Text(cuando).font(Tipo.secundario()).foregroundStyle(p.apagado) }
                Text(boletos).font(Tipo.secundario()).foregroundStyle(p.apagado).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}
