import SwiftUI

/// Los carteles grandes: uno por página, con la orilla del siguiente a la vista.
struct Destacados: View {
    @Environment(\.paleta) private var p
    @Environment(\.ancho) private var pantalla
    let eventos: [Evento]
    @State private var actual: String?

    var body: some View {
        VStack(spacing: Medida.m) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Medida.m) {
                    ForEach(eventos) { e in
                        AbreEvento(evento: e) { Destacado(evento: e) }
                            .containerRelativeFrame(.horizontal) { ancho, _ in
                                pantalla.grande ? ancho - (eventos.count > 1 ? 40 : 0) : min(520, ancho - (eventos.count > 1 ? 16 : 0))
                            }
                    }
                }
                .scrollTargetLayout()
            }
            .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
            .scrollTargetBehavior(.viewAligned)
            .scrollPosition(id: $actual)
            if eventos.count > 1 {
                HStack(spacing: 6) {
                    ForEach(eventos) { e in
                        let si = e.id == (actual ?? eventos.first?.id)
                        Capsule().fill(si ? p.texto : p.apagado.opacity(0.4)).frame(width: si ? 20 : 6, height: 6)
                    }
                }
                .accessibilityHidden(true)
            }
        }
    }
}

/// El cartel: la foto entera, nombre, fecha y sede, y «Desde $X». No lleva botón: todo él abre el evento.
private struct Destacado: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.ancho) private var ancho
    let evento: Evento

    private var detalle: String {
        let varios = evento.startsAt.flatMap { i in evento.endsAt.map { $0 > i && Falta.variosDias(i, $0, en: evento.timezone) } } ?? false
        let cuando = evento.startsAt.map { varios ? Formato.rangoFechas($0, evento.endsAt, en: evento.timezone) : Formato.diaTitulo($0, en: evento.timezone) }
        return [cuando, evento.venue?.name ?? evento.venue?.city].compactMap { $0 }.joined(separator: " · ")
    }

    var body: some View {
        let forma = RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous)
        let tam: CGFloat = ancho.grande ? 36 : 28
        Color(hex: 0x14171C)
            .aspectRatio(ancho.doble ? 2.3 : ancho.grande ? 1.75 : 0.98, contentMode: .fit)
            .overlay { ImagenCliente(ref: evento.imagenRef(host: modelo.hostDe(evento)), nombre: evento.title, marca: evento.marca, discreto: true) }
            .overlay {
                LinearGradient(stops: [
                    .init(color: .clear, location: 0.4), .init(color: .black.opacity(0.7), location: 0.75), .init(color: .black.opacity(0.9), location: 1),
                ], startPoint: .top, endPoint: .bottom)
            }
            .overlay(alignment: .topLeading) {
                // «A la venta» es lo normal: solo se dice lo que cambia algo.
                if let e = EstadoPastilla(evento: evento), e.texto != "A la venta" { PastillaFoto(texto: e.texto, icono: e.icono).padding(Medida.l) }
            }
            .overlay(alignment: .bottomLeading) {
                VStack(alignment: .leading, spacing: Medida.xs) {
                    Text(evento.title).font(Tipo.heroe(tam)).tracking(Tipo.apretado(tam)).foregroundStyle(Color.white)
                        .lineLimit(3).minimumScaleFactor(0.8)
                    Text(detalle).font(Tipo.fila()).foregroundStyle(Color.white.opacity(0.9)).lineLimit(2)
                    if !evento.agotado, !evento.cancelado, let desde = modelo.textoDesde(evento) {
                        Text(desde).font(Tipo.enlace()).foregroundStyle(Color(hex: 0x0B0D10))
                            .padding(.horizontal, 14).padding(.vertical, 8)
                            .background(Capsule().fill(.white))
                            .padding(.top, Medida.s)
                    }
                }
                .multilineTextAlignment(.leading)
                .padding(ancho.grande ? 28 : 20)
            }
            .clipShape(forma)
            .contentShape(forma)
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
}

/// Título de un carril o de una lista con «Ver todo».
struct EncabezadoCarril: View {
    let titulo: String
    var verTodo: (() -> Void)?

    var body: some View {
        HStack {
            TituloBloque(texto: titulo)
            Spacer(minLength: Medida.s)
            if let verTodo { BotonEnlace(texto: "Ver todo", accion: verTodo) }
        }
        .frame(minHeight: Medida.toque)
        .padding(.horizontal, Medida.margen)
    }
}

/// Fotos que corren de lado: nombre y fecha debajo, sin tarjeta.
struct Carril: View {
    let eventos: [Evento]

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(alignment: .top, spacing: Medida.m) {
                ForEach(eventos) { e in AbreEvento(evento: e) { TarjetaCarril(evento: e) } }
            }
            .scrollTargetLayout()
        }
        .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
        .scrollTargetBehavior(.viewAligned)
    }
}

private struct TarjetaCarril: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let evento: Evento

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Color.clear.frame(width: 172, height: 128)
                .overlay { ImagenCliente(ref: evento.imagenRef(host: modelo.hostDe(evento)), nombre: evento.title, marca: evento.marca) }
                .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
                .padding(.bottom, 6)
            Text(evento.title).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(2, reservesSpace: true)
            if let d = evento.startsAt { Text(Formato.diaCorto(d, en: evento.timezone)).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(1) }
        }
        .multilineTextAlignment(.leading)
        .frame(width: 172, alignment: .leading)
    }
}
