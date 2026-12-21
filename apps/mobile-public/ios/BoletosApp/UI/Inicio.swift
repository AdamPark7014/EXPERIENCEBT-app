import SwiftUI

/// Inicio de un evento (modo evento, ronda 9 §1.3): marca compacta → «Tu acceso» (si ya hay boleto) → héroe con un
/// solo llamado → el contenido del evento. Con el editorial de la build (la Feria), «Qué vivir» y «En la feria»; con
/// la ficha IA del cliente, sus secciones en nativo; sin nada de eso, la página básica.
struct Inicio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir

    var body: some View {
        let pr = modelo.presentacion
        let acceso = modelo.pagadas.first
        let conFicha = !(modelo.cliente.pagina?.seccionesVisibles.isEmpty ?? true)
        ScrollViewReader { lector in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    EncabezadoMarca()
                        .padding(.horizontal, Medida.margen).padding(.top, Medida.xs)

                    if case let .error(_, sinRed) = modelo.carga {
                        FranjaInfo(icono: "wifi.slash",
                                   titulo: sinRed ? "Sin conexión" : "No cargó la información",
                                   detalle: "Desliza hacia abajo para reintentar. Tus boletos siguen abriendo.")
                            .padding(.horizontal, Medida.margen).padding(.top, Medida.s)
                    }

                    if let acceso {
                        TuAcceso(orden: acceso, otras: modelo.pagadas.count - 1)
                            .padding(.horizontal, Medida.margen).padding(.top, Medida.m)
                    }

                    // La portada es un cartel de alto fijo: su letra crece hasta xLarge (el resto sigue la letra del usuario).
                    HeroEvento(conAcceso: acceso != nil) { destino in
                        withAnimation { lector.scrollTo(destino, anchor: .top) }
                    }
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.l)

                    if conFicha || (pr.vivencias.isEmpty && pr.atracciones.isEmpty) {
                        PaginaEvento(evento: modelo.carga.evento, host: modelo.cliente.host, esPrincipal: true) {
                            modelo.pestana = .comprar
                        }
                        .padding(.top, Medida.xxl)
                    } else {
                        editorial(pr)
                    }

                    SelloEbt()
                }
                .padding(.bottom, Medida.l)
            }
        }
        .background(p.fondo)
        .refreshable { await modelo.recargar() }
    }

    /// «Qué vivir» (carrusel con foto) y «En la feria» (lista agrupada con la sede): el editorial de la build.
    @ViewBuilder private func editorial(_ pr: Presentacion) -> some View {
        if !pr.vivencias.isEmpty {
            TituloBloque(texto: pr.vivenciasTitulo ?? "Qué vivir")
                .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.m)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Medida.m) {
                    ForEach(pr.vivencias) { v in
                        Button {
                            switch v.accion ?? "" {
                            case "mapa": abrirMapa()
                            case "comprar": modelo.pestana = .comprar
                            default: modelo.pestana = .info
                            }
                        } label: {
                            TarjetaVivencia(vivencia: v)
                        }
                        .buttonStyle(Presionable())
                    }
                }
                .scrollTargetLayout()
                .padding(.vertical, Medida.s)
            }
            .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
            .scrollTargetBehavior(.viewAligned)
        }

        if !pr.atracciones.isEmpty {
            TituloBloque(texto: pr.atraccionesTitulo ?? "En el evento")
                .padding(.horizontal, Medida.margen).padding(.top, Medida.xl).padding(.bottom, Medida.m)
            Grupo {
                ForEach(Array(pr.atracciones.enumerated()), id: \.element.id) { i, a in
                    if i > 0 { DivisorFila() }
                    FilaGrupo(icono: IconoAuto.sistema(a.icono), titulo: a.nombre, detalle: a.texto)
                }
                if let sede = pr.sede {
                    DivisorFila()
                    Button(action: abrirMapa) {
                        FilaGrupo(icono: "mappin.and.ellipse", titulo: sede, detalle: "Abrir en Mapas", accesorio: .externo)
                    }
                    .buttonStyle(PresionFila())
                }
            }
            .padding(.horizontal, Medida.margen)
        }
    }

    private func abrirMapa() {
        if let url = modelo.presentacion.mapa { abrir(url) }
    }
}

/// Tarjeta de «Qué vivir»: foto 16:10, etiqueta de vidrio, título y una línea.
private struct TarjetaVivencia: View {
    @Environment(\.paleta) private var p
    let vivencia: Editorial.Vivencia

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color.clear.frame(width: 264, height: 165)
                .overlay { ImagenCliente(ref: vivencia.foto) }
                .clipped()
                .overlay(alignment: .topLeading) { PastillaVidrio(texto: vivencia.etiqueta).padding(Medida.m) }
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Medida.xs) {
                Text(vivencia.titulo).font(Tipo.renglon()).foregroundStyle(p.texto)
                Text(vivencia.texto).font(Tipo.secundario()).foregroundStyle(p.apagado)
                    .lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading)
            }
            .padding(Medida.l)
        }
        .frame(width: 264, alignment: .leading)
        .tarjeta()
        .accessibilityElement(children: .combine)
    }
}

/// «Tu acceso»: el pase en miniatura arriba del héroe, con el único primario de la pantalla.
struct TuAcceso: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let orden: OrdenGuardada
    let otras: Int

    var body: some View {
        let accesos = orden.accesos
        VStack(alignment: .leading, spacing: Medida.l) {
            HStack(spacing: Medida.m) {
                // Pase en miniatura: foto con el filo de cromo y el boleto 3D encima.
                ZStack {
                    Color.clear.frame(width: 56, height: 56)
                        .overlay { ImagenCliente(ref: modelo.imagenPase(orden)) }
                        .clipped()
                    LinearGradient(colors: [.clear, .black.opacity(0.6)], startPoint: .top, endPoint: .bottom)
                    Image("ebt_marca").resizable().scaledToFit().frame(width: 24, height: 24)
                }
                .frame(width: 56, height: 56)
                .clipShape(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous))
                .overlay(BordeCromo(forma: RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous), grosor: 1))
                .accessibilityHidden(true)
                // Con letra de accesibilidad la miniatura le robaba el ancho al texto (fechas partidas en 4 renglones).
                .opacity(letra.isAccessibilitySize ? 0 : 1)
                .frame(width: letra.isAccessibilitySize ? 0 : 56)

                VStack(alignment: .leading, spacing: 2) {
                    Etiqueta(texto: "Tu acceso")
                    Text(orden.titulo).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(2)
                    // En un renglón con «·» si cabe; si no, un dato por renglón (antes quedaba «2027 ·» colgando).
                    let partes = detalle(accesos)
                    ViewThatFits(in: .horizontal) {
                        Text(partes.joined(separator: " · ")).lineLimit(1).fixedSize()
                        Text(partes.joined(separator: "\n"))
                    }
                    .font(Tipo.dato(13, relativeTo: .footnote)).foregroundStyle(p.apagado)
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                }
                Spacer(minLength: 0)
            }
            .accessibilityElement(children: .combine)

            BotonPrimario(texto: "Abrir QR", icono: "qrcode") { modelo.boletoAbierto = orden.publicId }
        }
        .padding(Medida.l)
        .tarjeta()
    }

    private func detalle(_ accesos: Int) -> [String] {
        var partes: [String] = []
        if let f = modelo.fechas(de: orden) { partes.append(f) }
        if accesos > 0 { partes.append(accesos == 1 ? "1 acceso" : "\(accesos) accesos") }
        if otras > 0 { partes.append("+\(otras) orden\(otras == 1 ? "" : "es")") }
        return partes
    }
}

/// Héroe del evento principal: portada, fecha en mono, el nombre en un solo bloque y la cuenta regresiva sobre vidrio.
/// Debajo, un solo llamado (primario, o tonal si «Tu acceso» ya tiene el primario). Con ficha IA, el kicker y el
/// título de la ficha; las fechas, precios y estado de venta siempre salen de la API.
struct HeroEvento: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let conAcceso: Bool
    /// «Ver programa» de la ficha: desplaza a la sección `secondaryTarget`.
    var alSecundario: (String) -> Void = { _ in }
    @State private var agendar = false
    @State private var dejarAviso = false
    private let forma = RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous)
    /// Teléfonos bajos (iPhone SE): portada y título más compactos para que el llamado quede a la vista.
    private let compacto = UIScreen.main.bounds.height < 700
    private var alto: CGFloat { compacto ? 360 : 440 }
    private var tamTitulo: CGFloat { compacto ? 36 : 42 }

    /// Apertura de la venta: la de la API (o la de la build si aún no carga).
    private var apertura: Date? {
        let e = modelo.carga.evento
        return e?.salesStartAt ?? e?.sale?.nextChangeAt ?? e?.sale?.countdownTo ?? modelo.presentacion.apertura
    }

    private var titulo: String {
        let pr = modelo.presentacion
        if modelo.cliente.editorial == nil, let h = modelo.cliente.pagina?.hero {
            let t = [h.titleLight, h.titleBold].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
            if !t.isEmpty { return t }
        }
        return pr.titulo
    }

    var body: some View {
        let pr = modelo.presentacion
        let abierta = modelo.carga.ventaAbierta
        let cancelado = modelo.carga.evento?.cancelado ?? false
        VStack(alignment: .leading, spacing: Medida.m) {
            cartel(pr, abierta: abierta, cancelado: cancelado)
            if !cancelado { llamados(abierta: abierta) }
        }
        .sheet(isPresented: $agendar) {
            if let apertura {
                AgendarEvento(titulo: "Abre la venta: \(pr.titulo)", inicio: apertura,
                              enlace: modelo.cliente.web.appendingPathComponent("boletos"))
                    .ignoresSafeArea()
            }
        }
        .confirmationDialog("¿Dejar de avisarte?", isPresented: $dejarAviso, titleVisibility: .visible) {
            Button("Dejar de avisarme", role: .destructive) { modelo.desactivarAviso() }
        } message: {
            Text("Ya no recibirás los avisos de la apertura de la venta.")
        }
    }

    private func cartel(_ pr: Presentacion, abierta: Bool, cancelado: Bool) -> some View {
        ZStack(alignment: .bottomLeading) {
            Color.clear.frame(maxWidth: .infinity).frame(height: alto)
                .overlay { ImagenCliente(ref: pr.portada) }
                .clipped()
                .accessibilityHidden(true)
            LinearGradient(stops: [
                .init(color: .black.opacity(0.15), location: 0),
                // La fecha cae cerca del 35 %: ahí ya va oscuro para que se lea sobre cualquier foto.
                .init(color: .black.opacity(0.1), location: 0.15),
                .init(color: .black.opacity(0.6), location: 0.34),
                .init(color: .black.opacity(0.78), location: 0.55),
                .init(color: .black.opacity(0.92), location: 1),
            ], startPoint: .top, endPoint: .bottom)

            VStack(alignment: .leading, spacing: 0) {
                Spacer(minLength: 0)
                if modelo.cliente.editorial == nil, let k = modelo.cliente.pagina?.hero?.kicker, !k.isEmpty {
                    PastillaVidrio(texto: k).padding(.bottom, Medida.m)
                }
                let linea = [pr.fechas, pr.lugarCorto].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
                if !linea.isEmpty {
                    Text(linea.uppercased())
                        .font(Tipo.dato(13, relativeTo: .caption)).foregroundStyle(.white)
                        .lineLimit(1).minimumScaleFactor(0.8)
                }
                Text(titulo)
                    .font(Tipo.heroe(tamTitulo)).tracking(Tipo.apretado(tamTitulo))
                    .foregroundStyle(.white)
                    .lineLimit(2).minimumScaleFactor(0.7)
                    .padding(.top, Medida.s)
                    .accessibilityAddTraits(.isHeader)
                if let lema = pr.lema, !lema.isEmpty {
                    Text(lema).font(Tipo.secundario()).foregroundStyle(.white.opacity(0.8)).padding(.top, Medida.xs)
                        .lineLimit(3)
                }
                estadoVenta(abierta: abierta, cancelado: cancelado)
            }
            .padding(Medida.margen)
        }
        .frame(height: alto)
        .clipShape(forma)
        .shadow(color: .black.opacity(p.oscuro ? 0 : 0.14), radius: 20, y: 10)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }

    @ViewBuilder private func estadoVenta(abierta: Bool, cancelado: Bool) -> some View {
        if cancelado {
            PastillaVidrio(texto: "Evento cancelado", icono: "xmark.circle").padding(.top, Medida.l)
        } else if abierta {
            HStack(spacing: Medida.s) {
                Circle().fill(Paleta.oscura.exito).frame(width: 8, height: 8).accessibilityHidden(true)
                Text(modelo.carga.evento?.precioMin.map { "Venta abierta · desde \(Formato.pesos($0))" } ?? "Venta abierta")
            }
            .font(Tipo.nota()).foregroundStyle(.white)
            .padding(.horizontal, Medida.m).padding(.vertical, Medida.s)
            .background(.ultraThinMaterial, in: Capsule())
            .environment(\.colorScheme, .dark)
            .padding(.top, Medida.l)
        } else if let apertura {
            // La cuenta dice a qué cuenta: la fecha de apertura va justo encima, dentro del cartel.
            Text(Formato.aperturaVenta(apertura))
                .font(Tipo.nota()).foregroundStyle(.white.opacity(0.85))
                .lineLimit(2)
                .padding(.top, Medida.l)
            CuentaRegresiva(apertura: apertura).padding(.top, Medida.s)
        } else if let mensaje = modelo.carga.evento?.sale?.message, !mensaje.isEmpty {
            Text(mensaje).font(Tipo.nota()).foregroundStyle(.white.opacity(0.85)).padding(.top, Medida.l)
        }
    }

    @ViewBuilder private func llamados(abierta: Bool) -> some View {
        if abierta {
            llamado("Comprar boletos", icono: "ticket") { modelo.pestana = .comprar }
        } else if let apertura {
            if modelo.avisoActivo {
                // Ya activado: tonal con la campana llena; tocar de nuevo ofrece dejar de avisar.
                BotonTonal(texto: "Te avisaremos · \(Avisos.fechaCorta(apertura))", icono: "bell.fill") { dejarAviso = true }
                    .accessibilityLabel("Te avisaremos cuando abra la venta, \(Avisos.fechaCorta(apertura))")
                    .accessibilityHint("Toca para dejar de recibir el aviso")
            } else {
                llamado("Avisarme cuando abra", icono: "bell") { avisar() }
                    .accessibilityHint("Te mandamos una notificación cuando abra la venta")
            }
            // Secundarios en texto: el calendario (respaldo del aviso) y los precios.
            ViewThatFits(in: .horizontal) {
                HStack(spacing: Medida.s) { secundarios }
                VStack(spacing: 0) { secundarios }
            }
            .frame(maxWidth: .infinity)
        } else {
            llamado("Ver boletos", icono: "ticket") { modelo.pestana = .comprar }
        }
        if let h = modelo.cliente.pagina?.hero, modelo.cliente.editorial == nil,
           let etiqueta = h.secondaryLabel, !etiqueta.isEmpty, let destino = h.secondaryTarget, !destino.isEmpty {
            BotonTexto(texto: etiqueta, icono: "arrow.down") { alSecundario(destino) }
                .frame(maxWidth: .infinity)
        }
    }

    @ViewBuilder private var secundarios: some View {
        BotonTexto(texto: "Agregar al calendario", icono: "calendar.badge.plus") { agendar = true }
        BotonTexto(texto: "Ver precios") { modelo.pestana = .comprar }
    }

    /// Pide permiso de notificaciones en contexto (al tocar). Si lo niega: aviso y el calendario de respaldo.
    private func avisar() {
        Task {
            if await modelo.activarAviso() {
                modelo.aviso = "Te avisaremos cuando abra la venta"
            } else {
                modelo.aviso = "Activa las notificaciones en Ajustes para avisarte"
                agendar = true
            }
        }
    }

    @ViewBuilder
    private func llamado(_ texto: String, icono: String, accion: @escaping () -> Void) -> some View {
        if conAcceso {
            BotonTonal(texto: texto, icono: icono, accion: accion)
        } else {
            BotonPrimario(texto: texto, icono: icono, accion: accion)
        }
    }
}

/// Días · horas · minutos a la apertura de la venta, en mono sobre vidrio.
private struct CuentaRegresiva: View {
    let apertura: Date

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { ctx in
            let seg = max(0, Int(apertura.timeIntervalSince(ctx.date)))
            HStack(spacing: 0) {
                Unidad(valor: seg / 86_400, etiqueta: "días")
                separador
                Unidad(valor: (seg % 86_400) / 3_600, etiqueta: "horas")
                separador
                Unidad(valor: (seg % 3_600) / 60, etiqueta: "min")
            }
            .padding(.vertical, Medida.m)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
            .environment(\.colorScheme, .dark)
            .accessibilityElement(children: .combine)
            .accessibilityLabel("La venta abre en \(seg / 86_400) días, \((seg % 86_400) / 3_600) horas y \((seg % 3_600) / 60) minutos")
        }
    }

    private var separador: some View {
        Rectangle().fill(.white.opacity(0.18)).frame(width: 0.5, height: 32)
    }
}

private struct Unidad: View {
    let valor: Int
    let etiqueta: String
    var body: some View {
        VStack(spacing: 2) {
            Text(String(format: "%02d", valor)).font(Tipo.dato(28, relativeTo: .title)).monospacedDigit().foregroundStyle(.white)
                .contentTransition(.numericText())
            Text(etiqueta).font(Tipo.nota()).foregroundStyle(.white.opacity(0.7))
        }
        .frame(maxWidth: .infinity)
    }
}
