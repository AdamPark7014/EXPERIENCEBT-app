import SwiftUI

/// Inicio de ExperienceBT: el boleto que sigue en una franja, el cartel grande, las categorías que de verdad tienen eventos
/// y los carriles.
struct InicioEbt: View {
    @Environment(Modelo.self) private var modelo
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
                CabeceraInicio(titulo: titulo(eventos)) { modelo.pestana = .cuenta }
                    .padding(.horizontal, Medida.margen).padding(.bottom, Medida.l)

                if case let .lista(_, sinRed, actualizada) = modelo.cartelera, sinRed {
                    FranjaInfo(icono: "wifi.slash", titulo: "Sin conexión",
                               detalle: (actualizada.map { "Cartelera de \(Formato.hace($0)). " } ?? "") + "Tus boletos siguen disponibles.")
                        .padding(.horizontal, Medida.margen).padding(.bottom, Medida.l)
                }
                let trabajo = modelo.cuenta?.puesto.trabaja == true
                if trabajo || siguiente != nil {
                    VStack(spacing: Medida.s) {
                        if trabajo, let puesto = modelo.cuenta?.puesto {
                            Button { modelo.verComoPublico = false } label: {
                                CarteraFilaCompra(icono: "briefcase", titulo: "Volver a mi trabajo", detalle: puesto.nombre) { FlechaFila() }
                            }
                            .buttonStyle(PresionFila())
                        }
                        if let siguiente { FranjaBoleto(orden: siguiente).frame(maxWidth: 560).frame(maxWidth: .infinity, alignment: .leading) }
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

    /// Si todo es en la misma ciudad, se dice.
    private func titulo(_ eventos: [Evento]) -> String {
        let ciudades = Set(eventos.map { $0.venue?.city ?? "" })
        return ciudades.count == 1 && ciudades.first?.isEmpty == false ? "Eventos en \(ciudades.first ?? "")" : "Eventos"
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
        VStack(alignment: .leading, spacing: Medida.xs) {
            EncabezadoCarril(titulo: "Esta semana") { modelo.buscar(nil) }
            Carril(eventos: modelo.semana)
        }
        .padding(.top, Medida.l)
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
                EncabezadoCarril(titulo: "Próximos eventos", verTodo: eventos.count > enInicio ? { modelo.buscar(nil) } : nil).padding(.top, Medida.l)
                ListaCartelera(eventos: Array(eventos.prefix(enInicio))).padding(.horizontal, Medida.margen)
            }
        }
    }
}
