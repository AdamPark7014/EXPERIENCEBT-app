import SwiftUI

/// Inicio de ExperienceBT: lo próximo a lo que se puede ir, de cualquier organizador. Primero lo propio (el trabajo de hoy
/// o el boleto que sigue), luego el cartel grande, las categorías que de verdad tienen eventos y la lista.
struct InicioEbt: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.ancho) private var ancho
    @Environment(\.paleta) private var p
    /// Cuántos eventos lista Inicio antes de mandar a Buscar.
    private let enInicio = 6

    var body: some View {
        let eventos = modelo.cartelera.eventos
        let destacados = Array(eventos.filter { !$0.cancelado && $0.imagenRef(host: "x") != nil }.prefix(5))
        let categorias = modelo.categorias.map(\.key).filter { $0 != "OTHER" }
        let siguiente = modelo.pagadas.min { ($0.iniciaEvento ?? .distantFuture) < ($1.iniciaEvento ?? .distantFuture) }
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                // En iPad el logo y la cuenta viven en el menú lateral.
                if !ancho.grande { marca }
                Text("¿Qué quieres vivir?").font(Tipo.titulo()).tracking(Tipo.apretado(34)).foregroundStyle(p.texto)
                    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                    .accessibilityAddTraits(.isHeader)
                    .padding(.horizontal, Medida.margen).padding(.top, ancho.grande ? Medida.l : Medida.s).padding(.bottom, Medida.l)

                if case let .lista(_, sinRed, actualizada) = modelo.cartelera, sinRed {
                    FranjaInfo(icono: "wifi.slash", titulo: "Sin conexión",
                               detalle: (actualizada.map { "Cartelera de \(Formato.hace($0)). " } ?? "") + "Tus boletos siguen disponibles.")
                        .padding(.horizontal, Medida.margen).padding(.bottom, Medida.l)
                }
                let trabajo = modelo.cuenta?.puesto.trabaja == true
                if trabajo || siguiente != nil {
                    let pila = ancho.grande ? AnyLayout(HStackLayout(alignment: .top, spacing: Medida.l)) : AnyLayout(VStackLayout(spacing: Medida.l))
                    pila {
                        if trabajo, let puesto = modelo.cuenta?.puesto {
                            Button { modelo.verComoPublico = false } label: {
                                CarteraFilaCompra(modulo: "equipo", titulo: "Volver a mi trabajo", detalle: puesto.nombre) { FlechaFila() }
                            }
                            .buttonStyle(PresionFila())
                            .tarjeta(radio: Medida.radioPase)
                        }
                        if let siguiente { CarteraFilaCompacta(orden: siguiente) }
                    }
                    .padding(.horizontal, Medida.margen).padding(.bottom, Medida.l)
                }
                if !destacados.isEmpty { Destacados(eventos: destacados) }
                if categorias.count >= 2 {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(alignment: .top, spacing: 2) { ForEach(categorias, id: \.self) { categoria($0) } }
                    }
                    .contentMargins(.horizontal, Medida.m, for: .scrollContent)
                    .padding(.top, Medida.xl)
                }
                if !modelo.semana.isEmpty { semana }
                proximos(eventos)
            }
            .padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
        .refreshable { await modelo.recargar() }
    }

    private var marca: some View {
        HStack(spacing: 10) {
            Image("ebt_marca").resizable().scaledToFit().frame(width: 32, height: 32).accessibilityHidden(true)
            Text(ConfigCliente.nombrePlataforma).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            Spacer(minLength: Medida.s)
            Button { modelo.pestana = .cuenta } label: {
                Group {
                    if let c = modelo.cuenta {
                        AvatarCromo(nombre: c.nombre.isEmpty ? c.correo : c.nombre, lado: 40)
                    } else {
                        Image(systemName: "person").font(.system(size: 18, weight: .semibold)).foregroundStyle(p.texto)
                            .frame(width: 40, height: 40).background(Circle().fill(p.superficie))
                    }
                }
                .frame(width: Medida.toque, height: Medida.toque)
                .contentShape(Circle())
            }
            .buttonStyle(Presionable())
            .accessibilityLabel(modelo.cuenta == nil ? "Entrar a tu cuenta" : "Tu cuenta")
        }
        .padding(.leading, Medida.margen).padding(.trailing, Medida.l).padding(.top, Medida.s)
    }

    private func categoria(_ clave: String) -> some View {
        Button { modelo.buscar(clave) } label: {
            VStack(spacing: Medida.xs) {
                Icono3D(modulo: CategoriaEbt.modulo(clave), lado: 60)
                Text(ChipsCategoria.nombre(clave)).font(Tipo.nota()).foregroundStyle(p.texto).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(width: 88).padding(.vertical, Medida.s)
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }

    private var semana: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            TituloBloque(texto: "Esta semana").padding(.horizontal, Medida.margen)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: Medida.m) {
                    ForEach(modelo.semana) { e in AbreEvento(evento: e) { TarjetaSemanaEbt(evento: e) } }
                }
                .padding(.vertical, Medida.s)
            }
            .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
        }
        .padding(.top, Medida.xl)
    }

    @ViewBuilder private func proximos(_ eventos: [Evento]) -> some View {
        switch modelo.cartelera {
        case .cargando:
            EsqueletoCartelera().padding(.horizontal, Medida.margen)
        case let .error(mensaje, sinRed):
            VStack(alignment: .leading, spacing: Medida.m) {
                FranjaInfo(icono: sinRed ? "wifi.slash" : "exclamationmark.triangle", titulo: sinRed ? "Sin conexión" : "No cargó la cartelera", detalle: mensaje)
                BotonTonal(texto: "Reintentar", icono: "arrow.clockwise") { Task { await modelo.recargar() } }
            }
            .padding(.horizontal, Medida.margen)
        case .lista:
            if eventos.isEmpty {
                FranjaInfo(icono: "calendar", titulo: "Aún no hay eventos a la venta",
                           detalle: "Los que se publiquen aparecerán aquí. Desliza hacia abajo para revisar.")
                    .padding(.horizontal, Medida.margen)
            } else {
                HStack {
                    TituloBloque(texto: "Próximos eventos")
                    if eventos.count > enInicio { BotonTexto(texto: "Ver todos") { modelo.buscar(nil) }.fixedSize() }
                }
                .frame(minHeight: Medida.toque)
                .padding(.leading, Medida.margen).padding(.trailing, Medida.s).padding(.top, Medida.xl).padding(.bottom, Medida.s)
                ListaCartelera(eventos: Array(eventos.prefix(enInicio))).padding(.horizontal, Medida.margen)
            }
        }
    }
}

/// Los carteles grandes: uno por página, con la orilla del siguiente a la vista.
private struct Destacados: View {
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

private struct Destacado: View {
    @Environment(\.ancho) private var ancho
    let evento: Evento

    private var detalle: String {
        [evento.startsAt.map { Formato.rangoFechas($0, evento.endsAt).replacingOccurrences(of: " · ", with: ", ") }, evento.venue?.city]
            .compactMap { $0 }.joined(separator: "\n")
    }

    var body: some View {
        let forma = RoundedRectangle(cornerRadius: 28, style: .continuous)
        Color(hex: 0x14171C)
            .aspectRatio(ancho.doble ? 2.3 : ancho.grande ? 1.75 : 0.94, contentMode: .fit)
            .overlay { ImagenCliente(ref: evento.imagenRef(host: evento.tenant?.host ?? "")) }
            .overlay {
                LinearGradient(stops: [
                    .init(color: .black.opacity(0.1), location: 0), .init(color: .clear, location: 0.42),
                    .init(color: .black.opacity(0.72), location: 0.72), .init(color: .black.opacity(0.92), location: 1),
                ], startPoint: .top, endPoint: .bottom)
            }
            .overlay(alignment: .topLeading) {
                if let e = EstadoPastilla(evento: evento) { PastillaVidrio(texto: e.texto, icono: e.icono).padding(Medida.l) }
            }
            .overlay(alignment: .bottom) {
                HStack(alignment: .bottom, spacing: Medida.m) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(evento.title).font(Tipo.heroe(ancho.grande ? 36 : 27)).tracking(Tipo.apretado(ancho.grande ? 36 : 27)).foregroundStyle(Color.white)
                            .lineLimit(3).minimumScaleFactor(0.8)
                        Text(detalle).font(Tipo.secundario()).foregroundStyle(Color(hex: 0xDDE1E6))
                    }
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    // El cartel entero abre el evento; la píldora dice para qué.
                    Text(evento.puedeComprar && !evento.agotado ? "Boletos" : "Ver evento").font(Tipo.renglon()).foregroundStyle(Color.white)
                        .lineLimit(1).fixedSize()
                        .padding(.horizontal, 18).padding(.vertical, 12)
                        .background(Capsule().fill(Paleta.degradadoCta))
                }
                .padding(ancho.grande ? 28 : 18)
            }
            .clipShape(forma)
            .contentShape(forma)
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
}

private struct TarjetaSemanaEbt: View {
    @Environment(\.paleta) private var p
    let evento: Evento

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color.clear.frame(width: 200, height: 130)
                .overlay { ImagenCliente(ref: evento.imagenRef(host: evento.tenant?.host ?? "")) }
                .clipped()
            VStack(alignment: .leading, spacing: Medida.xs) {
                if let d = evento.startsAt { Text(Formato.diaCorto(d)).font(Tipo.dato(13, relativeTo: .caption)).foregroundStyle(p.apagado) }
                Text(evento.title).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading)
            }
            .padding(Medida.m)
        }
        .frame(width: 200, alignment: .leading)
        .tarjeta()
    }
}
