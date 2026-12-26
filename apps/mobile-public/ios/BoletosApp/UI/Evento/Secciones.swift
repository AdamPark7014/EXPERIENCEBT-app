import SwiftUI

// MARK: - Página IA del evento en nativo (ronda 9 §4.4)

/// Pestañas internas de la página: «Resumen · El evento · Cómo llegar · Preguntas» (las tres últimas solo si la
/// ficha trae contenido para ellas).
enum PestanaPagina: String, CaseIterable, Identifiable {
    case resumen, evento, llegar, preguntas
    var id: String { rawValue }
    var titulo: String {
        switch self {
        case .resumen: "Resumen"
        case .evento: "El evento"
        case .llegar: "Cómo llegar"
        case .preguntas: "Preguntas"
        }
    }
}

/// La ficha del evento: secciones de la IA en orden (las desconocidas no se pintan) o, si el cliente aún no publica o
/// la ficha es de una versión nueva, la página básica (boletos, cómo llegar y preguntas).
struct PaginaEvento: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let evento: Evento?
    let host: String
    /// `false` en eventos que no son el principal del cliente: no tienen ficha propia (solo los datos de discovery).
    let esPrincipal: Bool
    /// Dentro del evento: los boletos, la sede y el botón ya están en la pantalla.
    var conBarra = false
    var alComprar: (() -> Void)?
    @State private var pestana: PestanaPagina = .resumen

    private var pagina: PaginaIA? { esPrincipal ? modelo.cliente.pagina : nil }

    private var pestanas: [PestanaPagina] {
        guard let info = pagina?.info else { return [.resumen] }
        var r: [PestanaPagina] = [.resumen]
        if info.tieneEvento { r.append(.evento) }
        if info.tieneLlegar { r.append(.llegar) }
        if info.tienePreguntas || !(pagina?.preguntas ?? []).isEmpty { r.append(.preguntas) }
        return r
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xl) {
            if pestanas.count > 1 {
                SelectorPagina(opciones: pestanas, seleccion: $pestana)
                    .padding(.horizontal, Medida.margen)
            }
            switch pestana {
            case .resumen: resumen
            case .evento: InfoEvento(info: pagina?.info).padding(.horizontal, Medida.margen)
            case .llegar: InfoLlegar(evento: evento, info: pagina?.info, esPrincipal: esPrincipal).padding(.horizontal, Medida.margen)
            case .preguntas: InfoPreguntas(preguntas: pagina?.preguntas ?? [], reglas: pagina?.info?.rules ?? [])
                .padding(.horizontal, Medida.margen)
            }
        }
    }

    @ViewBuilder private var resumen: some View {
        let secciones = pagina?.seccionesVisibles ?? []
        if secciones.isEmpty {
            PaginaBasica(evento: evento, esPrincipal: esPrincipal, conBarra: conBarra, alComprar: alComprar)
        } else {
            ForEach(secciones) { s in
                SeccionVista(seccion: s, evento: evento, conBarra: conBarra, alComprar: alComprar)
                    .id(s.id)
            }
        }
        if pagina?.versionNueva == true {
            Link(destination: modelo.cliente.web) {
                FilaGrupo(icono: "safari", titulo: "Ver más en la web", accesorio: .externo)
            }
            .buttonStyle(PresionFila())
            .padding(.horizontal, Medida.margen)
        }
    }
}

/// Selector de las pestañas internas: mismo control neutro que Apariencia (≥ 44 pt por segmento).
struct SelectorPagina: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let opciones: [PestanaPagina]
    @Binding var seleccion: PestanaPagina

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Medida.s) {
                ForEach(opciones) { o in
                    let activa = o == seleccion
                    Button {
                        withAnimation(Movimiento.corto(quieto)) { seleccion = o }
                    } label: {
                        Text(o.titulo).font(activa ? Tipo.renglon() : Tipo.fila())
                            .foregroundStyle(activa ? p.fondo : p.texto)
                            .padding(.horizontal, Medida.l)
                            .frame(minHeight: 44)
                            .background(Capsule().fill(activa ? p.texto : p.superficie2))
                            .contentShape(Capsule())
                    }
                    .buttonStyle(Presionable())
                    .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
                }
            }
        }
        .sensoryFeedback(.selection, trigger: seleccion)
    }
}

// MARK: - Una sección

/// Pinta una sección por su `type`. Cada tipo es su propia vista (cuerpos chicos para el verificador de tipos).
struct SeccionVista: View {
    let seccion: PaginaIA.Seccion
    let evento: Evento?
    var conBarra = false
    var alComprar: (() -> Void)?

    var body: some View {
        switch seccion {
        case let .stats(_, items, note):
            SeccionCifras(items: items, nota: note)
        case let .highlights(_, variant, title, lead, image, items):
            SeccionDestacados(variante: variant, titulo: title, entrada: lead, imagen: image, items: items)
        case let .feature(_, title, accent, image, facts):
            SeccionFicha(titulo: title, acento: accent, imagen: image, datos: facts)
        case let .schedule(_, title, note, entries):
            SeccionProgramaFechas(titulo: title ?? "Programa", nota: note, entradas: entries, cartel: false)
        case let .lineup(_, title, note, entries):
            SeccionProgramaFechas(titulo: title ?? "Cartel", nota: note, entradas: entries, cartel: true)
        case let .tickets(_, title, perks, upcoming):
            if !conBarra || !perks.isEmpty || !upcoming.isEmpty {
                SeccionBoletos(titulo: conBarra ? (perks.isEmpty ? "Próximamente" : "Qué incluye") : title ?? "Boletos", beneficios: perks, proximos: upcoming, evento: conBarra ? nil : evento, alComprar: alComprar)
            }
        case let .arrive(_, title, image, hours, transport, faq, notice):
            if !conBarra || hours != nil || transport != nil || notice != nil || !faq.isEmpty {
                SeccionLlegar(titulo: title ?? "Cómo llegar", imagen: image, horario: hours, transporte: transport,
                          preguntas: faq, aviso: notice, conSede: !conBarra)
            }
        case let .gallery(_, title, lead):
            SeccionGaleria(titulo: title, entrada: lead)
        case let .band(_, title, lead, image):
            SeccionBanda(titulo: title, entrada: lead, imagen: image)
        case let .marquee(_, words):
            SeccionCinta(palabras: words)
        case let .cierre(_, title):
            if !conBarra { SeccionCierre(titulo: title, alComprar: alComprar) }
        case .desconocida:
            EmptyView()
        }
    }
}

/// Encabezado de sección (título 22 + entrada opcional), con rasgo de encabezado para el lector.
private struct EncabezadoSeccion: View {
    @Environment(\.paleta) private var p
    let titulo: String?
    var entrada: String?

    var body: some View {
        if titulo != nil || entrada != nil {
            VStack(alignment: .leading, spacing: Medida.xs) {
                if let titulo { TituloBloque(texto: titulo) }
                if let entrada {
                    Text(entrada).font(Tipo.secundario()).foregroundStyle(p.apagado)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }
}

private struct SeccionCifras: View {
    @Environment(\.paleta) private var p
    let items: [PaginaIA.Cifra]
    let nota: String?

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.s) {
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .top, spacing: Medida.s) { celdas }
                VStack(alignment: .leading, spacing: Medida.m) { celdas }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let nota { Text(nota).font(Tipo.nota()).foregroundStyle(p.apagado) }
        }
        .padding(.horizontal, Medida.margen)
    }

    @ViewBuilder private var celdas: some View {
        ForEach(Array(items.enumerated()), id: \.offset) { _, c in
            VStack(alignment: .leading, spacing: 2) {
                Text(c.value).font(Tipo.dato(22, relativeTo: .title3)).foregroundStyle(p.texto).lineLimit(1).fixedSize()
                Text(c.label).font(Tipo.nota()).foregroundStyle(p.apagado).lineLimit(2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
        }
    }
}

private struct SeccionDestacados: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let variante: String
    let titulo: String?
    let entrada: String?
    let imagen: PaginaIA.Imagen?
    let items: [PaginaIA.Destacado]

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            EncabezadoSeccion(titulo: titulo, entrada: entrada).padding(.horizontal, Medida.margen)
            if variante == "b" { lista } else { carrusel }
        }
    }

    private var carrusel: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: Medida.m) {
                ForEach(Array(items.enumerated()), id: \.offset) { _, d in
                    VStack(alignment: .leading, spacing: Medida.s) {
                        IconoFila(sistema: IconoAuto.sistema(d.icon), lado: 32)
                        Text(d.name).font(Tipo.renglon()).foregroundStyle(p.texto)
                        if let b = d.blurb {
                            Text(b).font(Tipo.secundario()).foregroundStyle(p.apagado)
                                .lineLimit(3, reservesSpace: true)
                        }
                    }
                    .padding(Medida.l)
                    .frame(width: 228, alignment: .leading)
                    .tarjeta()
                    .accessibilityElement(children: .combine)
                }
            }
            .scrollTargetLayout()
            .padding(.vertical, Medida.s)
        }
        .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
        .scrollTargetBehavior(.viewAligned)
    }

    private var lista: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            if let url = modelo.cliente.imagen(imagen) {
                PortadaCliente(ref: url, alto: 180, velo: false)
                    .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
            }
            Grupo {
                ForEach(Array(items.enumerated()), id: \.offset) { i, d in
                    if i > 0 { DivisorFila() }
                    HStack(alignment: .top, spacing: Medida.m) {
                        Text("\(i + 1)").font(Tipo.dato(15)).foregroundStyle(p.texto)
                            .frame(width: 32, height: 32).background(Circle().fill(p.superficie2))
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(d.name).font(Tipo.fila()).foregroundStyle(p.texto)
                            if let b = d.blurb { Text(b).font(Tipo.secundario()).foregroundStyle(p.apagado) }
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.vertical, Medida.m)
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .padding(.horizontal, Medida.margen)
    }
}

private struct SeccionFicha: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let titulo: String
    let acento: String?
    let imagen: PaginaIA.Imagen?
    let datos: [PaginaIA.Dato]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let url = modelo.cliente.imagen(imagen) {
                Color.clear.aspectRatio(16 / 9, contentMode: .fit)
                    .overlay { ImagenCliente(ref: url, alt: imagen?.alt) }
                    .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
                    .padding(.bottom, Medida.l)
            }
            VStack(alignment: .leading, spacing: Medida.m) {
                if let acento { Etiqueta(texto: acento, color: p.tintaAcento) }
                Text(titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
                ForEach(Array(datos.enumerated()), id: \.offset) { _, d in
                    HStack(spacing: Medida.m) {
                        IconoFila(sistema: IconoAuto.sistema(d.icon))
                        Text(d.text).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                        Spacer(minLength: 0)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .padding(.horizontal, Medida.margen)
    }
}

/// `schedule` y `lineup`: lista agrupada por día (fecha mono «sáb 25 abr»); en el cartel, los dos primeros en grande.
private struct SeccionProgramaFechas: View {
    @Environment(\.paleta) private var p
    let titulo: String
    let nota: String?
    let entradas: [PaginaIA.Entrada]
    let cartel: Bool

    private var dias: [(String, [PaginaIA.Entrada])] {
        var orden: [String] = []
        var grupos: [String: [PaginaIA.Entrada]] = [:]
        for e in entradas {
            let d = e.date ?? ""
            if grupos[d] == nil { orden.append(d) }
            grupos[d, default: []].append(e)
        }
        return orden.map { ($0, grupos[$0] ?? []) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            EncabezadoSeccion(titulo: titulo, entrada: nota)
            if cartel {
                ForEach(Array(entradas.prefix(2).enumerated()), id: \.offset) { _, e in
                    Text(e.label).font(Tipo.heroe(28)).tracking(Tipo.apretado(28)).foregroundStyle(p.texto)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            ForEach(Array(dias.enumerated()), id: \.offset) { _, dia in
                let resto = cartel ? dia.1.filter { e in !entradas.prefix(2).contains(e) } : dia.1
                if !resto.isEmpty {
                    Grupo(titulo: Self.dia(dia.0)) {
                        ForEach(Array(resto.enumerated()), id: \.offset) { i, e in
                            if i > 0 { Raya() }
                            FilaGrupo(titulo: e.label)
                        }
                    }
                }
            }
        }
        .padding(.horizontal, Medida.margen)
    }

    /// «sáb 25 abr» desde `AAAA-MM-DD` (vacío: sin encabezado).
    static func dia(_ iso: String) -> String? {
        guard !iso.isEmpty, let d = JsonApi.fecha("\(iso)T18:00:00Z") else { return nil }
        return Formato.diaCorto(d)
    }
}

/// Beneficios con palomitas + las ofertas reales del evento con su precio (nunca el de la ficha) + «Próximamente».
private struct SeccionBoletos: View {
    @Environment(\.paleta) private var p
    let titulo: String
    let beneficios: [String]
    let proximos: [PaginaIA.Proximo]
    let evento: Evento?
    var alComprar: (() -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            EncabezadoSeccion(titulo: titulo)
            if !beneficios.isEmpty {
                VStack(alignment: .leading, spacing: Medida.s) {
                    ForEach(beneficios, id: \.self) { b in
                        HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                            Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(p.texto)
                                .accessibilityHidden(true)
                            Text(b).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                        }
                    }
                }
            }
            if let evento, !evento.ofertas.isEmpty {
                ListaOfertas(evento: evento, alComprar: alComprar)
            }
            if !proximos.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Medida.s) {
                        ForEach(Array(proximos.enumerated()), id: \.offset) { _, x in
                            Chip(texto: "\(x.tag ?? "Próximamente") · \(x.name)", icono: "clock")
                        }
                    }
                }
            }
        }
        .padding(.horizontal, Medida.margen)
    }
}

/// Ofertas con su precio de lista; las agotadas al final con «Agotado». Tocar una lleva a comprar.
struct ListaOfertas: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let evento: Evento
    var alComprar: (() -> Void)?

    var body: some View {
        let ordenadas = evento.ofertas.filter(\.disponible) + evento.ofertas.filter { !$0.disponible }
        Grupo {
            ForEach(Array(ordenadas.enumerated()), id: \.element.id) { i, o in
                if i > 0 { Raya() }
                Button { alComprar?() } label: {
                    HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(o.name).font(Tipo.fila()).foregroundStyle(o.disponible ? p.texto : p.apagado)
                                .strikethrough(!o.disponible, color: p.apagado)
                            if let d = o.description, !d.isEmpty {
                                Text(d).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2)
                            }
                        }
                        Spacer(minLength: Medida.s)
                        if o.disponible {
                            Text(modelo.textoPrecio(o)).font(Tipo.secundario()).monospacedDigit().foregroundStyle(p.texto)
                        } else {
                            Chip(texto: "Agotado")
                        }
                    }
                    .padding(.vertical, Medida.m)
                    .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(PresionFila())
                .disabled(!o.disponible || alComprar == nil)
                .accessibilityElement(children: .combine)
                .accessibilityLabel(o.disponible ? "\(o.name), \(modelo.textoPrecio(o))" : "\(o.name), agotado")
            }
        }
    }
}

private struct SeccionLlegar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let titulo: String
    let imagen: PaginaIA.Imagen?
    let horario: String?
    let transporte: String?
    let preguntas: [PaginaIA.Pregunta]
    let aviso: String?
    /// La sede ya se dice arriba, junto al nombre del evento.
    let conSede: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            EncabezadoSeccion(titulo: titulo)
            if conSede { TarjetaSede(imagen: modelo.cliente.imagen(imagen)) }
            if horario != nil || transporte != nil {
                Grupo {
                    if let horario { FilaGrupo(icono: "clock", titulo: "Horario", detalle: horario) }
                    if horario != nil && transporte != nil { DivisorFila() }
                    if let transporte { FilaGrupo(icono: "bus", titulo: "Transporte", detalle: transporte) }
                }
            }
            if let aviso { FranjaInfo(icono: "info.circle", titulo: "Importante", detalle: aviso) }
            if !preguntas.isEmpty {
                Grupo(titulo: "Preguntas") { ListaPreguntas(preguntas: preguntas) }
            }
        }
        .padding(.horizontal, Medida.margen)
    }
}

/// Sede del evento principal (`facts.venue`) con «Abrir en Mapas».
struct TarjetaSede: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    var imagen: String?
    var nombre: String?
    var direccion: String?
    var mapa: URL?

    var body: some View {
        let pr = modelo.presentacion
        let sede = nombre ?? pr.sede ?? modelo.cliente.hechos?.venue?.name
        let dir = direccion ?? pr.direccion
        let destino = mapa ?? pr.mapa ?? modelo.cliente.hechos?.venue?.mapsUrl.flatMap(URL.init(string:))
        VStack(alignment: .leading, spacing: 0) {
            if let imagen {
                PortadaCliente(ref: imagen, alto: 168, velo: false)
                    .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
                    .padding(.bottom, Medida.m)
            }
            VStack(alignment: .leading, spacing: Medida.xs) {
                if let sede { Text(sede).font(Tipo.renglon()).foregroundStyle(p.texto) }
                if let dir, !dir.isEmpty { Text(dir).font(Tipo.secundario()).foregroundStyle(p.apagado) }
                if let destino {
                    BotonTonal(texto: "Abrir en Mapas", icono: "arrow.triangle.turn.up.right.diamond") { abrir(destino) }
                        .padding(.top, Medida.m)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

private struct SeccionGaleria: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let titulo: String?
    let entrada: String?
    @State private var abierta: Int?

    /// Fotos `photo:N` en orden.
    private var fotos: [String] {
        let img = modelo.cliente.imagenes
        return img.keys.filter { $0.hasPrefix("photo:") }
            .sorted { (Int($0.dropFirst(6)) ?? 0) < (Int($1.dropFirst(6)) ?? 0) }
            .compactMap { img[$0] }
    }

    var body: some View {
        // Con menos de 3 fotos no se pinta (regla de la web).
        if fotos.count >= 3 {
            VStack(alignment: .leading, spacing: Medida.m) {
                EncabezadoSeccion(titulo: titulo, entrada: entrada).padding(.horizontal, Medida.margen)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Medida.m) {
                        ForEach(Array(fotos.enumerated()), id: \.offset) { i, f in
                            Button { abierta = i } label: {
                                Color.clear.frame(width: 240, height: 180)
                                    .overlay { ImagenCliente(ref: f) }
                                    .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
                            }
                            .buttonStyle(Presionable())
                            .accessibilityLabel("Foto \(i + 1) de \(fotos.count)")
                        }
                    }
                    .scrollTargetLayout()
                }
                .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
                .scrollTargetBehavior(.viewAligned)
            }
            .fullScreenCover(item: Binding(get: { abierta.map(IdFoto.init) }, set: { abierta = $0?.id })) { inicio in
                VisorFotos(fotos: fotos, inicio: inicio.id)
            }
        }
    }
}

private struct IdFoto: Identifiable { let id: Int }

/// Visor a pantalla completa: deslizar entre fotos y pellizcar para acercar.
private struct VisorFotos: View {
    @Environment(\.dismiss) private var cerrar
    let fotos: [String]
    @State var inicio: Int
    @State private var zoom: CGFloat = 1

    var body: some View {
        ZStack(alignment: .topLeading) {
            Color.black.ignoresSafeArea()
            TabView(selection: $inicio) {
                ForEach(Array(fotos.enumerated()), id: \.offset) { i, f in
                    ImagenCliente(ref: f, ajuste: .fit)
                        .scaleEffect(i == inicio ? zoom : 1)
                        .gesture(MagnifyGesture().onChanged { zoom = max(1, min(4, $0.magnification)) }.onEnded { _ in
                            withAnimation(.snappy) { zoom = 1 }
                        })
                        .tag(i)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .always))
            Button { cerrar() } label: {
                Image(systemName: "xmark").font(.system(size: 16, weight: .semibold)).foregroundStyle(.white)
                    .frame(width: 44, height: 44).background(.ultraThinMaterial, in: Circle())
            }
            .padding(Medida.l)
            .accessibilityLabel("Cerrar fotos")
        }
        .environment(\.colorScheme, .dark)
    }
}

private struct SeccionBanda: View {
    @Environment(Modelo.self) private var modelo
    let titulo: String
    let entrada: String?
    let imagen: PaginaIA.Imagen?

    var body: some View {
        ZStack(alignment: .bottomLeading) {
            PortadaCliente(ref: modelo.cliente.imagen(imagen), alto: 220)
            VStack(alignment: .leading, spacing: Medida.xs) {
                Text(titulo).font(Tipo.heroe(28)).tracking(Tipo.apretado(28)).foregroundStyle(.white)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                if let entrada { Text(entrada).font(Tipo.secundario()).foregroundStyle(.white.opacity(0.85)) }
            }
            .padding(Medida.l)
        }
        .frame(height: 220)
        .clipShape(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous))
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .accessibilityElement(children: .combine)
        .padding(.horizontal, Medida.margen)
    }
}

/// Cinta de palabras: estática siempre (sin movimiento automático; también con movimiento reducido).
private struct SeccionCinta: View {
    let palabras: [String]

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Medida.s) {
                ForEach(Array(palabras.enumerated()), id: \.offset) { _, w in Chip(texto: w) }
            }
        }
        .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
        .accessibilityElement(children: .combine)
    }
}

private struct SeccionCierre: View {
    @Environment(\.paleta) private var p
    let titulo: String
    var alComprar: (() -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.l) {
            Text(titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(.white)
                .accessibilityAddTraits(.isHeader)
            if let alComprar {
                // Tonal claro sobre la superficie fuerte: el primario de la pantalla ya está en el héroe.
                Button(action: alComprar) {
                    Label("Comprar boletos", systemImage: "ticket").font(Tipo.boton()).foregroundStyle(Color(hex: 0x0B0D10))
                        .frame(maxWidth: .infinity, minHeight: Medida.boton)
                        .background(Capsule().fill(.white))
                }
                .buttonStyle(Presionable())
            }
        }
        .padding(Medida.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).fill(p.profundo))
        .padding(.horizontal, Medida.margen)
    }
}

// MARK: - Pestañas «El evento», «Cómo llegar», «Preguntas»

private struct InfoEvento: View {
    @Environment(\.paleta) private var p
    let info: PaginaIA.Info?

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xl) {
            if let about = info?.about, !about.isEmpty {
                VStack(alignment: .leading, spacing: Medida.m) {
                    ForEach(Array(about.enumerated()), id: \.offset) { _, t in
                        Text(t).font(Tipo.cuerpo()).foregroundStyle(p.texto).fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            if let a = info?.audience, !a.isEmpty {
                FranjaInfo(icono: "person.2", titulo: "Para quién", detalle: a)
            }
            if let programa = info?.program, !programa.isEmpty {
                Grupo(titulo: "Programa") {
                    ForEach(Array(programa.enumerated()), id: \.offset) { i, x in
                        if i > 0 { Raya() }
                        FilaGrupo(titulo: x.title, detalle: x.detail, valor: x.time)
                    }
                }
            }
        }
    }
}

private struct InfoLlegar: View {
    let evento: Evento?
    let info: PaginaIA.Info?
    let esPrincipal: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xl) {
            TarjetaSede()
            if let t = info?.transport, !t.isEmpty {
                Grupo(titulo: "Transporte") {
                    ForEach(Array(t.enumerated()), id: \.offset) { i, x in
                        if i > 0 { DivisorFila() }
                        FilaGrupo(icono: "bus", titulo: x.title, detalle: x.detail)
                    }
                }
            }
            if let s = info?.services, !s.isEmpty {
                Grupo(titulo: "Servicios") {
                    ForEach(Array(s.enumerated()), id: \.offset) { i, x in
                        if i > 0 { DivisorFila() }
                        FilaGrupo(icono: "info.circle", titulo: x.title, detalle: x.detail)
                    }
                }
            }
        }
    }
}

private struct InfoPreguntas: View {
    let preguntas: [PaginaIA.Pregunta]
    let reglas: [String]

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xl) {
            if !preguntas.isEmpty {
                Grupo(titulo: "Preguntas frecuentes") { ListaPreguntas(preguntas: preguntas) }
            }
            if !reglas.isEmpty {
                Grupo(titulo: "Reglamento") {
                    ForEach(Array(reglas.enumerated()), id: \.offset) { i, r in
                        if i > 0 { Raya() }
                        FilaGrupo(titulo: r)
                    }
                }
            }
        }
    }
}

/// Acordeón sin bordes por fila: la respuesta se despliega dentro de la misma superficie (va dentro de un `Grupo`).
struct ListaPreguntas: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let preguntas: [PaginaIA.Pregunta]
    @State private var abierta: String?

    var body: some View {
        ForEach(Array(preguntas.enumerated()), id: \.element.id) { i, pr in
            if i > 0 { Raya() }
            fila(pr)
        }
    }

    private func fila(_ pr: PaginaIA.Pregunta) -> some View {
        let abiertaEsta = abierta == pr.id
        return Button {
            withAnimation(Movimiento.corto(quieto)) { abierta = abiertaEsta ? nil : pr.id }
        } label: {
            VStack(alignment: .leading, spacing: Medida.s) {
                HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                    Text(pr.q).font(Tipo.fila()).foregroundStyle(p.texto).multilineTextAlignment(.leading)
                    Spacer(minLength: Medida.s)
                    Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado)
                        .rotationEffect(.degrees(abiertaEsta ? 180 : 0))
                        .accessibilityHidden(true)
                }
                if abiertaEsta {
                    Text(pr.a).font(Tipo.secundario()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.vertical, Medida.m)
            .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(PresionFila())
        .accessibilityAddTraits(abiertaEsta ? .isSelected : [])
        .accessibilityHint(abiertaEsta ? "Ocultar respuesta" : "Mostrar respuesta")
    }
}

// MARK: - Página básica (sin ficha, como `basicPage` de la web)

/// Héroe aparte; aquí: boletos con precio real, cómo llegar y preguntas (las de la ficha si las hay).
struct PaginaBasica: View {
    @Environment(Modelo.self) private var modelo
    let evento: Evento?
    let esPrincipal: Bool
    var conBarra = false
    var alComprar: (() -> Void)?

    var body: some View {
        let preguntas = esPrincipal ? modelo.presentacion.preguntas : []
        VStack(alignment: .leading, spacing: Medida.xl) {
            if !conBarra, let evento, !evento.ofertas.isEmpty {
                VStack(alignment: .leading, spacing: Medida.m) {
                    TituloBloque(texto: "Boletos")
                    ListaOfertas(evento: evento, alComprar: alComprar)
                }
            }
            if !conBarra, esPrincipal || evento?.venue?.name != nil {
                TarjetaSede(nombre: esPrincipal ? nil : evento?.venue?.name,
                            direccion: esPrincipal ? nil : [evento?.venue?.address, evento?.venue?.city].compactMap { $0 }.joined(separator: ", "),
                            mapa: esPrincipal ? nil : Self.mapa(evento))
            }
            if !preguntas.isEmpty {
                Grupo(titulo: "Preguntas frecuentes") { ListaPreguntas(preguntas: preguntas) }
            }
        }
        .padding(.horizontal, Medida.margen)
    }

    /// Apple Mapas por coordenadas (si las hay) o por nombre y ciudad de la sede.
    static func mapa(_ evento: Evento?) -> URL? {
        guard let v = evento?.venue else { return nil }
        if let la = v.latitude?.valor, let lo = v.longitude?.valor, la != 0 || lo != 0 {
            return URL(string: "maps://?ll=\(la),\(lo)&q=\((v.name ?? "Sede").addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")")
        }
        let q = [v.name, v.address, v.city].compactMap { $0 }.joined(separator: ", ")
        guard !q.isEmpty, let c = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return nil }
        return URL(string: "maps://?q=\(c)")
    }
}
