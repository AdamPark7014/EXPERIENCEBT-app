import SwiftUI

/// La cartelera con fotos: dos tarjetas por renglón, tres en iPad horizontal.
struct RejillaEventos: View {
    @Environment(\.ancho) private var ancho
    let eventos: [Evento]

    var body: some View {
        let columnas = ancho.doble ? 3 : 2
        let aire = ancho.grande ? Medida.l : Medida.m
        LazyVStack(spacing: aire) {
            ForEach(Array(stride(from: 0, to: eventos.count, by: columnas)), id: \.self) { i in
                let renglon = Array(eventos[i..<min(i + columnas, eventos.count)])
                HStack(alignment: .top, spacing: aire) {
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
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.ancho) private var ancho
    let evento: Evento

    private var cuandoYDonde: String {
        var cuando: String?
        if let i = evento.startsAt {
            let varios = evento.endsAt.map { $0 > i && Falta.variosDias(i, $0, en: evento.timezone) } ?? false
            cuando = varios ? Formato.rangoFechas(i, evento.endsAt, en: evento.timezone) : Formato.diaCorto(i, en: evento.timezone)
        }
        return [cuando, evento.venue?.city ?? evento.venue?.name].compactMap { $0 }.joined(separator: ", ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color(hex: 0x14171C)
                .aspectRatio(ancho.grande ? 1.6 : 1.1, contentMode: .fit)
                .overlay { ImagenCliente(ref: evento.imagenRef(host: modelo.hostDe(evento)), nombre: evento.title, marca: evento.marca) }
                .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
                .overlay(alignment: .topLeading) {
                    // «A la venta» es lo normal: solo se dice lo que cambia algo.
                    if let e = EstadoPastilla(evento: evento), e.texto != "A la venta" {
                        PastillaFoto(texto: e.texto, icono: e.icono).padding(ancho.grande ? Medida.m : Medida.s)
                    }
                }
            VStack(alignment: .leading, spacing: 2) {
                Text(evento.title).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(2)
                if !cuandoYDonde.isEmpty { Text(cuandoYDonde).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2) }
                if !evento.agotado, let desde = modelo.textoDesde(evento) {
                    Text(desde).font(Tipo.secundario()).foregroundStyle(p.texto).padding(.top, 2)
                }
            }
            .multilineTextAlignment(.leading)
            .padding(.top, Medida.s).padding(.bottom, Medida.m)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .contentShape(Rectangle())
    }
}
