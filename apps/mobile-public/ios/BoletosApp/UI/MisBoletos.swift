import SwiftUI

/// Mis boletos: título grande con «Agregar» → un pase tipo Wallet por orden → «Para el día de la feria».
struct MisBoletos: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @State private var agregar = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                TituloPantalla("Mis boletos") {
                    if !modelo.ordenes.isEmpty {
                        BotonTexto(texto: "Agregar", icono: "plus") { agregar = true }
                            .accessibilityHint("Pega el enlace de tu correo")
                    }
                }
                if modelo.ordenes.isEmpty {
                    Vacio(agregar: $agregar)
                } else {
                    ForEach(modelo.ordenes) { o in
                        Button { modelo.boletoAbierto = o.publicId } label: { PaseOrden(orden: o) }
                            .buttonStyle(Presionable())
                    }
                    DiaDeLaFeria(agregar: $agregar).padding(.top, Medida.s)
                }
            }
            .padding(.horizontal, Medida.margen).padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
        .refreshable { await modelo.sincronizarTodo() }
        .onAppear { modelo.marcarVistas() }
        // Un boleto que se paga con la pestaña ya abierta: el punto rosa se apaga sin tener que salir y volver.
        .onChange(of: modelo.hayNuevo) { _, n in if n { modelo.marcarVistas() } }
        .sheet(isPresented: $agregar) {
            HojaAgregar()
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
    }
}

/// Lo que sirve tener a la mano el día del evento: llegar, agregar otro boleto y cómo entrar.
private struct DiaDeLaFeria: View {
    @Environment(Modelo.self) private var modelo
    @Binding var agregar: Bool

    var body: some View {
        let c = modelo.catalogo
        Grupo(titulo: "Para el día de la feria") {
            Button { modelo.pestana = .info } label: {
                FilaGrupo(icono: "mappin.and.ellipse", titulo: "Cómo llegar", detalle: c.sede, accesorio: .flecha)
            }
            .buttonStyle(PresionFila())
            DivisorFila()
            Button { agregar = true } label: {
                FilaGrupo(icono: "doc.on.clipboard", titulo: "Agregar otro boleto", detalle: "Pega el enlace de tu correo", accesorio: .flecha)
            }
            .buttonStyle(PresionFila())
            DivisorFila()
            FilaGrupo(icono: "sun.max", titulo: "En la puerta", detalle: "Abre tu boleto: el brillo sube solo para el lector")
            DivisorFila()
            FilaGrupo(icono: "wifi.slash", titulo: "Sin señal también entra", detalle: "El QR se firma en este teléfono cada pocos segundos")
        }
    }
}

private struct Vacio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Binding var agregar: Bool

    var body: some View {
        VStack(spacing: 0) {
            Image("arte_boletos").resizable().aspectRatio(16 / 10, contentMode: .fill)
                .clipShape(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous))
                .accessibilityHidden(true)
            Text("Aquí vivirán tus boletos").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .multilineTextAlignment(.center).padding(.top, Medida.xl)
            Text("Al comprar, tu QR queda guardado en este teléfono y entra sin señal en la puerta.")
                .font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.center).padding(.top, Medida.s)
            BotonPrimario(texto: "Comprar boletos", icono: "ticket") { modelo.pestana = .comprar }.padding(.top, Medida.xl)
            BotonTonal(texto: "Ya compré: pegar enlace", icono: "doc.on.clipboard") { agregar = true }.padding(.top, Medida.m)
        }
    }
}

/// Pase al estilo Wallet: foto del evento, nombre en cromo, fecha en mono y el estado del QR dinámico.
private struct PaseOrden: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let orden: OrdenGuardada
    private let forma = RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous)

    var body: some View {
        VStack(spacing: 0) {
            ZStack(alignment: .bottomLeading) {
                FotoConVelo(foto: "foto_llegar", alto: 156)
                HStack(alignment: .bottom, spacing: Medida.m) {
                    VStack(alignment: .leading, spacing: Medida.xs) {
                        Text((orden.evento?.fechas ?? "Boleto").uppercased())
                            .font(Tipo.dato(13, relativeTo: .caption)).foregroundStyle(.white.opacity(0.85))
                        Text(orden.titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22))
                            .foregroundStyle(Cromo.degradado).multilineTextAlignment(.leading).lineLimit(2)
                    }
                    Spacer(minLength: 0)
                    Image("ebt_marca").resizable().scaledToFit().frame(width: 28, height: 28).accessibilityHidden(true)
                }
                .padding(Medida.l)
            }
            .frame(height: 156)

            HStack(spacing: Medida.m) {
                VStack(alignment: .leading, spacing: 2) {
                    Etiqueta(texto: "Accesos")
                    Text(orden.accesos > 0 ? String(orden.accesos) : "—").font(Tipo.dato(17, relativeTo: .headline)).foregroundStyle(p.texto)
                }
                Spacer(minLength: Medida.s)
                estado
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado.opacity(0.7))
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
            .frame(minHeight: 64)
            .background(p.superficie)
        }
        .clipShape(forma)
        .overlay(BordeCromo(forma: forma, grosor: 1))
        .shadow(color: .black.opacity(p.oscuro ? 0 : 0.12), radius: 16, y: 8)
        // Pase de diseño fijo (como Wallet): la letra crece hasta xLarge.
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Abre el código QR")
    }

    @ViewBuilder private var estado: some View {
        if !orden.pagada {
            Chip(texto: "Confirmando pago", icono: "hourglass", tono: .aviso)
        } else if orden.qrListo {
            Chip(texto: "QR dinámico listo", icono: "checkmark.circle.fill", tono: .exito)
        } else if modelo.pasesEnCurso.contains(orden.publicId) {
            Chip(texto: "Activando…", icono: "arrow.down.circle")
        } else {
            Chip(texto: "Sin descargar", icono: "icloud.slash")
        }
    }
}

private struct HojaAgregar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @State private var texto = ""
    @State private var error = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("Agregar desde tu correo").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
                Text("Pega el enlace «Ver mis boletos» del correo de compra.").font(Tipo.secundario()).foregroundStyle(p.apagado)
                    .padding(.top, Medida.xs)
                TextField("Enlace del correo", text: $texto, axis: .vertical)
                    .font(Tipo.cuerpo()).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .padding(Medida.l)
                    .frame(minHeight: Medida.boton)
                    .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.fondo))
                    .overlay {
                        if error {
                            RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).strokeBorder(p.error, lineWidth: 1.5)
                        }
                    }
                    .padding(.top, Medida.xl)
                if error {
                    Text("Ese enlace no es de un boleto de ExperienceBT").font(Tipo.nota()).foregroundStyle(p.error).padding(.top, Medida.xs)
                }
                PasteButton(payloadType: String.self) { textos in
                    if let t = textos.first { texto = t; error = false }
                }
                .buttonBorderShape(.capsule)
                .controlSize(.large)
                .padding(.top, Medida.m)
                BotonPrimario(texto: "Agregar boleto", habilitado: !texto.isEmpty) {
                    if modelo.agregarDesdeEnlace(texto) != nil { cerrar() } else { error = true }
                }
                .padding(.top, Medida.xl)
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(p.superficie)
    }
}

// MARK: - Boleto abierto (QR dinámico)

/// El boleto a pantalla completa: fondo de sala, QR dinámico grande y brillo al máximo para el lector.
struct BoletoPantalla: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.dismiss) private var cerrar
    @Environment(\.scenePhase) private var fase
    let publicId: String
    @State private var brilloPrevio: CGFloat = 0.5
    @State private var confirmarQuitar = false
    @State private var pagina: Int? = 0
    @State private var cache = CacheQr()

    private let gris = Color(hex: 0xA3AAB4)

    var body: some View {
        let orden = modelo.ordenes.first { $0.publicId == publicId }
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                barraSuperior

                if let orden {
                    if !orden.pagada {
                        Aviso(icono: "hourglass", titulo: "Confirmando tu pago",
                              texto: "Tu QR aparece aquí en cuanto se acredite el pago. Abre la app con señal para actualizar.",
                              boton: "Revisar ahora", cargando: modelo.pasesEnCurso.contains(publicId)) {
                            Task { await modelo.sincronizar(publicId, forzar: true) }
                        }
                        .padding(Medida.margen)
                    } else if let datos = orden.pases, !datos.pases.isEmpty {
                        pases(orden: orden, datos: datos)
                    } else {
                        Aviso(icono: "antenna.radiowaves.left.and.right",
                              titulo: "Conéctate una vez para activar tu QR",
                              texto: textoSinPases,
                              boton: "Reintentar", cargando: modelo.pasesEnCurso.contains(publicId)) {
                            Task { await modelo.sincronizar(publicId, forzar: true) }
                        }
                        .padding(Medida.margen)
                    }
                }
            }
            .padding(.bottom, Medida.xl)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background {
            ZStack {
                Color(hex: 0x050506)
                Image("foto_llegar").resizable().scaledToFill().blur(radius: 40).opacity(0.4)
                LinearGradient(colors: [.black.opacity(0.2), .black.opacity(0.9)], startPoint: .top, endPoint: .bottom)
            }
            .ignoresSafeArea()
            .accessibilityHidden(true)
        }
        // Solo este boleto va en oscuro: `.preferredColorScheme` aquí volteaba toda la ventana (la app de abajo
        // incluida). La paleta se fija en oscura aquí mismo: la que llega de `Raiz` depende del esquema de la app.
        .environment(\.colorScheme, .dark)
        .environment(\.paleta, .oscura)
        // Sin barra de estado: con la app en claro sus letras negras quedaban sobre el boleto oscuro.
        .statusBarHidden(true)
        .onAppear {
            brilloPrevio = UIScreen.main.brightness
            UIScreen.main.brightness = 1
            UIApplication.shared.isIdleTimerDisabled = true
            modelo.marcarVistas()
        }
        .onDisappear {
            UIScreen.main.brightness = brilloPrevio
            UIApplication.shared.isIdleTimerDisabled = false
        }
        // Pases frescos en segundo plano al abrir (la copia guardada ya se está mostrando).
        .task { await modelo.sincronizar(publicId) }
        .onChange(of: fase) { _, nueva in
            if nueva == .active { UIScreen.main.brightness = 1 }
        }
        .onChange(of: orden == nil) { _, sinOrden in
            if sinOrden { cerrar() }
        }
        .confirmationDialog("¿Quitar de este teléfono?", isPresented: $confirmarQuitar, titleVisibility: .visible) {
            Button("Quitar", role: .destructive) {
                modelo.quitar(publicId)
                cerrar()
            }
        } message: {
            Text("El boleto sigue siendo tuyo: puedes volver a agregarlo con el enlace del correo.")
        }
    }

    /// Texto del aviso «Conéctate una vez»: dice «No hubo señal» solo si el último intento falló por falta de red.
    private var textoSinPases: String {
        let base = "Con internet una sola vez, tu QR queda guardado y entra sin señal en la puerta."
        switch modelo.pasesFallaron[publicId] {
        case true?: return "No hubo señal. " + base
        case false?: return "No pudimos descargar tu QR; inténtalo de nuevo en un momento. " + base
        case nil: return base
        }
    }

    private var barraSuperior: some View {
        HStack {
            Button { cerrar() } label: {
                Image(systemName: "xmark").font(.system(size: 16, weight: .semibold)).foregroundStyle(.white)
                    .frame(width: 44, height: 44)
                    .background(.ultraThinMaterial, in: Circle())
            }
            .buttonStyle(Presionable())
            .accessibilityLabel("Cerrar boleto")
            Spacer()
            Menu {
                Button("Quitar de este teléfono", systemImage: "trash", role: .destructive) { confirmarQuitar = true }
            } label: {
                Image(systemName: "ellipsis").font(.system(size: 16, weight: .semibold)).foregroundStyle(.white)
                    .frame(width: 44, height: 44)
                    .background(.ultraThinMaterial, in: Circle())
            }
            .accessibilityLabel("Más opciones")
        }
        .padding(.horizontal, Medida.l).padding(.top, Medida.s)
    }

    @ViewBuilder
    private func pases(orden: OrdenGuardada, datos: PasesGuardados) -> some View {
        let total = datos.pases.count
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 0) {
                ForEach(datos.pases.indices, id: \.self) { i in
                    PaseQr(orden: orden, pase: datos.pases[i], n: i + 1, total: total, datos: datos, cache: cache)
                        .padding(.horizontal, Medida.margen)
                        .containerRelativeFrame(.horizontal)
                }
            }
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.paging)
        .scrollPosition(id: $pagina)
        .padding(.top, Medida.m)

        if total > 1 {
            HStack(spacing: Medida.s) {
                ForEach(0..<total, id: \.self) { i in
                    Circle().fill(.white.opacity(i == (pagina ?? 0) ? 1 : 0.3)).frame(width: 7, height: 7)
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.top, Medida.l)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Acceso \((pagina ?? 0) + 1) de \(total). Desliza para ver los demás.")
        }

        VStack(alignment: .leading, spacing: Medida.s) {
            if let sinRed = modelo.pasesFallaron[publicId] {
                if sinRed {
                    Label("Sin conexión: usando tu copia guardada.", systemImage: "wifi.slash")
                } else {
                    Label("No pudimos actualizar tus pases. Usando tu copia guardada.", systemImage: "exclamationmark.triangle")
                }
            }
            Label("Funciona sin señal. No sirven capturas: el código cambia cada \(datos.rotationSeconds) s.",
                  systemImage: "checkmark.shield")
        }
        .font(Tipo.secundario())
        .foregroundStyle(gris)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Medida.margen).padding(.top, Medida.xl)
        // Ayuda, no el boleto: con letra 2.0 ocupaba media pantalla bajo el pase.
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

/// Aviso a pantalla del boleto (sin QR todavía): nunca se muestra un código que no entraría.
private struct Aviso: View {
    let icono: String
    let titulo: String
    let texto: String
    let boton: String
    let cargando: Bool
    let accion: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Image(systemName: icono).font(.system(size: 26, weight: .semibold)).foregroundStyle(.white)
                .frame(width: 56, height: 56).background(Circle().fill(.white.opacity(0.1)))
                .accessibilityHidden(true)
            Text(titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(.white).padding(.top, Medida.l)
                .accessibilityAddTraits(.isHeader)
            Text(texto).font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xA3AAB4)).padding(.top, Medida.s)
            BotonPrimario(texto: boton, icono: "arrow.clockwise", cargando: cargando, accion: accion)
                .padding(.top, Medida.xl)
                .environment(\.paleta, .oscura)
        }
        .padding(Medida.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).fill(Color(hex: 0x15181D)))
        .overlay(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).strokeBorder(.white.opacity(0.08)))
    }
}

/// Un acceso: cabecera con foto y nombre en cromo, QR dinámico sobre blanco (zona de silencio siempre blanca),
/// reloj en vivo con segundos, «Cambia en N s» con su barra, folio y orden en mono. «Usado» si la API lo dice.
private struct PaseQr: View {
    @Environment(\.accessibilityReduceMotion) private var quieto
    let orden: OrdenGuardada
    let pase: Pase
    let n: Int
    let total: Int
    let datos: PasesGuardados
    let cache: CacheQr

    private let tinta = Color(hex: 0x07080A)
    private let tinta2 = Color(hex: 0x4A515B)
    private let verde = Color(hex: 0x0B7A4B)
    private let forma = RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous)
    /// Teléfonos bajos (iPhone SE): cabecera y QR más justos para que el paginador y la ayuda queden a la vista.
    /// El QR nunca baja de 240.
    private let compacto = UIScreen.main.bounds.height < 700
    private var altoCabecera: CGFloat { compacto ? 88 : 112 }

    var body: some View {
        VStack(spacing: 0) {
            ZStack(alignment: .bottomLeading) {
                FotoConVelo(foto: "foto_llegar", alto: altoCabecera)
                HStack(alignment: .bottom, spacing: Medida.m) {
                    VStack(alignment: .leading, spacing: Medida.xs) {
                        Text((orden.evento?.fechas ?? "").uppercased())
                            .font(Tipo.dato(13, relativeTo: .caption)).foregroundStyle(.white.opacity(0.85))
                        Text(orden.titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22))
                            .foregroundStyle(Cromo.degradado).lineLimit(1).minimumScaleFactor(0.7)
                    }
                    Spacer(minLength: 0)
                    Image("ebt_marca").resizable().scaledToFit().frame(width: 26, height: 26).accessibilityHidden(true)
                }
                .padding(Medida.l)
            }
            .frame(height: altoCabecera)

            VStack(spacing: 0) {
                HStack(alignment: .firstTextBaseline) {
                    Text((pase.lugar ?? "Entrada general").uppercased())
                        .font(Tipo.etiqueta()).tracking(0.78).foregroundStyle(tinta2)
                        .strikethrough(pase.usado, color: tinta2)
                        .lineLimit(1).minimumScaleFactor(0.8)
                    Spacer(minLength: Medida.s)
                    Text("Acceso \(n) de \(total)").font(Tipo.dato(13, relativeTo: .caption)).foregroundStyle(tinta2)
                }

                TimelineView(.periodic(from: .now, by: quieto ? 1 : 0.1)) { ctx in
                    vivo(ahora: ctx.date)
                }
                .padding(.top, Medida.m)

                Perforacion(color: tinta.opacity(0.2)).padding(.vertical, Medida.l)

                HStack(alignment: .top) {
                    dato("Folio", pase.folio)
                    Spacer(minLength: Medida.m)
                    dato("Orden", String(orden.publicId.prefix(10)).uppercased(), alineacion: .trailing)
                }
            }
            .padding(Medida.margen)
            .background(Color.white)
        }
        .clipShape(forma)
        .overlay(BordeCromo(forma: forma, grosor: 1.5))
        .shadow(color: .black.opacity(0.5), radius: 30, y: 14)
        // Pase de diseño fijo (como Wallet): la letra crece hasta xLarge; el QR nunca se encoge por la letra.
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .environment(\.colorScheme, .light)
    }

    /// QR de la ventana vigente + reloj con segundos + cuenta de la rotación.
    @ViewBuilder
    private func vivo(ahora: Date) -> some View {
        let periodoMs = Double(datos.rotationSeconds * 1000)
        let servidorMs = datos.ahoraServidorMs(ahora)
        let dentro = servidorMs.truncatingRemainder(dividingBy: periodoMs)
        let faltan = max(1, Int(((periodoMs - dentro) / 1000).rounded(.up)))
        let ventana = datos.ventana(ahora)

        VStack(spacing: Medida.m) {
            ZStack {
                if let qr = cache.imagen(pase, ventana: ventana) {
                    Image(uiImage: qr).interpolation(.none).resizable().scaledToFit()
                        .opacity(pase.usado ? 0.12 : 1)
                        .accessibilityLabel(Text(pase.usado
                            ? String(localized: "Código QR del acceso \(n), ya usado")
                            : String(localized: "Código QR dinámico del acceso \(n) de \(total)")))
                } else {
                    RoundedRectangle(cornerRadius: Medida.radioFila).fill(tinta.opacity(0.06))
                        .aspectRatio(1, contentMode: .fit)
                }
                if pase.usado {
                    Text("USADO").font(Tipo.heroe(34)).tracking(2).foregroundStyle(tinta)
                        .padding(.horizontal, Medida.xl).padding(.vertical, Medida.s)
                        .overlay(Capsule().strokeBorder(tinta, lineWidth: 3))
                        .rotationEffect(.degrees(-12))
                        .accessibilityHidden(true)
                }
            }
            .padding(Medida.m)
            .frame(minWidth: 240, maxWidth: compacto ? 264 : 300, minHeight: 240)
            .background(Color.white)

            if pase.usado {
                Label("Este acceso ya entró.", systemImage: "xmark.circle")
                    .font(Tipo.fila()).foregroundStyle(tinta2)
            } else {
                HStack(spacing: Medida.s) {
                    Circle().fill(verde).frame(width: 8, height: 8)
                        .opacity(quieto || faltan % 2 == 0 ? 1 : 0.45)
                        .accessibilityHidden(true)
                    Text(Formato.hora(datos.horaServidor(ahora))).font(Tipo.dato(17, relativeTo: .headline)).foregroundStyle(tinta)
                        .monospacedDigit()
                    Spacer(minLength: Medida.s)
                    Text("Cambia en \(faltan) s").font(Tipo.dato(13, relativeTo: .caption)).foregroundStyle(tinta2)
                        .monospacedDigit()
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Código vivo. Cambia cada \(datos.rotationSeconds) segundos.")

                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(tinta.opacity(0.08))
                        Capsule().fill(tinta).frame(width: g.size.width * CGFloat(min(1, max(0, dentro / periodoMs))))
                    }
                }
                .frame(height: 4)
                .accessibilityHidden(true)
            }
        }
    }

    private func dato(_ etiqueta: String, _ valor: String, alineacion: HorizontalAlignment = .leading) -> some View {
        VStack(alignment: alineacion, spacing: 2) {
            Text(etiqueta.uppercased()).font(Tipo.etiqueta()).tracking(0.78).foregroundStyle(tinta2)
            Text(valor).font(Tipo.dato(15)).foregroundStyle(tinta).lineLimit(1).minimumScaleFactor(0.7)
        }
        .accessibilityElement(children: .combine)
    }
}
