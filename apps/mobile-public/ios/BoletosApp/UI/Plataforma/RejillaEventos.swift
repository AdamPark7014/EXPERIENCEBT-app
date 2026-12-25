import SwiftUI

/// La cartelera en iPad: tarjetas con foto, dos por renglón en vertical y tres en horizontal.
struct RejillaEventos: View {
    @Environment(\.ancho) private var ancho
    let eventos: [Evento]

    var body: some View {
        let columnas = ancho.doble ? 3 : 2
        LazyVStack(spacing: Medida.l) {
            ForEach(Array(stride(from: 0, to: eventos.count, by: columnas)), id: \.self) { i in
                let renglon = Array(eventos[i..<min(i + columnas, eventos.count)])
                HStack(alignment: .top, spacing: Medida.l) {
                    ForEach(renglon) { e in AbreEvento(evento: e) { TarjetaCartelera(evento: e) } }
                    ForEach(renglon.count..<columnas, id: \.self) { _ in Color.clear.frame(maxWidth: .infinity, maxHeight: 1) }
                }
                // Las tarjetas de un renglón miden lo mismo aunque un título ocupe dos líneas.
                .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

private struct TarjetaCartelera: View {
    @Environment(\.paleta) private var p
    let evento: Evento

    private var cuandoYDonde: String {
        var cuando: String?
        if let i = evento.startsAt {
            let varios = evento.endsAt.map { $0 > i && Falta.variosDias(i, $0) } ?? false
            cuando = varios ? Formato.rangoFechas(i, evento.endsAt) : Formato.diaCorto(i)
        }
        return [cuando, evento.venue?.city ?? evento.venue?.name].compactMap { $0 }.joined(separator: ", ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color(hex: 0x14171C)
                .aspectRatio(1.6, contentMode: .fit)
                .overlay { ImagenCliente(ref: evento.imagenRef(host: evento.tenant?.host ?? "")) }
                .clipped()
                .overlay(alignment: .topLeading) {
                    // «A la venta» es lo normal: solo se dice lo que cambia algo.
                    if let e = EstadoPastilla(evento: evento), e.texto != "A la venta" {
                        PastillaVidrio(texto: e.texto, icono: e.icono).padding(Medida.m)
                    }
                }
            VStack(alignment: .leading, spacing: 2) {
                Text(evento.title).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto).lineLimit(2)
                if !cuandoYDonde.isEmpty { Text(cuandoYDonde).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2) }
                if let precio = evento.precioMin, precio > 0 {
                    Text("Desde " + Formato.pesos(precio)).font(Tipo.dato(14)).foregroundStyle(p.texto).padding(.top, Medida.s - 2)
                }
            }
            .multilineTextAlignment(.leading)
            .padding(.horizontal, Medida.l).padding(.vertical, 14)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .tarjeta(radio: Medida.radioPase)
        .contentShape(Rectangle())
    }
}
