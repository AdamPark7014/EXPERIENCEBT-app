import SwiftUI

/// Inicio: marca compacta → «Tu acceso» (si ya hay boleto) → héroe con un solo llamado → «Qué vivir» → «En la feria».
struct Inicio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir

    var body: some View {
        let c = modelo.catalogo
        let acceso = modelo.pagadas.first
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
                HeroFeria(conAcceso: acceso != nil)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.l)

                TituloBloque(texto: "Qué vivir")
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.m)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Medida.m) {
                        ForEach(c.vivencias) { v in
                            Button {
                                if v.titulo == "Cómo llegar" { abrirMapa() } else { modelo.pestana = .info }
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

                TituloBloque(texto: "En la feria")
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xl).padding(.bottom, Medida.m)
                Grupo {
                    ForEach(Array(c.atracciones.enumerated()), id: \.element.id) { i, a in
                        if i > 0 { DivisorFila() }
                        FilaGrupo(icono: a.icono.sistema, titulo: a.nombre, detalle: a.texto)
                    }
                    DivisorFila()
                    Button(action: abrirMapa) {
                        FilaGrupo(icono: "mappin.and.ellipse", titulo: c.sede, detalle: "Abrir en Mapas", accesorio: .externo)
                    }
                    .buttonStyle(PresionFila())
                }
                .padding(.horizontal, Medida.margen)

                SelloEbt()
            }
            .padding(.bottom, Medida.l)
        }
        .background(p.fondo)
        .refreshable { await modelo.recargar() }
    }

    private func abrirMapa() {
        let q = modelo.catalogo.mapsQuery.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
        if let url = URL(string: "maps://?q=\(q)") { abrir(url) }
    }
}

/// Tarjeta de «Qué vivir»: foto 16:10, etiqueta de vidrio, título y una línea.
private struct TarjetaVivencia: View {
    @Environment(\.paleta) private var p
    let vivencia: EventoCatalogo.Vivencia

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color.clear.frame(width: 264, height: 165)
                .overlay { Image(vivencia.foto).resizable().scaledToFill() }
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
private struct TuAcceso: View {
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
                    Image("foto_llegar").resizable().scaledToFill().frame(width: 56, height: 56).clipped()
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
        if let f = orden.evento?.fechas { partes.append(f) }
        if accesos > 0 { partes.append(accesos == 1 ? "1 acceso" : "\(accesos) accesos") }
        if otras > 0 { partes.append("+\(otras) orden\(otras == 1 ? "" : "es")") }
        return partes
    }
}

/// Héroe: foto nocturna de la feria, fecha en mono, «Feria de Puebla 2027» en un solo bloque y la cuenta regresiva
/// sobre vidrio. Debajo, un solo llamado (primario, o tonal si «Tu acceso» ya tiene el primario).
struct HeroFeria: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let conAcceso: Bool
    @State private var agendar = false
    @State private var dejarAviso = false
    private let forma = RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous)
    /// Teléfonos bajos (iPhone SE): portada y título más compactos para que el llamado quede a la vista.
    private let compacto = UIScreen.main.bounds.height < 700
    private var alto: CGFloat { compacto ? 360 : 440 }
    private var tamTitulo: CGFloat { compacto ? 36 : 42 }

    var body: some View {
        let c = modelo.catalogo
        let apertura = modelo.carga.evento?.salesStartAt ?? c.aperturaPorOmision
        let abierta = modelo.carga.ventaAbierta
        VStack(alignment: .leading, spacing: Medida.m) {
            ZStack(alignment: .bottomLeading) {
                Color.clear.frame(maxWidth: .infinity).frame(height: alto)
                    .overlay { Image("foto_llegar").resizable().scaledToFill() }
                    .clipped()
                    .accessibilityHidden(true)
                LinearGradient(stops: [
                    .init(color: .black.opacity(0.15), location: 0),
                    .init(color: .clear, location: 0.25),
                    .init(color: .black.opacity(0.7), location: 0.6),
                    .init(color: .black.opacity(0.92), location: 1),
                ], startPoint: .top, endPoint: .bottom)

                VStack(alignment: .leading, spacing: 0) {
                    Spacer(minLength: 0)
                    Text("\(c.fechas) · Los Fuertes".uppercased())
                        .font(Tipo.dato(13, relativeTo: .caption)).foregroundStyle(.white.opacity(0.85))
                        .lineLimit(1).minimumScaleFactor(0.8)
                    Text("\(c.nombre) \(c.edicion)")
                        .font(Tipo.heroe(tamTitulo)).tracking(Tipo.apretado(tamTitulo))
                        .foregroundStyle(.white)
                        .lineLimit(2).minimumScaleFactor(0.7)
                        .padding(.top, Medida.s)
                        .accessibilityAddTraits(.isHeader)
                    Text(c.lema).font(Tipo.secundario()).foregroundStyle(.white.opacity(0.8)).padding(.top, Medida.xs)

                    if abierta {
                        HStack(spacing: Medida.s) {
                            Circle().fill(Paleta.oscura.exito).frame(width: 8, height: 8).accessibilityHidden(true)
                            Text("Venta abierta · desde \(Formato.pesos(modelo.carga.evento?.precioMin ?? 50))")
                        }
                        .font(Tipo.nota()).foregroundStyle(.white)
                        .padding(.horizontal, Medida.m).padding(.vertical, Medida.s)
                        .background(.ultraThinMaterial, in: Capsule())
                        .environment(\.colorScheme, .dark)
                        .padding(.top, Medida.l)
                    } else {
                        // La cuenta dice a qué cuenta: la fecha de apertura va justo encima, dentro del cartel
                        // (antes era una nota gris suelta bajo el botón, lejos de los números).
                        Text(Formato.aperturaVenta(apertura))
                            .font(Tipo.nota()).foregroundStyle(.white.opacity(0.85))
                            .lineLimit(2)
                            .padding(.top, Medida.l)
                        CuentaRegresiva(apertura: apertura).padding(.top, Medida.s)
                    }
                }
                .padding(Medida.margen)
            }
            .frame(height: alto)
            .clipShape(forma)
            .shadow(color: .black.opacity(p.oscuro ? 0 : 0.14), radius: 20, y: 10)
            .dynamicTypeSize(...DynamicTypeSize.xLarge)

            if abierta {
                llamado("Comprar boletos", icono: "ticket") { modelo.pestana = .comprar }
            } else {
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
            }
        }
        .sheet(isPresented: $agendar) {
            AgendarEvento(titulo: "Abre la venta: \(c.nombre) \(c.edicion)", inicio: apertura, enlace: c.web.appendingPathComponent("boletos"))
                .ignoresSafeArea()
        }
        .confirmationDialog("¿Dejar de avisarte?", isPresented: $dejarAviso, titleVisibility: .visible) {
            Button("Dejar de avisarme", role: .destructive) { modelo.desactivarAviso() }
        } message: {
            Text("Ya no recibirás los avisos de la apertura de la venta.")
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
