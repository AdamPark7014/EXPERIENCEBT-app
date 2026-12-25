import SwiftUI

/// Las cuatro pestañas de la app ExperienceBT, con el evento, su compra y su día apilados encima. El color del cliente solo
/// aparece ahí dentro.
struct PilaPlataforma: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.colorScheme) private var esquema

    var body: some View {
        @Bindable var m = modelo
        NavigationStack(path: $m.rutas) {
            Group {
                switch m.pestana {
                case .buscar: Buscar()
                case .cartera: MisBoletos()
                case .cuenta: Cuenta()
                case .inicio, .comprar, .info: InicioEbt()
                }
            }
            // «Atrás» desde un evento dice a dónde se vuelve.
            .navigationTitle(ConfigCliente.nombrePlataforma)
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: Ruta.self) { ruta in
                destino(ruta)
            }
        }
    }

    @ViewBuilder private func destino(_ ruta: Ruta) -> some View {
        let oscuro = esquema == .dark
        switch ruta {
        case let .evento(host, slug):
            DetalleEvento(host: host, slug: slug).environment(\.paleta, modelo.paleta(de: host, oscuro: oscuro))
        case .comprar:
            Comprar(apilado: true).environment(\.paleta, modelo.paleta(de: modelo.hostCompra, oscuro: oscuro))
        case .dia:
            Info().navigationBarTitleDisplayMode(.inline).environment(\.paleta, modelo.paleta(de: modelo.hostCompra, oscuro: oscuro))
        }
    }
}

let tintaCromo = Color(hex: 0x14171C)

/// Barra flotante: la pestaña activa es una placa de cromo, como el logo.
struct BarraPlataforma: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    @Binding var pestana: Pestana
    let pendientes: Int

    var body: some View {
        HStack(spacing: 0) {
            ForEach([Pestana.inicio, .buscar, .cartera, .cuenta], id: \.self) { t in
                let activa = t == pestana
                let n = t == .cartera && !activa ? pendientes : 0
                Button {
                    if t == .buscar { modelo.filtroBuscar = nil }
                    withAnimation(Movimiento.corto(quieto)) { pestana = t }
                } label: {
                    VStack(spacing: 2) {
                        Image(systemName: activa ? t.iconoActivo : t.icono)
                            .font(.system(size: 19, weight: .semibold))
                            .frame(width: 44, height: 26)
                            .overlay(alignment: .topTrailing) { if n > 0 { Globo(n: n).offset(x: 4, y: -6) } }
                        Text(t.titulo).font(Tipo.pestana(activa)).lineLimit(1).minimumScaleFactor(0.85)
                    }
                    .foregroundStyle(activa ? tintaCromo : p.apagado)
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .background {
                        if activa {
                            Capsule().fill(Cromo.sutil).overlay(Capsule().strokeBorder(Color.white.opacity(0.7), lineWidth: 1))
                        }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(n > 0 ? "\(t.titulo), \(n) por ver" : t.titulo)
                .accessibilityShowsLargeContentViewer { Label(t.titulo, systemImage: t.icono) }
                .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(6)
        .dynamicTypeSize(...DynamicTypeSize.large)
        .background {
            Capsule().fill(p.superficie)
                .shadow(color: .black.opacity(p.oscuro ? 0 : 0.14), radius: 16, y: 6)
                .overlay { if p.oscuro { Capsule().strokeBorder(p.linea, lineWidth: 1) } }
        }
        .padding(.horizontal, Medida.l).padding(.top, Medida.l).padding(.bottom, Medida.xs)
        .background {
            LinearGradient(stops: [.init(color: p.fondo.opacity(0), location: 0), .init(color: p.fondo, location: 0.35)],
                           startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea(edges: .bottom)
        }
        .sensoryFeedback(.selection, trigger: pestana)
    }
}

/// Menú lateral del iPad: los mismos cuatro lugares que la barra, con la activa en su placa de cromo.
struct RielPlataforma: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.ancho) private var ancho
    let pendientes: Int

    var body: some View {
        let amplio = ancho.doble
        VStack(spacing: 6) {
            HStack(spacing: 10) {
                Image("ebt_marca").resizable().scaledToFit().frame(width: 34, height: 34).accessibilityHidden(true)
                if amplio {
                    Text(ConfigCliente.nombrePlataforma).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                        .lineLimit(1).minimumScaleFactor(0.8)
                    Spacer(minLength: 0)
                }
            }
            .padding(.leading, amplio ? Medida.s : 0).padding(.bottom, 18)
            ForEach([Pestana.inicio, .buscar, .cartera, .cuenta], id: \.self) { t in lugar(t, amplio: amplio) }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, amplio ? 14 : Medida.s).padding(.vertical, 18)
        .frame(width: ancho.riel)
        .frame(maxHeight: .infinity)
        .background(p.superficie.ignoresSafeArea())
        .overlay(alignment: .trailing) { Rectangle().fill(p.linea).frame(width: 1).ignoresSafeArea() }
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .sensoryFeedback(.selection, trigger: modelo.pestana)
    }

    private func lugar(_ t: Pestana, amplio: Bool) -> some View {
        let activa = t == modelo.pestana
        let n = t == .cartera && !activa ? pendientes : 0
        let forma = RoundedRectangle(cornerRadius: 18, style: .continuous)
        let pila = amplio ? AnyLayout(HStackLayout(spacing: Medida.s)) : AnyLayout(VStackLayout(spacing: 2))
        return Button {
            if t == .buscar { modelo.filtroBuscar = nil }
            // Desde un evento abierto, el menú regresa a su lugar.
            modelo.rutas = []
            modelo.pestana = t
        } label: {
            pila {
                Image(systemName: activa ? t.iconoActivo : t.icono).font(.system(size: 20, weight: .semibold))
                    .frame(width: 44, height: 28)
                    .overlay(alignment: .topTrailing) { if n > 0, !amplio { Globo(n: n).offset(x: 2, y: -6) } }
                Text(t.titulo).font(amplio ? Tipo.renglon() : Tipo.pestana(activa)).lineLimit(1).minimumScaleFactor(0.8)
                if amplio {
                    Spacer(minLength: 0)
                    if n > 0 { Globo(n: n).padding(.trailing, 12) }
                }
            }
            .foregroundStyle(activa ? tintaCromo : (amplio ? p.texto : p.apagado))
            .frame(maxWidth: .infinity, minHeight: amplio ? 52 : 64)
            .background { if activa { forma.fill(Cromo.sutil).overlay(forma.strokeBorder(Color.white.opacity(0.7), lineWidth: 1)) } }
            .contentShape(forma)
        }
        .buttonStyle(.plain)
        .hoverEffect(.highlight)
        .accessibilityLabel(n > 0 ? "\(t.titulo), \(n) por ver" : t.titulo)
        .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
    }
}

/// Iniciales en una moneda de cromo.
struct AvatarCromo: View {
    let nombre: String
    let lado: CGFloat

    private var letras: String {
        let base = nombre.split(separator: "@").first.map(String.init) ?? nombre
        return base.split(whereSeparator: { $0 == " " || $0 == "." }).filter { $0.lowercased() != "de" }
            .prefix(2).compactMap { $0.first.map(String.init) }.joined().uppercased()
    }

    var body: some View {
        Text(letras).font(lado > 50 ? Tipo.seccion() : Tipo.nota()).foregroundStyle(tintaCromo)
            .frame(width: lado, height: lado)
            .background(Circle().fill(Cromo.degradado))
            .overlay(Circle().strokeBorder(Color.white.opacity(0.8), lineWidth: 1))
            .dynamicTypeSize(...DynamicTypeSize.large)
            .accessibilityHidden(true)
    }
}

/// Categorías de la API: ícono y si se enseñan en Inicio.
enum CategoriaEbt {
    static func modulo(_ clave: String) -> String {
        switch clave.uppercased() {
        case "MUSIC": "musica"
        case "SPORTS": "trofeo"
        case "THEATER": "mascara"
        case "COMEDY", "STANDUP": "eventos"
        case "FESTIVAL": "rueda"
        case "FAMILY": "ninos"
        case "CONFERENCE": "equipo"
        case "WORKSHOP": "estrella"
        case "CINEMA": "camara"
        default: "comprar"
        }
    }
}

/// Un evento de la cartelera general: foto, nombre, cuándo y en qué ciudad, y desde cuánto.
struct FilaCartelera: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let evento: Evento

    private var cuandoYDonde: String {
        var cuando: String?
        if let i = evento.startsAt {
            let varios = evento.endsAt.map { $0 > i && Falta.variosDias(i, $0) } ?? false
            cuando = varios ? Formato.rangoFechas(i, evento.endsAt) : Formato.diaCorto(i)
        }
        return [cuando, evento.venue?.city ?? evento.venue?.name].compactMap { $0 }.joined(separator: ", ")
    }

    /// «A la venta» es lo normal: solo se dice lo que cambia algo (últimos, preventa, muy pronto, agotado).
    private var precioYEstado: String {
        let estado = EstadoPastilla(evento: evento)?.texto
        let precio = evento.precioMin.map { "desde " + Formato.pesos($0) }
        let s = [estado == "A la venta" ? nil : estado, precio].compactMap { $0 }.joined(separator: ", ")
        return s.prefix(1).uppercased() + s.dropFirst()
    }

    var body: some View {
        HStack(spacing: Medida.m) {
            if !letra.isAccessibilitySize {
                Color.clear.frame(width: 74, height: 74)
                    .overlay { ImagenCliente(ref: evento.imagenRef(host: evento.tenant?.host ?? "")) }
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(evento.title).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(2)
                if !cuandoYDonde.isEmpty { Text(cuandoYDonde).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2) }
                if !precioYEstado.isEmpty { Text(precioYEstado).font(Tipo.dato(14)).foregroundStyle(p.texto).padding(.top, 2) }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: Medida.s)
            FlechaFila()
        }
        .padding(Medida.m)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
    }
}

/// Abre el evento; mantener presionado comparte o guarda.
struct AbreEvento<Contenido: View>: View {
    @Environment(Modelo.self) private var modelo
    let evento: Evento
    var estilo: Estilo = .tarjeta
    @ViewBuilder let contenido: Contenido
    enum Estilo { case tarjeta, fila }

    var body: some View {
        let host = modelo.hostDe(evento)
        let guardado = modelo.esFavorito(host: host, slug: evento.slug)
        let textoGuardar = guardado ? "Quitar de Guardados" : "Guardar"
        Group {
            if estilo == .fila {
                Button(action: abrir) { contenido }.buttonStyle(PresionFila())
            } else {
                Button(action: abrir) { contenido }.buttonStyle(Presionable())
            }
        }
        .contextMenu {
            if let url = URL(string: "https://\(host)/events/\(evento.slug)") {
                ShareLink(item: url, message: Text(evento.title)) { Label("Compartir", systemImage: "square.and.arrow.up") }
            }
            Button { modelo.alternarFavorito(evento, host: host) } label: { Label(textoGuardar, systemImage: guardado ? "heart.slash" : "heart") }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(LecturaEvento.texto(evento) + (guardado ? ", guardado" : ""))
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { abrir() }
        .accessibilityAction(named: Text(textoGuardar)) { modelo.alternarFavorito(evento, host: host) }
    }

    private func abrir() { modelo.abrirEvento(host: modelo.hostDe(evento), slug: evento.slug) }
}

/// Lista de eventos en una sola superficie; en iPad, o si se pide `conFotos`, cuadrícula.
struct ListaCartelera: View {
    @Environment(\.ancho) private var ancho
    let eventos: [Evento]
    var conFotos = false

    var body: some View {
        if ancho.grande || conFotos { RejillaEventos(eventos: eventos) } else { lista }
    }

    private var lista: some View {
        LazyVStack(spacing: 0) {
            ForEach(Array(eventos.enumerated()), id: \.element.id) { i, e in
                if i > 0 { DivisorFila(sangria: 98) }
                AbreEvento(evento: e, estilo: .fila) { FilaCartelera(evento: e) }
            }
        }
        .tarjeta(radio: Medida.radioPase)
    }
}

/// Tres filas grises mientras llega la cartelera.
struct EsqueletoCartelera: View {
    @Environment(\.paleta) private var p
    var body: some View {
        VStack(spacing: Medida.m) {
            ForEach(0..<3, id: \.self) { _ in
                RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).fill(p.superficie2).frame(height: 98)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Cargando eventos")
    }
}
