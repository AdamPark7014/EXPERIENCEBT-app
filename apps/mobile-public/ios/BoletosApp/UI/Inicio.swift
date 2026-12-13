import SwiftUI

struct Inicio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir

    var body: some View {
        let c = modelo.catalogo
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if case let .error(_, sinRed) = modelo.carga {
                    Tarjeta {
                        HStack(spacing: 12) {
                            Image(systemName: "wifi.slash").foregroundStyle(p.aviso)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(sinRed ? "Sin conexión" : "No cargó la información").font(Tipo.renglon()).foregroundStyle(p.texto)
                                Text("Desliza hacia abajo para reintentar. Tus boletos siguen disponibles.").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                            }
                        }
                    }
                    .padding(.horizontal, 20).padding(.bottom, 12)
                }

                EncabezadoMarca().padding(.horizontal, 20).padding(.top, 4).padding(.bottom, 12)
                // La portada es un cartel de alto fijo: su letra crece hasta xLarge (el resto de la app sigue la letra del usuario).
                HeroFeria().padding(.horizontal, 12).dynamicTypeSize(...DynamicTypeSize.xLarge)

                Text("Qué vivir").font(Tipo.seccion()).foregroundStyle(p.texto)
                    .padding(.horizontal, 20).padding(.top, 30).padding(.bottom, 12)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 12) {
                        ForEach(c.vivencias) { v in
                            Button {
                                if v.titulo == "Cómo llegar" { abrirMapa() } else { modelo.pestana = .info }
                            } label: {
                                VStack(alignment: .leading, spacing: 0) {
                                    Image(v.foto).resizable().aspectRatio(16 / 10, contentMode: .fill)
                                        .frame(width: 272, height: 170).clipped()
                                        .overlay(alignment: .topLeading) {
                                            Text(v.etiqueta).font(Tipo.nota()).foregroundStyle(.white)
                                                .padding(.horizontal, 12).padding(.vertical, 7)
                                                .background(Capsule().fill(.black.opacity(0.55))).padding(10)
                                        }
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(v.titulo).font(Tipo.renglon()).foregroundStyle(p.texto)
                                        Text(v.texto).font(Tipo.cuerpo()).foregroundStyle(p.apagado).lineLimit(2, reservesSpace: true)
                                    }
                                    .padding(16)
                                }
                                .frame(width: 272)
                                .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(p.superficie))
                                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                                .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(p.linea))
                            }
                            .buttonStyle(Presionable())
                        }
                    }
                    .padding(.horizontal, 20)
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(c.cifras, id: \.0) { valor, etiqueta in
                            HStack(spacing: 8) {
                                Text(valor).font(Tipo.seccion()).monospacedDigit().foregroundStyle(p.texto)
                                Text(etiqueta).font(Tipo.nota()).foregroundStyle(p.apagado)
                            }
                            .padding(.horizontal, 16).padding(.vertical, 12)
                            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(p.superficie2))
                        }
                    }
                    .padding(.horizontal, 20)
                }
                .padding(.top, 18)

                Text("En la feria").font(Tipo.seccion()).foregroundStyle(p.texto)
                    .padding(.horizontal, 20).padding(.top, 30).padding(.bottom, 6)
                ForEach(c.atracciones) { a in
                    HStack(spacing: 14) {
                        IconoTinta(sistema: a.icono.sistema, color: a.color, lado: 52)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(a.nombre).font(Tipo.renglon()).foregroundStyle(p.texto)
                            Text(a.texto).font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 20).padding(.vertical, 8)
                    .accessibilityElement(children: .combine)
                }

                Button(action: abrirMapa) {
                    Tarjeta {
                        HStack(spacing: 14) {
                            IconoTinta(sistema: "mappin.and.ellipse", color: p.foco)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(c.sede).font(Tipo.renglon()).foregroundStyle(p.texto)
                                Text("\(c.horario) · Abrir en Mapas").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                            }
                        }
                    }
                }
                .buttonStyle(Presionable())
                .padding(.horizontal, 20).padding(.top, 22)

                SelloEbt()
            }
        }
        .background(p.fondo)
        .refreshable { await modelo.recargar() }
    }

    private func abrirMapa() {
        let q = modelo.catalogo.mapsQuery.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
        if let url = URL(string: "maps://?q=\(q)") { abrir(url) }
    }
}

/// Portada a lo App Store «Hoy»: foto nocturna de la feria, título en cromo y la cuenta regresiva en vidrio.
struct HeroFeria: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @State private var agendar = false
    private let forma = RoundedRectangle(cornerRadius: 32, style: .continuous)
    /// Teléfonos bajos (iPhone SE): portada y título más compactos para que los botones queden a la vista.
    private let compacto = UIScreen.main.bounds.height < 700
    private var alto: CGFloat { compacto ? 440 : 540 }
    private var tamTitulo: CGFloat { compacto ? 34 : 44 }

    var body: some View {
        let c = modelo.catalogo
        let apertura = modelo.carga.evento?.salesStartAt ?? c.aperturaPorOmision
        VStack(spacing: 0) {
            ZStack(alignment: .bottomLeading) {
                Color.clear.frame(maxWidth: .infinity).frame(height: alto)
                    .overlay { Image("foto_llegar").resizable().scaledToFill() }.clipped()
                    .accessibilityHidden(true)
                LinearGradient(stops: [
                    .init(color: .black.opacity(0.25), location: 0),
                    .init(color: .clear, location: compacto ? 0.1 : 0.18),
                    .init(color: .clear, location: compacto ? 0.14 : 0.3),
                    .init(color: .black.opacity(compacto ? 0.8 : 0.72), location: compacto ? 0.36 : 0.5),
                    .init(color: .black.opacity(0.95), location: 1),
                ], startPoint: .top, endPoint: .bottom)

                VStack(alignment: .leading, spacing: 0) {
                    Spacer(minLength: 0)
                    Etiqueta(texto: "\(c.fechas) · Los Fuertes", color: Color(hex: 0xD9DDE3))
                    Text("Feria de Puebla").font(.custom("Geist", size: tamTitulo, relativeTo: .largeTitle).weight(.bold))
                        .foregroundStyle(Cromo.degradado).lineLimit(1).minimumScaleFactor(0.7).padding(.top, 6)
                        .accessibilityLabel("\(c.nombre) \(c.edicion)").accessibilityAddTraits(.isHeader)
                    Text(c.edicion).font(.custom("Geist", size: tamTitulo, relativeTo: .largeTitle).weight(.light))
                        .foregroundStyle(.white.opacity(0.92)).accessibilityHidden(true)
                    let desde = "Desde \(Formato.pesos(modelo.carga.evento?.precioMin ?? 50))"
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 8) {
                            PastillaVidrio(texto: desde, icono: "ticket")
                            PastillaVidrio(texto: "Teatro del Pueblo incluido", icono: "music.mic")
                        }
                        HStack(spacing: 8) {
                            PastillaVidrio(texto: desde, icono: "ticket")
                            PastillaVidrio(texto: "Teatro incluido", icono: "music.mic")
                        }
                    }
                    .padding(.top, 12)
                    if modelo.carga.ventaAbierta {
                        Text("La venta está abierta").font(Tipo.renglon()).foregroundStyle(.white).padding(.top, 18)
                    } else {
                        TimelineView(.periodic(from: .now, by: 30)) { ctx in
                            let seg = max(0, Int(apertura.timeIntervalSince(ctx.date)))
                            HStack(spacing: 0) {
                                Unidad(valor: seg / 86_400, etiqueta: "días")
                                Divider().frame(height: 34).overlay(.white.opacity(0.2))
                                Unidad(valor: (seg % 86_400) / 3_600, etiqueta: "horas")
                                Divider().frame(height: 34).overlay(.white.opacity(0.2))
                                Unidad(valor: (seg % 3_600) / 60, etiqueta: "min")
                            }
                            .padding(.vertical, 10)
                            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                            .environment(\.colorScheme, .dark)
                            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(.white.opacity(0.16)))
                        }
                        .padding(.top, 18)
                        Text("La venta en línea abre el 15 de enero, 10:00 a. m.").font(Tipo.nota())
                            .foregroundStyle(Color(hex: 0xD9DDE3)).padding(.top, 10)
                    }
                }
                .padding(20)
            }
            .frame(height: alto)
            .clipShape(forma)
            .overlay(BordeCromo(forma: forma, grosor: 1.2))
            .shadow(color: .black.opacity(p.oscuro ? 0.5 : 0.18), radius: 24, y: 12)

            VStack(spacing: 10) {
                if modelo.carga.ventaAbierta {
                    BotonCromo(texto: "Comprar boletos", icono: "ticket") { modelo.pestana = .comprar }
                } else {
                    BotonCromo(texto: "Recordármelo en mi calendario", icono: "calendar.badge.plus") { agendar = true }
                    BotonVidrio(texto: "Ver precios", icono: "ticket") { modelo.pestana = .comprar }
                }
            }
            .padding(.horizontal, 8).padding(.top, 16)
        }
        .sheet(isPresented: $agendar) {
            AgendarEvento(titulo: "Abre la venta: \(c.nombre) \(c.edicion)", inicio: apertura, enlace: c.web.appendingPathComponent("boletos"))
                .ignoresSafeArea()
        }
    }
}

/// Cuenta regresiva a la apertura de la venta; al abrir, el botón de compra.
struct CuentaRegresiva: View {
    @Environment(Modelo.self) private var modelo
    @State private var agendar = false

    var body: some View {
        let c = modelo.catalogo
        let apertura = modelo.carga.evento?.salesStartAt ?? c.aperturaPorOmision
        VStack(alignment: .leading, spacing: 0) {
            if modelo.carga.ventaAbierta {
                Etiqueta(texto: "Boletos oficiales", color: Color(hex: 0xC7CCD4))
                Text("La venta está abierta").font(Tipo.seccion()).foregroundStyle(Color(hex: 0xF4F6F8)).padding(.top, 6)
                Text("Paga con tarjeta o Mercado Pago y recibe tu QR al instante.").font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xA3AAB4)).padding(.top, 4)
                BotonCromo(texto: "Comprar boletos", icono: "ticket") { modelo.pestana = .comprar }.padding(.top, 16)
            } else {
                Etiqueta(texto: "La venta en línea abre en", color: Color(hex: 0xC7CCD4))
                TimelineView(.periodic(from: .now, by: 30)) { ctx in
                    let s = max(0, Int(apertura.timeIntervalSince(ctx.date)))
                    HStack(spacing: 10) {
                        Unidad(valor: s / 86_400, etiqueta: "días")
                        Unidad(valor: (s % 86_400) / 3_600, etiqueta: "horas")
                        Unidad(valor: (s % 3_600) / 60, etiqueta: "min")
                    }
                }
                .padding(.top, 10)
                Label("15 de enero de 2027 · 10:00 a. m.", systemImage: "calendar.badge.clock")
                    .font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xD9DDE3)).padding(.top, 12)
                BotonCromo(texto: "Recordármelo en mi calendario", icono: "calendar.badge.plus") { agendar = true }.padding(.top, 16)
                Button { modelo.pestana = .comprar } label: {
                    Text("Ver precios").font(Tipo.boton()).foregroundStyle(Color(hex: 0xF4F6F8))
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .overlay(Capsule().strokeBorder(.white.opacity(0.22)))
                }
                .buttonStyle(Presionable()).padding(.top, 10)
            }
        }
        .padding(20)
        .background(RoundedRectangle(cornerRadius: 26, style: .continuous).fill(LinearGradient(colors: [Color(hex: 0x14171C), Color(hex: 0x060708)], startPoint: .topLeading, endPoint: .bottomTrailing)))
        .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(.white.opacity(0.12)))
        .sheet(isPresented: $agendar) {
            AgendarEvento(titulo: "Abre la venta: \(c.nombre) \(c.edicion)", inicio: apertura, enlace: c.web.appendingPathComponent("boletos"))
                .ignoresSafeArea()
        }
    }
}

private struct Unidad: View {
    let valor: Int
    let etiqueta: String
    var body: some View {
        VStack(spacing: 0) {
            Text(String(format: "%02d", valor)).font(Tipo.titulo()).monospacedDigit().foregroundStyle(Cromo.degradado)
            Text(etiqueta).font(Tipo.nota()).foregroundStyle(Color(hex: 0xA3AAB4))
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }
}
