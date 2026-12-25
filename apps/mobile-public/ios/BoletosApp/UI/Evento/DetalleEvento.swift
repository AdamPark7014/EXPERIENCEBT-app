import SwiftUI

/// Detalle de cualquier evento de un cliente (ronda 9 §1.4): cartel, título, fecha y puertas en mono (hora de la
/// sede), sede con «Cómo llegar», organizador, descripción con «Ver más», boletos con precio real, políticas y, si es
/// el evento principal, las secciones de la ficha IA. Barra fija abajo con «Desde $X» y el primario según la venta.
struct DetalleEvento: View {
    enum Estado {
        case cargando
        case listo(Evento)
        case error(String, noExiste: Bool)
    }

    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.ancho) private var ancho
    let host: String
    let slug: String
    @State private var estado: Estado = .cargando
    @State private var agendar = false
    @State private var preparando = false
    @State private var listaEspera = false

    private var esPrincipal: Bool {
        host.caseInsensitiveCompare(modelo.cliente.host) == .orderedSame && slug == modelo.cliente.slugPrincipal
    }
    private var enlace: URL { URL(string: "https://\(host)/events/\(slug)") ?? modelo.cliente.web }

    var body: some View {
        Group {
            switch estado {
            case .cargando:
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
                    .accessibilityLabel("Cargando el evento")
            case let .error(mensaje, noExiste):
                ErrorDetalle(mensaje: mensaje, noExiste: noExiste, reintentar: { Task { await cargar() } }, volver: { cerrar() })
            case let .listo(evento):
                contenido(evento)
            }
        }
        .background(p.fondo.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                if case let .listo(e) = estado {
                    BotonCorazon(guardado: modelo.esFavorito(host: host, slug: slug)) { modelo.alternarFavorito(e, host: host) }
                    if e.startsAt != nil {
                        Button { agendar = true } label: { Image(systemName: "calendar.badge.plus") }
                            .accessibilityLabel("Agregar al calendario")
                    }
                    ShareLink(item: enlace, message: Text(e.title)) { Image(systemName: "square.and.arrow.up") }
                        .accessibilityLabel("Compartir evento")
                }
            }
        }
        .sheet(isPresented: $agendar) {
            if case let .listo(e) = estado, let inicio = e.startsAt {
                AgendarEvento(titulo: e.title, inicio: inicio, enlace: enlace).ignoresSafeArea()
            }
        }
        .sheet(isPresented: $listaEspera) {
            if case let .listo(e) = estado {
                HojaListaEspera(evento: e, host: host)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
                    .environment(\.paleta, p)
            }
        }
        .task { if case .cargando = estado { await cargar() } }
    }

    private func cargar() async {
        do {
            let e = try await modelo.detalleEvento(host: host, slug: slug)
            estado = .listo(e)
            // «Tu día», el asistente y la compra son del evento abierto.
            if modelo.plataforma { await modelo.prepararCompra(e, host: host) }
        } catch let e as ApiError where e.status == 404 {
            estado = .error("Este evento ya no está disponible.", noExiste: true)
        } catch {
            estado = .error((error as? ApiError)?.mensaje ?? "No pudimos cargar el evento.", noExiste: false)
        }
    }

    @ViewBuilder private func contenido(_ e: Evento) -> some View {
        if ancho.doble {
            // En horizontal la compra va en su propia columna, siempre a la vista, como en la web.
            HStack(alignment: .top, spacing: 0) {
                ficha(e)
                barra(e, panel: true).frame(width: 340).padding(.top, Medida.s).padding(.trailing, Medida.margen)
            }
        } else {
            ficha(e).safeAreaInset(edge: .bottom, spacing: 0) { barra(e) }
        }
    }

    private func barra(_ e: Evento, panel: Bool = false) -> some View {
        BarraEvento(evento: e, preparando: preparando, avisado: modelo.plataforma && modelo.esFavorito(host: host, slug: slug), panel: panel,
                    quitarAviso: { modelo.alternarFavorito(e, host: host) }, comprar: comprador(e) ?? {}, avisar: { avisar(e) },
                    esperar: { listaEspera = true })
    }

    private func ficha(_ e: Evento) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                CabeceraDetalle(evento: e, host: host)
                if e.cancelado {
                    FranjaInfo(icono: "xmark.circle", titulo: "Este evento fue cancelado",
                               detalle: "Si compraste, te escribiremos al correo de tu compra.")
                        .padding(.horizontal, Medida.margen).padding(.top, Medida.l)
                } else if e.reprogramado {
                    FranjaInfo(icono: "calendar.badge.clock", titulo: "Cambió de fecha",
                               detalle: "Tus boletos siguen siendo válidos.")
                        .padding(.horizontal, Medida.margen).padding(.top, Medida.l)
                }
                DatosDetalle(evento: e, host: host)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xl)
                if esPrincipal {
                    PaginaEvento(evento: e, host: host, esPrincipal: true, conBarra: true, alComprar: comprador(e))
                        .padding(.top, Medida.xxl)
                } else {
                    PaginaBasica(evento: e, esPrincipal: false, alComprar: comprador(e))
                        .padding(.top, Medida.xxl)
                }
                if modelo.plataforma, esPrincipal, modelo.cliente.pagina != nil || modelo.cliente.editorial != nil {
                    Button { modelo.rutas.append(.dia) } label: {
                        CarteraFilaCompra(modulo: "llegar", titulo: "Tu día en el evento", detalle: "Cómo llegar, horarios, preguntas y asistente") { FlechaFila() }
                    }
                    .buttonStyle(PresionFila())
                    .tarjeta(radio: Medida.radioPase)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xl)
                }
                PoliticasEvento(evento: e)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xl)
                SelloEbt()
            }
            .padding(.bottom, Medida.l)
        }
    }

    /// Acción de «Comprar boletos»: pone el evento en compra (su host, su pasarela) y abre Comprar en la pila.
    private func comprador(_ e: Evento) -> (() -> Void)? {
        guard e.puedeComprar || e.pideCodigo, !e.agotado, !e.cancelado else { return nil }
        return {
            guard !preparando else { return }
            preparando = true
            Task {
                await modelo.prepararCompra(e, host: host)
                preparando = false
                modelo.rutas.append(.comprar)
            }
        }
    }

    /// «Avisarme»: aviso local a la apertura de la venta de este evento.
    private func avisar(_ e: Evento) {
        Task {
            await modelo.prepararCompra(e, host: host)
            if await modelo.activarAviso() {
                modelo.aviso = "Te avisaremos cuando abra la venta"
            } else {
                modelo.aviso = "Activa las notificaciones en Ajustes para avisarte"
                agendar = true
            }
        }
    }
}

/// Cartel o portada a lo ancho (sin imagen: la superficie fuerte del cliente) con el título debajo.
private struct CabeceraDetalle: View {
    @Environment(\.paleta) private var p
    @Environment(\.ancho) private var ancho
    let evento: Evento
    let host: String

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            PortadaCliente(ref: evento.imagenRef(host: host), alto: ancho.grande ? 380 : 240, velo: false)
                .clipShape(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous))
                .padding(.bottom, Medida.xs)
            Text(evento.title).font(Tipo.heroe(32)).tracking(Tipo.apretado(32)).foregroundStyle(p.texto)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            EstadoPastilla(evento: evento)?.chip
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Medida.margen).padding(.top, Medida.s)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

/// Fecha, puertas, sede, organizador y descripción.
private struct DatosDetalle: View {
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    let evento: Evento
    let host: String
    @State private var verMas = false

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xl) {
            Grupo {
                if let d = evento.startsAt {
                    FilaGrupo(icono: "calendar", titulo: "Fecha", valor: Formato.rangoFechas(d, evento.endsAt))
                }
                if let puertas = evento.doorsAt {
                    DivisorFila()
                    FilaGrupo(icono: "door.left.hand.open", titulo: "Puertas", valor: Formato.horaSede(puertas))
                }
                if let sede = evento.venue?.name {
                    DivisorFila()
                    Button { if let url = PaginaBasica.mapa(evento) { abrir(url) } } label: {
                        FilaGrupo(icono: "mappin.and.ellipse", titulo: sede,
                                  detalle: [evento.venue?.address, evento.venue?.city].compactMap { $0 }.joined(separator: ", "),
                                  accesorio: .externo)
                    }
                    .buttonStyle(PresionFila())
                    .accessibilityHint("Abre Mapas")
                }
                if let org = evento.organization?.name {
                    DivisorFila()
                    FilaGrupo(icono: evento.organization?.verified == true ? "checkmark.seal" : "person.crop.circle",
                              titulo: org, detalle: evento.organization?.verified == true ? "Organizador verificado" : "Organizador")
                }
            }
            if let texto = evento.description, !texto.isEmpty {
                VStack(alignment: .leading, spacing: Medida.xs) {
                    Text(texto).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                        .lineLimit(verMas ? nil : 4)
                        .fixedSize(horizontal: false, vertical: true)
                    if texto.count > 180 {
                        BotonTexto(texto: verMas ? "Ver menos" : "Ver más") { verMas.toggle() }
                            .padding(.leading, -Medida.m)
                    }
                }
            }
        }
    }
}

/// Reembolsos, transferencias y los términos del evento (`storefront.legalText`) en hoja.
private struct PoliticasEvento: View {
    @Environment(\.paleta) private var p
    let evento: Evento
    @State private var terminos = false

    var body: some View {
        let legal = evento.storefront?.legalText.flatMap { $0.isEmpty ? nil : $0 }
        if evento.refundable == false || evento.transferAllowed == false || legal != nil {
            Grupo(titulo: "Políticas") {
                if evento.refundable == false {
                    FilaGrupo(icono: "arrow.uturn.backward.circle", titulo: "Reembolsos", valor: "No")
                }
                if evento.transferAllowed == false {
                    if evento.refundable == false { DivisorFila() }
                    FilaGrupo(icono: "person.2", titulo: "Transferible", valor: "No")
                }
                if legal != nil {
                    if evento.refundable == false || evento.transferAllowed == false { DivisorFila() }
                    Button { terminos = true } label: {
                        FilaGrupo(icono: "doc.text", titulo: "Términos del evento", accesorio: .flecha)
                    }
                    .buttonStyle(PresionFila())
                }
            }
            .sheet(isPresented: $terminos) {
                ScrollView {
                    VStack(alignment: .leading, spacing: Medida.m) {
                        Text("Términos del evento").font(Tipo.seccion()).foregroundStyle(p.texto).accessibilityAddTraits(.isHeader)
                        Text(legal ?? "").font(Tipo.cuerpo()).foregroundStyle(p.texto).fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.horizontal, Medida.margen).padding(.vertical, Medida.xxl)
                }
                .background(p.superficie)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
            }
        }
    }
}

/// Barra fija: «Desde $X» en mono a la izquierda y un solo primario según `sale` a la derecha.
private struct BarraEvento: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let evento: Evento
    let preparando: Bool
    /// Ya está guardado: se le avisará cuando abra la venta.
    var avisado = false
    /// iPad en horizontal: tarjeta en la columna de la derecha en vez de barra.
    var panel = false
    var quitarAviso: () -> Void = {}
    let comprar: () -> Void
    let avisar: () -> Void
    /// Agotado: «Avisarme si se liberan» (lista de espera).
    let esperar: () -> Void

    var body: some View {
        if panel { tarjeta } else { barra }
    }

    private var tarjeta: some View {
        VStack(alignment: .leading, spacing: Medida.l) {
            if let m = evento.precioMin, !evento.cancelado {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Desde").font(Tipo.nota()).foregroundStyle(p.apagado)
                    Text(Formato.pesos(m)).font(Tipo.heroe(36)).tracking(Tipo.apretado(36)).foregroundStyle(p.texto).lineLimit(1).minimumScaleFactor(0.7)
                    Text("Por boleto. El total con cargos lo ves antes de pagar.").font(Tipo.secundario()).foregroundStyle(p.apagado)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .accessibilityElement(children: .combine)
            }
            accion
        }
        .padding(Medida.margen)
        .frame(maxWidth: .infinity, alignment: .leading)
        .tarjeta(radio: Medida.radioPase)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    private var barra: some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.m))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.l))
        return pila {
            if let m = evento.precioMin, !evento.cancelado {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Desde").font(Tipo.nota()).foregroundStyle(p.apagado)
                    Text(Formato.pesos(m)).font(Tipo.dato(22, relativeTo: .title3)).foregroundStyle(p.texto)
                        .lineLimit(1).minimumScaleFactor(0.7)
                }
                .accessibilityElement(children: .combine)
            }
            if !letra.isAccessibilitySize { Spacer(minLength: 0) }
            accion
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity)
        .background(p.fondo)
        .overlay(alignment: .top) { Rectangle().fill(p.linea).frame(height: 0.5) }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    @ViewBuilder private var accion: some View {
        let estado = evento.sale?.state ?? ""
        let completo = panel || letra.isAccessibilitySize
        if evento.cancelado {
            Text("Evento cancelado").font(Tipo.fila()).foregroundStyle(p.apagado)
        } else if evento.puedeComprar && !evento.agotado {
            BotonPrimario(texto: "Comprar boletos", icono: "ticket", cargando: preparando, completo: completo, accion: comprar)
        } else if evento.agotado {
            BotonPrimario(texto: "Avisarme si se liberan", icono: "bell", completo: completo, accion: esperar)
                .accessibilityHint("Agotado. Te escribimos si se liberan boletos")
        } else if evento.pideCodigo {
            // Preventa con código: en Comprar el código es el primer paso.
            BotonPrimario(texto: "Tengo un código", icono: "key", cargando: preparando, completo: completo, accion: comprar)
                .accessibilityHint("Esta preventa necesita un código")
        } else if ["ANNOUNCED", "PRESALE", "DRAFT"].contains(estado), Self.apertura(evento) != nil, avisado {
            BotonTonal(texto: "Te avisaremos", icono: "bell.fill", completo: completo, accion: quitarAviso)
                .accessibilityHint("Toca para dejar de recibir el aviso")
        } else if ["ANNOUNCED", "PRESALE", "DRAFT"].contains(estado), Self.apertura(evento) != nil {
            BotonPrimario(texto: "Avisarme", icono: "bell", completo: completo, accion: avisar)
                .accessibilityHint("Te mandamos una notificación cuando abra la venta")
        } else {
            Text(evento.sale?.message ?? "Venta no disponible").font(Tipo.fila()).foregroundStyle(p.apagado)
                .multilineTextAlignment(.trailing).lineLimit(3)
        }
    }

    static func apertura(_ e: Evento) -> Date? { e.salesStartAt ?? e.sale?.nextChangeAt ?? e.sale?.countdownTo }
}

/// 404 («Este evento ya no está disponible» + «Ver otros eventos») o error de red con «Reintentar».
private struct ErrorDetalle: View {
    @Environment(\.paleta) private var p
    let mensaje: String
    let noExiste: Bool
    let reintentar: () -> Void
    let volver: () -> Void

    var body: some View {
        VStack(spacing: Medida.m) {
            Image(systemName: noExiste ? "calendar.badge.exclamationmark" : "wifi.slash")
                .font(.system(size: 28, weight: .semibold)).foregroundStyle(p.texto)
                .frame(width: 64, height: 64).background(Circle().fill(p.superficie2))
                .accessibilityHidden(true)
            Text(mensaje).font(Tipo.renglon()).foregroundStyle(p.texto).multilineTextAlignment(.center)
            if noExiste {
                BotonPrimario(texto: "Ver otros eventos", icono: "chevron.left", accion: volver).padding(.top, Medida.m)
            } else {
                BotonPrimario(texto: "Reintentar", icono: "arrow.clockwise", accion: reintentar).padding(.top, Medida.m)
            }
        }
        .padding(Medida.margen)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
