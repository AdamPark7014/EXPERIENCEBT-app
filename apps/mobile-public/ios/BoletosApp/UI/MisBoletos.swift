import SwiftUI

/// Mis boletos: título grande con «Agregar» → un pase tipo Wallet por orden, agrupados por evento (próximos primero,
/// los pasados plegados al final) → «Para el día de…». Con un solo evento no hay encabezados: la Feria se ve igual.
struct MisBoletos: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    var body: some View {
        @Bindable var m = modelo
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                TituloPantalla("Mis boletos") {
                    if !modelo.ordenes.isEmpty {
                        BotonTexto(texto: "Agregar", icono: "plus") { modelo.recuperarAbierto = true }
                            .accessibilityHint("Pega el enlace de tu correo o recupera tus boletos")
                    }
                }
                if modelo.ordenes.isEmpty {
                    Vacio()
                } else {
                    ListaOrdenes()
                    DiaDeLaFeria().padding(.top, Medida.s)
                }
            }
            .padding(.horizontal, Medida.margen).padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
        .refreshable { await modelo.sincronizarTodo() }
        .onAppear { modelo.marcarVistas() }
        // Un boleto que se paga con la pestaña ya abierta: el punto rosa se apaga sin tener que salir y volver.
        .onChange(of: modelo.hayNuevo) { _, n in if n { modelo.marcarVistas() } }
        .sheet(isPresented: $m.recuperarAbierto) {
            HojaRecuperar()
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
        .sheet(item: Binding(get: { modelo.detalleAbierto.map(IdOrden.init) }, set: { modelo.detalleAbierto = $0?.id })) { o in
            DetalleCompra(publicId: o.id)
                .presentationDetents([.large])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
    }
}

/// Envoltura identificable de un `publicId` para presentar hojas.
struct IdOrden: Identifiable { let id: String }

/// Órdenes de todos los eventos y hosts, agrupadas por evento.
private struct ListaOrdenes: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @State private var verPasados = false

    private struct GrupoOrdenes: Identifiable {
        let id: String
        let titulo: String
        let fechas: String?
        let inicio: Date?
        var ordenes: [OrdenGuardada]
    }

    /// Un grupo por evento, del más próximo al más lejano (sin fecha al final), conservando el orden de la cartera.
    private func agrupar(_ ordenes: [OrdenGuardada]) -> [GrupoOrdenes] {
        var grupos: [GrupoOrdenes] = []
        for o in ordenes {
            let k = clave(o)
            if let i = grupos.firstIndex(where: { $0.id == k }) {
                grupos[i].ordenes.append(o)
            } else {
                grupos.append(GrupoOrdenes(id: k, titulo: o.titulo, fechas: modelo.fechas(de: o),
                                    inicio: o.iniciaEvento, ordenes: [o]))
            }
        }
        return grupos.enumerated().sorted { a, b in
            switch (a.element.inicio, b.element.inicio) {
            case let (x?, y?) where x != y: return x < y
            case (.some, nil): return true
            case (nil, .some): return false
            default: return a.offset < b.offset
            }
        }.map { $0.element }
    }

    /// Mismo host y mismo evento. Las órdenes de antes de la ronda 9 (sin slug) del host de la app son de su evento
    /// principal (la Feria), así no se parten en dos grupos.
    private func clave(_ o: OrdenGuardada) -> String {
        guard o.eventoSlug == nil, o.host.caseInsensitiveCompare(modelo.cliente.host) == .orderedSame,
              let principal = modelo.cliente.slugPrincipal else { return o.claveEvento }
        return "\(o.host.lowercased())|\(principal)"
    }

    var body: some View {
        let ahora = Date.now
        let proximos = agrupar(modelo.ordenes.filter { !$0.pasada(ahora) })
        let pasados = modelo.ordenes.filter { $0.pasada(ahora) }
        let encabezados = proximos.count > 1 || !pasados.isEmpty
        ForEach(proximos) { g in
            VStack(alignment: .leading, spacing: Medida.l) {
                if encabezados { encabezado(g.titulo, g.fechas) }
                ForEach(g.ordenes) { o in TarjetaOrden(orden: o) }
            }
        }
        if !pasados.isEmpty {
            VStack(alignment: .leading, spacing: Medida.m) {
                Button {
                    withAnimation(.snappy) { verPasados.toggle() }
                } label: {
                    HStack {
                        Text("Pasados (\(pasados.count))").font(Tipo.renglon()).foregroundStyle(p.texto)
                        Spacer(minLength: Medida.s)
                        Image(systemName: "chevron.down").font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(p.apagado)
                            .rotationEffect(.degrees(verPasados ? 180 : 0))
                    }
                    .frame(minHeight: Medida.toque)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityValue(verPasados ? "Abierto" : "Cerrado")
                .accessibilityHint("Boletos de eventos que ya terminaron")
                if verPasados {
                    ForEach(pasados) { o in TarjetaOrden(orden: o).opacity(0.85) }
                }
            }
            .padding(.top, Medida.s)
        }
    }

    private func encabezado(_ titulo: String, _ fechas: String?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(titulo).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(2)
            if let fechas { Text(fechas).font(Tipo.nota()).foregroundStyle(p.apagado) }
        }
        .padding(.top, Medida.s)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

/// Un pase de la cartera con su menú «…».
private struct TarjetaOrden: View {
    @Environment(Modelo.self) private var modelo
    let orden: OrdenGuardada

    var body: some View {
        Button { modelo.boletoAbierto = orden.publicId } label: { PaseOrden(orden: orden) }
            .buttonStyle(Presionable())
            // «…» fuera del botón del pase: detalle, copiar folio y quitar.
            .overlay(alignment: .bottomTrailing) {
                MenuOrden(orden: orden).padding(.trailing, Medida.xs).padding(.bottom, Medida.s)
            }
            .accessibilityAction(named: "Detalle de la compra") { modelo.detalleAbierto = orden.publicId }
    }
}

/// Menú «…» de la tarjeta de una orden.
private struct MenuOrden: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let orden: OrdenGuardada
    @State private var confirmarQuitar = false

    var body: some View {
        Menu {
            Button("Detalle de la compra", systemImage: "doc.text.magnifyingglass") { modelo.detalleAbierto = orden.publicId }
            Button("Copiar folio", systemImage: "doc.on.doc") {
                UIPasteboard.general.string = orden.publicId
                modelo.aviso = "Folio copiado"
            }
            Divider()
            Button("Quitar de este teléfono", systemImage: "trash", role: .destructive) { confirmarQuitar = true }
        } label: {
            Image(systemName: "ellipsis").font(.system(size: 16, weight: .semibold)).foregroundStyle(p.apagado)
                .frame(width: Medida.toque, height: Medida.toque)
                .contentShape(Rectangle())
        }
        .accessibilityLabel("Más opciones de la compra \(orden.publicId)")
        .confirmationDialog("¿Quitar de este teléfono?", isPresented: $confirmarQuitar, titleVisibility: .visible) {
            Button("Quitar", role: .destructive) { modelo.quitar(orden.publicId) }
        } message: {
            Text("La compra sigue siendo tuya: puedes volver a agregarla con el enlace del correo.")
        }
    }
}

/// Lo que sirve tener a la mano el día del evento: llegar, agregar otro boleto y cómo entrar.
private struct DiaDeLaFeria: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.openURL) private var abrir

    var body: some View {
        let pr = modelo.presentacion
        // En modo cartelera, «Cómo llegar» abre el mapa de la sede del próximo evento con boletos.
        let proxima = modelo.ordenes.filter { !$0.pasada() }.compactMap { o -> (Date, String)? in
            guard let d = o.iniciaEvento, let s = o.sede, !s.isEmpty else { return nil }
            return (d, s)
        }.min { $0.0 < $1.0 }
        let titulo = modelo.modoInicio == .evento ? pr.diaTitulo : "Para el día del evento"
        Grupo(titulo: titulo) {
            if modelo.modoInicio == .evento {
                Button { modelo.pestana = .info } label: {
                    FilaGrupo(icono: "mappin.and.ellipse", titulo: "Cómo llegar", detalle: pr.sede ?? pr.lugarCorto, accesorio: .flecha)
                }
                .buttonStyle(PresionFila())
                DivisorFila()
            } else if let proxima, let destino = mapa(proxima.1) {
                Button { abrir(destino) } label: {
                    FilaGrupo(icono: "mappin.and.ellipse", titulo: "Cómo llegar", detalle: proxima.1, accesorio: .flecha)
                }
                .buttonStyle(PresionFila())
                DivisorFila()
            }
            Button { modelo.recuperarAbierto = true } label: {
                FilaGrupo(icono: "doc.on.clipboard", titulo: "Agregar otro boleto", detalle: "Pega el enlace o recupéralo con tu correo", accesorio: .flecha)
            }
            .buttonStyle(PresionFila())
            DivisorFila()
            Button { modelo.cuentaAbierta = true } label: {
                FilaGrupo(icono: "iphone.radiowaves.left.and.right",
                          titulo: modelo.cuenta == nil ? "Tus boletos en cualquier teléfono" : "Tu cuenta",
                          detalle: modelo.cuenta?.correo ?? "Entra o crea tu cuenta", accesorio: .flecha)
            }
            .buttonStyle(PresionFila())
            DivisorFila()
            FilaGrupo(icono: "sun.max", titulo: "En la puerta", detalle: "Abre tu boleto: el brillo sube solo para el lector")
            DivisorFila()
            FilaGrupo(icono: "wifi.slash", titulo: "Sin señal también entra", detalle: "El QR se firma en este teléfono cada pocos segundos")
        }
    }

    private func mapa(_ sede: String) -> URL? {
        sede.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed).flatMap { URL(string: "maps://?q=\($0)") }
    }
}

private struct Vacio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    var body: some View {
        VStack(spacing: 0) {
            Image("arte_boletos").resizable().aspectRatio(16 / 10, contentMode: .fill)
                .clipShape(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous))
                .accessibilityHidden(true)
            Text("Aquí vivirán tus boletos").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .multilineTextAlignment(.center).padding(.top, Medida.xl)
            Text("Al comprar, tu QR queda guardado en este teléfono y entra sin señal en la puerta.")
                .font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.center).padding(.top, Medida.s)
            BotonPrimario(texto: modelo.modoInicio == .cartelera ? "Ver eventos" : "Comprar boletos", icono: "ticket") {
                modelo.pestana = modelo.modoInicio == .cartelera ? .inicio : .comprar
            }.padding(.top, Medida.xl)
            BotonTonal(texto: "Ya compré: recuperar mis boletos", icono: "arrow.down.doc") { modelo.recuperarAbierto = true }
                .padding(.top, Medida.m)
            // Teléfono nuevo: con la cuenta, las compras de antes llegan solas.
            if modelo.cuenta == nil {
                BotonTexto(texto: "Entrar a mi cuenta", icono: "person.crop.circle") { modelo.cuentaAbierta = true }
                    .padding(.top, Medida.s)
            }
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
                CabeceraPase(orden: orden, alto: 156)
                HStack(alignment: .bottom, spacing: Medida.m) {
                    VStack(alignment: .leading, spacing: Medida.xs) {
                        Text((modelo.fechas(de: orden) ?? "Boleto").uppercased())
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
                ChipEstado(orden: orden, enCurso: modelo.pasesEnCurso.contains(orden.publicId))
                // Lugar del menú «…» (va encima, fuera del botón del pase).
                Color.clear.frame(width: Medida.toque - Medida.s, height: 1).accessibilityHidden(true)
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
        .accessibilityHint(orden.pagada ? "Abre el código QR" : "Abre el estado de la compra")
    }
}

/// Cabecera de un pase: el cartel del evento con velo; sin cartel, el `deep` de la marca de la orden (o del cliente).
private struct CabeceraPase: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let orden: OrdenGuardada
    let alto: CGFloat

    var body: some View {
        if let ref = modelo.imagenPase(orden) {
            PortadaCliente(ref: ref, alto: alto)
        } else {
            (orden.marca.map { Color(hexTexto: $0.profundo) } ?? modelo.profundo)
                .frame(maxWidth: .infinity).frame(height: alto)
                .overlay {
                    LinearGradient(colors: [.clear, .black.opacity(0.35)], startPoint: .top, endPoint: .bottom)
                }
                .accessibilityHidden(true)
        }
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
    @State private var verDetalle = false
    @State private var pago: URL?
    @State private var mensaje: String?

    private let gris = Color(hex: 0xA3AAB4)

    var body: some View {
        let orden = modelo.ordenes.first { $0.publicId == publicId }
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                barraSuperior

                if let orden {
                    contenido(orden)
                }
            }
            .padding(.bottom, Medida.xl)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background {
            ZStack {
                Color(hex: 0x050506)
                if let ref = orden.flatMap({ modelo.imagenPase($0) }) {
                    ImagenCliente(ref: ref).blur(radius: 40).opacity(0.4)
                }
                LinearGradient(colors: [.black.opacity(0.2), .black.opacity(0.9)], startPoint: .top, endPoint: .bottom)
            }
            .ignoresSafeArea()
            .accessibilityHidden(true)
        }
        // Solo este boleto va en oscuro: `.preferredColorScheme` aquí volteaba toda la ventana (la app de abajo
        // incluida). La paleta se fija en oscura aquí mismo: la que llega de `Raiz` depende del esquema de la app.
        .environment(\.colorScheme, .dark)
        .environment(\.paleta, modelo.paletaOscura)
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
        .sheet(isPresented: $verDetalle) {
            DetalleCompra(publicId: publicId)
                .environment(\.paleta, modelo.paletaOscura)
                .environment(\.colorScheme, .dark)
                .presentationDragIndicator(.visible)
        }
        // «Continuar pago»: la misma página de cobro, mientras el apartado siga vivo.
        .sheet(item: Binding(get: { pago.map { IdOrden(id: $0.absoluteString) } }, set: { pago = $0.flatMap { URL(string: $0.id) } }), onDismiss: {
            Task { await modelo.sincronizar(publicId, forzar: true) }
        }) { item in
            if let url = URL(string: item.id) { SafariVista(url: url).ignoresSafeArea() }
        }
        .mensajeFlotante($mensaje)
    }

    /// Lo que va bajo la barra según el estado de la orden (`OrderStatus`). Nunca un QR que no entraría.
    @ViewBuilder
    private func contenido(_ orden: OrdenGuardada) -> some View {
        let actualizando = modelo.pasesEnCurso.contains(publicId)
        switch orden.situacion() {
        case .pagada, .reembolsoParcial:
            if orden.vencida {
                BandaVencida { recuperar() }
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.m)
            }
            if orden.situacion() == .reembolsoParcial {
                Label("Parte de esta compra se reembolsó: aquí solo salen los accesos que siguen vigentes.",
                      systemImage: "arrow.uturn.backward.circle")
                    .font(Tipo.secundario()).foregroundStyle(gris)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.m)
            }
            if let datos = orden.pases, !datos.pases.isEmpty {
                pases(orden: orden, datos: datos)
            } else if orden.vencida {
                EmptyView()
            } else {
                Aviso(icono: "antenna.radiowaves.left.and.right", titulo: "Conéctate una vez para activar tu QR", texto: textoSinPases) {
                    BotonPrimario(texto: "Reintentar", icono: "arrow.clockwise", cargando: actualizando) { actualizar() }
                }
                .padding(Medida.margen)
            }
        case .confirmando:
            Aviso(icono: "hourglass", titulo: "Confirmando tu pago",
                  texto: orden.pagoVigente() != nil
                    ? "Tu QR aparece aquí en cuanto se acredite el pago. Si cerraste la página de cobro, puedes continuar mientras tus accesos sigan apartados."
                    : "Tu QR aparece aquí en cuanto se acredite el pago. Abre la app con señal para actualizar.") {
                if let url = orden.pagoVigente() {
                    BotonPrimario(texto: "Continuar pago", icono: "creditcard") { pago = url }
                    BotonTonal(texto: "Actualizar", icono: "arrow.clockwise") { actualizar() }
                } else {
                    BotonPrimario(texto: "Actualizar", icono: "arrow.clockwise", cargando: actualizando) { actualizar() }
                }
            }
            .padding(Medida.margen)
        case .pendiente:
            Aviso(icono: "clock", titulo: "Pago pendiente",
                  texto: "Tu pago no se confirmó. Si se hizo un cargo, se refleja en minutos.") {
                BotonPrimario(texto: "Actualizar", icono: "arrow.clockwise", cargando: actualizando) { actualizar() }
                BotonTonal(texto: "Quitar de este teléfono", icono: "trash") { confirmarQuitar = true }
            }
            .padding(Medida.margen)
        case .noCompletada:
            Aviso(icono: "xmark.circle", titulo: "Pago no completado", texto: "No se completó el pago. No se hizo ningún cargo.") {
                BotonPrimario(texto: "Comprar de nuevo", icono: "ticket") {
                    modelo.pestana = .comprar
                    cerrar()
                }
                BotonTonal(texto: "Quitar de este teléfono", icono: "trash") { confirmarQuitar = true }
            }
            .padding(Medida.margen)
        case .atencion:
            Aviso(icono: "exclamationmark.triangle", titulo: "Requiere atención",
                  texto: "Tu pago llegó cuando ya no había lugar. Te contactaremos para devolverlo.") {
                BotonTonal(texto: "Ver detalle de la compra", icono: "doc.text") { verDetalle = true }
            }
            .padding(Medida.margen)
            GrupoAyudaCompra(folio: orden.publicId) { mensaje = "Folio copiado" }
                .padding(.horizontal, Medida.margen)
        case .reembolsada:
            Aviso(icono: "arrow.uturn.backward.circle", titulo: "Compra reembolsada",
                  texto: "Esta compra fue reembolsada; sus accesos ya no entran.") {
                BotonTonal(texto: "Quitar de este teléfono", icono: "trash") { confirmarQuitar = true }
            }
            .padding(Medida.margen)
        }
    }

    private func actualizar() {
        Task { await modelo.sincronizar(publicId, forzar: true) }
    }

    /// Llave vencida: cierra el boleto y abre «Recuperar mis boletos» en la cartera.
    private func recuperar() {
        cerrar()
        Task {
            try? await Task.sleep(for: .milliseconds(450))
            modelo.pestana = .cartera
            modelo.recuperarAbierto = true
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
            Button { verDetalle = true } label: {
                Label("Detalles", systemImage: "doc.text").font(Tipo.nota()).foregroundStyle(.white)
                    .padding(.horizontal, Medida.l)
                    .frame(minHeight: 44)
                    .background(.ultraThinMaterial, in: Capsule())
            }
            .buttonStyle(Presionable())
            .accessibilityLabel("Detalle de la compra")
            Menu {
                Button("Detalle de la compra", systemImage: "doc.text.magnifyingglass") { verDetalle = true }
                Button("Copiar folio", systemImage: "doc.on.doc") {
                    UIPasteboard.general.string = publicId
                    mensaje = "Folio copiado"
                }
                Divider()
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

/// Aviso a pantalla del boleto (sin QR todavía o una orden sin pagar): nunca se muestra un código que no entraría.
private struct Aviso<Acciones: View>: View {
    let icono: String
    let titulo: String
    let texto: String
    @ViewBuilder let acciones: Acciones

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Image(systemName: icono).font(.system(size: 26, weight: .semibold)).foregroundStyle(.white)
                .frame(width: 56, height: 56).background(Circle().fill(.white.opacity(0.1)))
                .accessibilityHidden(true)
            Text(titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(.white).padding(.top, Medida.l)
                .accessibilityAddTraits(.isHeader)
            Text(texto).font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xA3AAB4)).padding(.top, Medida.s)
                .fixedSize(horizontal: false, vertical: true)
            VStack(spacing: Medida.m) { acciones }
                .padding(.top, Medida.xl)
        }
        .padding(Medida.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).fill(Color(hex: 0x15181D)))
        .overlay(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).strokeBorder(.white.opacity(0.08)))
    }
}

/// Llave de la orden vencida: el QR guardado sigue, pero pide abrir el enlace del correo para reactivarlo.
private struct BandaVencida: View {
    let recuperar: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.s) {
            Label("Enlace vencido", systemImage: "link").font(Tipo.renglon()).foregroundStyle(.white)
            Text(TextoOrden.vencido).font(Tipo.secundario()).foregroundStyle(Color(hex: 0xA3AAB4))
                .fixedSize(horizontal: false, vertical: true)
            BotonTonal(texto: "Recuperar mis boletos", icono: "arrow.down.doc", accion: recuperar)
                .padding(.top, Medida.xs)
        }
        .padding(Medida.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous).fill(Color(hex: 0x15181D)))
        .overlay(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous).strokeBorder(.white.opacity(0.08)))
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

/// Un acceso: cabecera con foto y nombre en cromo, QR dinámico sobre blanco (zona de silencio siempre blanca),
/// reloj en vivo con segundos, «Cambia en N s» con su barra, folio y orden en mono. «Usado» si la API lo dice.
private struct PaseQr: View {
    @Environment(Modelo.self) private var modelo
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
                CabeceraPase(orden: orden, alto: altoCabecera)
                HStack(alignment: .bottom, spacing: Medida.m) {
                    VStack(alignment: .leading, spacing: Medida.xs) {
                        Text((modelo.fechas(de: orden) ?? "").uppercased())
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
