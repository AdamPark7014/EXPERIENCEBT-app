import MapKit
import SwiftUI

/// Inicio de un evento: saludo y lo pendiente en una línea → el cartel del evento con su único botón («Abrir QR» si ya hay
/// boleto) → mosaico de accesos → «Lo que sigue» con fechas → la sede con su mapa → el contenido del evento.
struct Inicio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    @State private var asistente = false
    @State private var agendar = false

    /// Boleto vigente de este evento: vive en el cartel. El de otro evento va en su propia tarjeta.
    private var propio: OrdenGuardada? {
        modelo.pagadas.first { $0.host == modelo.cliente.host && ($0.eventoSlug == nil || $0.eventoSlug == modelo.cliente.slugPrincipal) }
    }
    private var inicia: Date? {
        (modelo.carga.evento?.startsAt ?? modelo.cliente.hechos?.inicia ?? propio?.inicia).flatMap { $0 > .now ? $0 : nil }
    }
    private var termina: Date? { modelo.carga.evento?.endsAt ?? modelo.cliente.hechos?.termina }
    /// Apertura de la venta, solo mientras siga cerrada y en el futuro.
    private var apertura: Date? {
        guard !modelo.carga.ventaAbierta else { return nil }
        let e = modelo.carga.evento
        return (e?.salesStartAt ?? e?.sale?.nextChangeAt ?? e?.sale?.countdownTo ?? modelo.presentacion.apertura).flatMap { $0 > .now ? $0 : nil }
    }
    private var porAceptar: Int { modelo.buzon.recibidas.filter(\.pendiente).count }

    var body: some View {
        let pr = modelo.presentacion
        let ajeno = propio == nil ? modelo.pagadas.first : nil
        let conFicha = !(modelo.cliente.pagina?.seccionesVisibles.isEmpty ?? true)
        let conEditorial = !conFicha && !(pr.vivencias.isEmpty && pr.atracciones.isEmpty)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                CabeceraInicio(resumen: resumen(pr)).padding(.top, Medida.xs)

                if case let .error(_, sinRed) = modelo.carga {
                    FranjaInfo(icono: "wifi.slash",
                               titulo: sinRed ? "Sin conexión" : "No cargó la información",
                               detalle: "Desliza hacia abajo para reintentar. Tus boletos siguen abriendo.")
                        .padding(.top, Medida.m)
                }

                if let ajeno {
                    TuAcceso(orden: ajeno, otras: modelo.pagadas.count - 1).padding(.top, Medida.l)
                }

                CartelEvento(boleto: propio, apertura: apertura, inicia: inicia, conPrimario: ajeno == nil)
                    .padding(.top, Medida.l)

                MosaicoAccesos(accesos: accesos(pr)).padding(.top, Medida.l)

                let fechas = hitos(pr)
                if !fechas.isEmpty {
                    TituloBloque(texto: "Lo que sigue").padding(.top, Medida.xl).padding(.bottom, Medida.m)
                    LoQueSigue(hitos: fechas)
                }

                if conEditorial, let sede = pr.sede, !sede.isEmpty {
                    TituloBloque(texto: "Cómo llegar").padding(.top, Medida.xl).padding(.bottom, Medida.m)
                    TarjetaSede(sede: sede, direccion: pr.direccion,
                                consulta: pr.mapsQuery ?? [sede, pr.direccion].compactMap { $0 }.joined(separator: ", "),
                                punto: punto, abrir: abrirMapa)
                }
            }
            .padding(.horizontal, Medida.margen)

            if conEditorial {
                editorial(pr)
            } else {
                PaginaEvento(evento: modelo.carga.evento, host: modelo.cliente.host, esPrincipal: true) {
                    modelo.pestana = .comprar
                }
                .padding(.top, Medida.xxl)
            }

            SelloEbt().padding(.bottom, Medida.l)
        }
        .defaultScrollAnchor(aMedias ? .center : nil)
        .background(p.fondo)
        .refreshable { await modelo.recargar() }
        .sheet(isPresented: $asistente) {
            HojaAsistente().presentationDragIndicator(.visible).environment(\.paleta, p)
        }
        .sheet(isPresented: $agendar) {
            if let fecha = apertura ?? inicia {
                AgendarEvento(titulo: apertura != nil ? "Abre la venta: \(pr.titulo)" : pr.titulo, inicio: fecha,
                              enlace: modelo.cliente.web.appendingPathComponent("boletos"))
                    .ignoresSafeArea()
            }
        }
    }

    /// Capturas: `-bajar YES` abre el Inicio a media pantalla para fotografiar lo que queda abajo.
    private var aMedias: Bool {
        #if DEBUG
        return UserDefaults.standard.bool(forKey: "bajar")
        #else
        return false
        #endif
    }

    private var punto: CLLocationCoordinate2D? {
        guard let v = modelo.carga.evento?.venue, let la = v.latitude?.valor, let lo = v.longitude?.valor, la != 0 || lo != 0 else { return nil }
        return CLLocationCoordinate2D(latitude: la, longitude: lo)
    }

    private func resumen(_ pr: Presentacion) -> String {
        if porAceptar == 1 { return "Te enviaron un boleto: acéptalo en Mis boletos" }
        if porAceptar > 1 { return "Te enviaron \(porAceptar) boletos: acéptalos en Mis boletos" }
        if propio != nil { return inicia.map { "Tu boleto está listo. Es \(Falta.texto($0))" } ?? "Tu boleto está listo para la entrada" }
        if let apertura { return "La venta abre \(Falta.texto(apertura))" }
        return modelo.carga.ventaAbierta ? "Los boletos ya están a la venta" : pr.titulo
    }

    private func hitos(_ pr: Presentacion) -> [Hito] {
        var r: [Hito] = []
        if let apertura {
            r.append(Hito(cuando: apertura, titulo: "Abre la venta en línea",
                          detalle: "\(Formato.horaSede(apertura)) · \(Falta.texto(apertura))", color: ColorModulo.boleto))
        }
        if let inicia {
            let fin = termina.flatMap { Falta.variosDias(inicia, $0) ? $0 : nil }
            if fin == nil, let puertas = modelo.carga.evento?.doorsAt, puertas < inicia {
                r.append(Hito(cuando: puertas, titulo: "Abren las puertas", detalle: Formato.horaSede(puertas), color: ColorModulo.aviso))
            }
            r.append(Hito(cuando: inicia, titulo: fin == nil ? "Empieza" : "Primer día",
                          detalle: "\(Formato.horaSede(inicia)) · \(pr.sede ?? pr.titulo)", color: ColorModulo.fecha))
            if let fin {
                // Cierra de madrugada: la hoja enseña el último día del evento, no el siguiente.
                r.append(Hito(cuando: fin.addingTimeInterval(-6 * 3600), titulo: "Último día",
                              detalle: "Cierra a las \(Formato.horaSede(fin))", color: ColorModulo.mapa))
            }
        }
        return r
    }

    private func accesos(_ pr: Presentacion) -> [AccesoRapido] {
        var r = [
            AccesoRapido(titulo: modelo.carga.ventaAbierta ? "Comprar" : "Precios", icono: "ticket.fill", color: ColorModulo.boleto) { modelo.pestana = .comprar },
            AccesoRapido(titulo: "Mis boletos", icono: "qrcode", color: ColorModulo.fecha, globo: porAceptar) { modelo.pestana = .cartera },
        ]
        if pr.mapa != nil {
            r.append(AccesoRapido(titulo: "Cómo llegar", icono: "mappin.and.ellipse", color: ColorModulo.lugar) { abrirMapa() })
        }
        if modelo.carga.evento?.porMapa == true {
            r.append(AccesoRapido(titulo: "Mapa 3D", icono: "cube.fill", color: ColorModulo.mapa) { modelo.pestana = .comprar })
        } else if apertura ?? inicia != nil {
            r.append(AccesoRapido(titulo: "Calendario", icono: "calendar.badge.plus", color: ColorModulo.mapa) { agendar = true })
        }
        r.append(AccesoRapido(titulo: "Asistente", icono: "sparkles", color: ColorModulo.magia) { asistente = true })
        r.append(AccesoRapido(titulo: "Recuperar", icono: "arrow.counterclockwise", color: ColorModulo.aviso) {
            modelo.pestana = .cartera
            modelo.recuperarAbierto = true
        })
        r.append(AccesoRapido(titulo: "Preguntas", icono: "questionmark.bubble.fill", color: ColorModulo.neutro) { modelo.pestana = .info })
        r.append(AccesoRapido(titulo: "Mi cuenta", icono: "person.fill", color: ColorModulo.persona) { modelo.cuentaAbierta = true })
        return r
    }

    /// «Qué vivir» (carrusel con foto) y «En la feria» (lista agrupada): el editorial de la build.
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
            }
            .padding(.horizontal, Medida.margen)
        }
    }

    private func abrirMapa() {
        if let url = modelo.presentacion.mapa { abrir(url) }
    }
}

/// Tarjeta de «Qué vivir»: foto 16:10 y, debajo, su tema, el título y una línea.
private struct TarjetaVivencia: View {
    @Environment(\.paleta) private var p
    let vivencia: Editorial.Vivencia

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color.clear.frame(width: 264, height: 165)
                .overlay { ImagenCliente(ref: vivencia.foto) }
                .clipped()
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Medida.xs) {
                Text(vivencia.etiqueta).font(Tipo.nota()).foregroundStyle(p.apagado)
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
                Color.clear.frame(width: 56, height: 56)
                    .overlay {
                        if let foto = modelo.imagenPase(orden), !foto.isEmpty {
                            ImagenCliente(ref: foto)
                        } else {
                            // Sin foto: el ícono de boleto; antes quedaba un cuadro vacío.
                            ZStack {
                                p.profundo
                                Image(systemName: "ticket").font(.system(size: 24)).foregroundStyle(.white)
                            }
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous))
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

/// El cartel del evento: su arte a sangre con el nombre encima y, debajo, los días que faltan y un solo botón. Con el boleto
/// ya comprado, el botón abre el QR.
struct CartelEvento: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let boleto: OrdenGuardada?
    let apertura: Date?
    let inicia: Date?
    /// `false`: el primario de la pantalla ya está en la tarjeta del boleto de otro evento.
    let conPrimario: Bool
    @State private var dejarAviso = false
    /// Teléfonos bajos (iPhone SE): portada y título más compactos para que el botón quede a la vista.
    private let compacto = UIScreen.main.bounds.height < 700
    private var tam: CGFloat { compacto ? 30 : 36 }

    private var titulo: String {
        if modelo.cliente.editorial == nil, let h = modelo.cliente.pagina?.hero {
            let t = [h.titleLight, h.titleBold].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
            if !t.isEmpty { return t }
        }
        return modelo.presentacion.titulo
    }

    var body: some View {
        let pr = modelo.presentacion
        let conFoto = !(pr.portada ?? "").isEmpty
        let cancelado = modelo.carga.evento?.cancelado ?? false
        VStack(alignment: .leading, spacing: 0) {
            // Una foto va a sangre con el nombre encima; un cartel con letras se enseña entero y el nombre baja a la tarjeta.
            if !conFoto || modelo.esFoto(pr.portada) {
                nombre(pr, tinta: .white, segunda: .white.opacity(0.92))
                    .padding(.horizontal, Medida.margen).padding(.bottom, Medida.l).padding(.top, 64)
                    .frame(maxWidth: .infinity, minHeight: conFoto ? (compacto ? 220 : 300) : 180, alignment: .bottomLeading)
                    .background {
                        p.profundo
                            .overlay { if conFoto { ImagenCliente(ref: pr.portada) } }
                            .overlay {
                                LinearGradient(stops: [
                                    .init(color: .black.opacity(0.30), location: 0),
                                    .init(color: .black.opacity(0.12), location: 0.35),
                                    .init(color: .black.opacity(0.88), location: 1),
                                ], startPoint: .top, endPoint: .bottom)
                            }
                            .clipped()
                            .accessibilityHidden(true)
                    }
                    .overlay(alignment: .topLeading) { estado(cancelado, vidrio: true).padding(Medida.l) }
            } else {
                ImagenCliente(ref: pr.portada, alt: "Cartel de \(titulo)", ajuste: .fit)
                    .frame(maxWidth: .infinity, minHeight: 150, maxHeight: 420)
                    .background(p.profundo)
                VStack(alignment: .leading, spacing: Medida.m) {
                    estado(cancelado, vidrio: false)
                    nombre(pr, tinta: p.texto, segunda: p.apagado)
                }
                .padding(.horizontal, Medida.l).padding(.top, Medida.l)
            }

            VStack(alignment: .leading, spacing: Medida.l) {
                // Con la venta cerrada se cuenta hacia la apertura (es lo que la persona espera); si no, hacia el evento.
                if !cancelado, let meta = boleto == nil ? (apertura ?? inicia) : inicia {
                    HStack(spacing: Medida.l) {
                        AnilloDias(cuando: meta)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(cuenta(meta, venta: boleto == nil && apertura != nil))
                                .font(Tipo.renglon()).foregroundStyle(p.texto)
                            Text(Formato.rangoFechas(meta, nil)).font(Tipo.secundario()).foregroundStyle(p.apagado)
                        }
                        Spacer(minLength: 0)
                    }
                    .accessibilityElement(children: .combine)
                }
                if !cancelado { llamado }
            }
            .padding(Medida.l)
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .tarjeta(radio: 28)
        .confirmationDialog("¿Dejar de avisarte?", isPresented: $dejarAviso, titleVisibility: .visible) {
            Button("Dejar de avisarme", role: .destructive) { modelo.desactivarAviso() }
        } message: {
            Text("Ya no recibirás los avisos de la apertura de la venta.")
        }
    }

    private func cuenta(_ meta: Date, venta: Bool) -> String {
        if Falta.dias(meta) == 0 { return venta ? "La venta abre \(Falta.texto(meta))" : "El evento es hoy" }
        return venta ? "Para que abra la venta" : "Para el evento"
    }

    private func nombre(_ pr: Presentacion, tinta: Color, segunda: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(titulo)
                .font(Tipo.heroe(tam)).tracking(Tipo.apretado(tam)).foregroundStyle(tinta)
                .lineLimit(3).minimumScaleFactor(0.7)
                .accessibilityAddTraits(.isHeader)
            let datos = [pr.fechas, pr.sede ?? pr.lugarCorto].compactMap { $0 }.filter { !$0.isEmpty }
            if !datos.isEmpty {
                Text(datos.joined(separator: "\n")).font(Tipo.fila()).foregroundStyle(segunda)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder private func estado(_ cancelado: Bool, vidrio: Bool) -> some View {
        if cancelado {
            sello("Evento cancelado", "xmark.circle", .error, vidrio)
        } else if let boleto {
            sello(boleto.accesos > 1 ? "\(boleto.accesos) boletos listos" : "Tu boleto está listo", "checkmark.circle.fill", .exito, vidrio)
        } else if modelo.carga.ventaAbierta {
            sello(modelo.carga.evento?.precioMin.map { "A la venta desde \(Formato.pesos($0))" } ?? "A la venta", "ticket", .exito, vidrio)
        }
    }

    @ViewBuilder private func sello(_ texto: String, _ icono: String, _ tono: Chip.Tono, _ vidrio: Bool) -> some View {
        if vidrio {
            Label(texto, systemImage: icono).font(Tipo.nota()).foregroundStyle(.white)
                .padding(.horizontal, 10).padding(.vertical, 6)
                .background(Capsule().fill(.black.opacity(0.5)))
                .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        } else {
            Chip(texto: texto, icono: icono, tono: tono)
        }
    }

    @ViewBuilder private var llamado: some View {
        if let boleto {
            BotonPrimario(texto: "Abrir QR", icono: "qrcode") { modelo.boletoAbierto = boleto.publicId }
        } else if modelo.carga.ventaAbierta {
            boton("Comprar boletos", "ticket") { modelo.pestana = .comprar }
        } else if let apertura {
            if modelo.avisoActivo {
                BotonTonal(texto: "Te avisaremos · \(Avisos.fechaCorta(apertura))", icono: "bell.fill") { dejarAviso = true }
                    .accessibilityHint("Toca para dejar de recibir el aviso")
            } else {
                boton("Avisarme cuando abra", "bell") { avisar() }
                    .accessibilityHint("Te mandamos una notificación cuando abra la venta")
            }
        } else {
            BotonTonal(texto: "Ver boletos", icono: "ticket") { modelo.pestana = .comprar }
        }
    }

    @ViewBuilder private func boton(_ texto: String, _ icono: String, _ accion: @escaping () -> Void) -> some View {
        if conPrimario {
            BotonPrimario(texto: texto, icono: icono, accion: accion)
        } else {
            BotonTonal(texto: texto, icono: icono, accion: accion)
        }
    }

    /// Pide permiso de notificaciones en contexto (al tocar). Si lo niega, se dice cómo activarlo.
    private func avisar() {
        Task {
            modelo.aviso = await modelo.activarAviso()
                ? "Te avisaremos cuando abra la venta"
                : "Activa las notificaciones en Ajustes para avisarte"
        }
    }
}
