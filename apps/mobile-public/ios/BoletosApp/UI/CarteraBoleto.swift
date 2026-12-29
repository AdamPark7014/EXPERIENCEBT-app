import SwiftUI
import UIKit

// MARK: - Boleto abierto (QR dinámico)

/// El boleto a pantalla completa: fondo con la foto del evento oscurecida, boleto con muescas, QR dinámico grande
/// (siempre negro sobre blanco), brillo al máximo para el lector y, debajo, Enviar / Llegar / Compra.
struct BoletoPantalla: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.dismiss) private var cerrar
    @Environment(\.scenePhase) private var fase
    let publicId: String
    @State private var brilloPrevio: CGFloat = 0.5
    @State private var brilloAlto = true
    @State private var confirmarQuitar = false
    @State private var pagina: Int? = 0
    @State private var cache = CacheQr()
    @State private var verDetalle = false
    @State private var transferir = ProcessInfo.processInfo.arguments.contains("-transferir")
    @State private var pago: URL?
    @State private var mensaje: String?

    private let gris = Color(hex: 0xA3AAB4)

    var body: some View {
        let orden = modelo.ordenes.first { $0.publicId == publicId }
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                barraSuperior(orden)

                if let orden {
                    contenido(orden)
                }
            }
            .padding(.bottom, Medida.xl)
            .columna(560)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background { fondo(orden) }
        // Solo este boleto va en oscuro: `.preferredColorScheme` aquí volteaba toda la ventana (la app de abajo
        // incluida). La paleta se fija en oscura aquí mismo: la que llega de `Raiz` depende del esquema de la app.
        .environment(\.colorScheme, .dark)
        .environment(\.paleta, modelo.paletaBoleto(orden))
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
            if nueva == .active, brilloAlto { UIScreen.main.brightness = 1 }
        }
        .onChange(of: brilloAlto) { _, alto in
            UIScreen.main.brightness = alto ? 1 : brilloPrevio
        }
        .onChange(of: orden == nil) { _, sinOrden in
            if sinOrden { cerrar() }
        }
        .confirmationDialog("¿Quitar de este equipo?", isPresented: $confirmarQuitar, titleVisibility: .visible) {
            Button("Quitar", role: .destructive) {
                modelo.quitar(publicId)
                cerrar()
            }
        } message: {
            Text(orden?.recibida == true
                 ? "El boleto sigue siendo tuyo: vuelve a aparecer al actualizar tu cuenta."
                 : "El boleto sigue siendo tuyo: puedes volver a agregarlo con el enlace del correo.")
        }
        .sheet(isPresented: $transferir) {
            HojaTransferir(publicId: publicId)
                .environment(\.paleta, modelo.paletaBoleto(orden))
                .environment(\.colorScheme, .dark)
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $verDetalle) {
            DetalleCompra(publicId: publicId)
                .environment(\.paleta, modelo.paletaBoleto(orden))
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

    /// La foto del evento muy oscurecida y borrosa; sin foto, la superficie fuerte de la marca.
    @ViewBuilder
    private func fondo(_ orden: OrdenGuardada?) -> some View {
        ZStack {
            Color(hex: 0x050506)
            if let orden {
                if let ref = modelo.imagenPase(orden) {
                    Color.clear.overlay { ImagenCliente(ref: ref, ambiente: true) }
                        .clipped()
                        .blur(radius: 18)
                        .scaleEffect(1.15)
                } else {
                    (orden.marca.map { Color(hexTexto: $0.profundo) } ?? modelo.profundo(de: modelo.clienteDe(orden.host))).opacity(0.5)
                }
            }
            LinearGradient(colors: [.black.opacity(0.4), .black.opacity(0.8)], startPoint: .top, endPoint: .bottom)
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }

    /// Lo que va bajo la barra según el estado de la orden (`OrderStatus`). Nunca un QR que no entraría.
    @ViewBuilder
    private func contenido(_ orden: OrdenGuardada) -> some View {
        let actualizando = modelo.pasesEnCurso.contains(publicId)
        switch orden.situacion() {
        case .pagada, .reembolsoParcial:
            if orden.vencida {
                CarteraBandaVencida { recuperar() }
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.m)
            }
            if orden.cambioDeFecha, let inicia = orden.iniciaEvento {
                Label {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Cambió la fecha: \(Formato.rangoFechas(inicia, orden.terminaEvento, en: orden.zonaEvento))").font(Tipo.renglon()).foregroundStyle(.white)
                        Text("Tu boleto sigue sirviendo.").font(Tipo.secundario()).foregroundStyle(gris)
                    }
                } icon: {
                    Image(systemName: "calendar.badge.clock").foregroundStyle(.white)
                }
                .padding(Medida.m)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous))
                .accessibilityElement(children: .combine)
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
                CarteraAvisoBoleto(orden: orden, icono: "antenna.radiowaves.left.and.right", titulo: "Conéctate una vez para activar tu QR", texto: textoSinPases) {
                    BotonPrimario(texto: "Reintentar", icono: "arrow.clockwise", cargando: actualizando) { actualizar() }
                }
                .padding(Medida.margen)
            }
        case .confirmando:
            CarteraAvisoBoleto(orden: orden, icono: "hourglass", titulo: "Confirmando tu pago",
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
            CarteraAvisoBoleto(orden: orden, icono: "clock", titulo: "Pago pendiente",
                  texto: "Tu pago no se confirmó. Si se hizo un cargo, se refleja en minutos.") {
                BotonPrimario(texto: "Actualizar", icono: "arrow.clockwise", cargando: actualizando) { actualizar() }
                BotonTonal(texto: "Quitar de este equipo", icono: "trash") { confirmarQuitar = true }
            }
            .padding(Medida.margen)
        case .noCompletada:
            CarteraAvisoBoleto(orden: orden, icono: "xmark.circle", titulo: "No se completó el pago",
                  texto: "No se hizo ningún cargo. Puedes intentarlo de nuevo.") {
                BotonPrimario(texto: "Comprar de nuevo", icono: "ticket") {
                    cerrar()
                    modelo.comprarDeNuevo(orden)
                }
                BotonTonal(texto: "Quitar de este equipo", icono: "trash") { confirmarQuitar = true }
            }
            .padding(Medida.margen)
        case .atencion:
            CarteraAvisoBoleto(orden: orden, icono: "exclamationmark.triangle", titulo: "Requiere atención",
                  texto: "Tu pago llegó cuando ya no había lugar. Te contactaremos para devolverlo.") {
                BotonTonal(texto: "Ver detalle de la compra", icono: "doc.text") { verDetalle = true }
            }
            .padding(Medida.margen)
            GrupoAyudaCompra(folio: orden.publicId) { mensaje = "Folio copiado" }
                .padding(.horizontal, Medida.margen)
        case .eventoCancelado:
            CarteraAvisoBoleto(orden: orden, icono: "calendar.badge.exclamationmark", titulo: "Tu evento se canceló", texto: orden.textoCancelado) {
                if !orden.recibida { BotonTonal(texto: "Ver detalle", icono: "doc.text") { verDetalle = true } }
                BotonTonal(texto: "Quitar de este equipo", icono: "trash") { confirmarQuitar = true }
            }
            .padding(Medida.margen)
        case .reembolsada:
            CarteraAvisoBoleto(orden: orden, icono: "arrow.uturn.backward.circle", titulo: "Esta compra fue reembolsada",
                  texto: "Sus accesos ya no entran. Si tienes dudas, revisa el detalle de la compra.") {
                if !orden.recibida { BotonTonal(texto: "Ver detalle", icono: "doc.text") { verDetalle = true } }
                BotonTonal(texto: "Quitar de este equipo", icono: "trash") { confirmarQuitar = true }
            }
            .padding(Medida.margen)
        }
    }

    private func actualizar() {
        Task { await modelo.sincronizar(publicId, forzar: true) }
    }

    /// Llave vencida: cierra el boleto y abre «Recuperar mis boletos» en la cartera.
    private func recuperar() {
        modelo.alCerrar = { [modelo] in
            modelo.pestana = .cartera
            modelo.recuperarAbierto = true
        }
        cerrar()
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

    // MARK: Barra superior

    private func titulo(_ orden: OrdenGuardada?) -> String {
        guard let orden, orden.pagada, let total = orden.pases?.pases.count, total > 0 else { return "Boleto" }
        return total == 1 ? "Tu boleto" : "Boleto \((pagina ?? 0) + 1) de \(total)"
    }

    private func barraSuperior(_ orden: OrdenGuardada?) -> some View {
        HStack(spacing: Medida.xs) {
            CarteraCirculoBoton(icono: "xmark", etiqueta: "Cerrar boleto", vidrio: true) { cerrar() }
            Spacer(minLength: Medida.xs)
            Text(titulo(orden)).font(Tipo.renglon()).foregroundStyle(Color.white)
                .lineLimit(1).minimumScaleFactor(0.8)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: Medida.xs)
            if orden?.pagada == true, orden?.qrListo == true {
                Button { brilloAlto.toggle() } label: {
                    CarteraCirculoIcono(icono: brilloAlto ? "sun.max.fill" : "sun.max", vidrio: true)
                }
                .buttonStyle(Presionable())
                .accessibilityLabel("Brillo al máximo")
                .accessibilityValue(brilloAlto ? "Activado" : "Desactivado")
                .accessibilityHint("Sube el brillo para que el lector vea el código")
            }
            Menu {
                if orden?.recibida == false {
                    Button("Detalle de la compra", systemImage: "doc.text.magnifyingglass") { verDetalle = true }
                    Button("Copiar folio", systemImage: "doc.on.doc") {
                        UIPasteboard.general.string = publicId
                        mensaje = "Folio copiado"
                    }
                    Divider()
                }
                Button("Quitar de este equipo", systemImage: "trash", role: .destructive) { confirmarQuitar = true }
            } label: {
                CarteraCirculoIcono(icono: "ellipsis", vidrio: true)
            }
            .accessibilityLabel("Más opciones")
        }
        .padding(.horizontal, Medida.m).padding(.top, Medida.s)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    // MARK: Pases

    @ViewBuilder
    private func pases(orden: OrdenGuardada, datos: PasesGuardados) -> some View {
        let total = datos.pases.count
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 0) {
                ForEach(datos.pases.indices, id: \.self) { i in
                    CarteraPaseBoleto(orden: orden, pase: datos.pases[i], n: i + 1, total: total, datos: datos, cache: cache)
                        .padding(.horizontal, Medida.margen)
                        .padding(.vertical, Medida.m)
                        .containerRelativeFrame(.horizontal)
                }
            }
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.paging)
        .scrollPosition(id: $pagina)

        if total > 1 { PuntosPagina(total: total, activa: pagina ?? 0).padding(.top, Medida.s) }

        AccionesBoleto(orden: orden, enviar: { transferir = true }, compra: { verDetalle = true }, alSalir: { cerrar() })
            .padding(.horizontal, Medida.margen).padding(.top, Medida.l)

        VStack(alignment: .leading, spacing: Medida.s) {
            if let sinRed = modelo.pasesFallaron[publicId] {
                if sinRed {
                    Label("Sin conexión: usando tu copia guardada.", systemImage: "wifi.slash")
                } else {
                    Label("No pudimos actualizar tus pases. Usando tu copia guardada.", systemImage: "exclamationmark.triangle")
                }
            }
            Label("No sirven capturas: el código cambia cada \(datos.rotationSeconds) s.", systemImage: "checkmark.shield")
        }
        .font(Tipo.secundario())
        .foregroundStyle(gris)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Medida.margen).padding(.top, Medida.xl)
        // Ayuda, no el boleto: con letra 2.0 ocupaba media pantalla bajo el pase.
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

// MARK: - Acciones

/// Enviar, Llegar y Compra: solo las que tienen algo real que hacer con esta orden.
struct AccionesBoleto: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.openURL) private var abrirURL
    let orden: OrdenGuardada
    let enviar: () -> Void
    let compra: () -> Void
    /// Cierra el boleto abierto antes de cambiar de pestaña.
    var alSalir: () -> Void = {}

    var body: some View {
        HStack(alignment: .top, spacing: Medida.s) {
            if orden.pagada, orden.qrListo {
                AccionBoleto(icono: "paperplane", titulo: "Enviar", pista: "Pasa un boleto a otra persona", accion: enviar)
            }
            if let llegar {
                AccionBoleto(icono: "mappin.circle", titulo: "Llegar", pista: "Cómo llegar al evento", accion: llegar)
            }
            if !orden.recibida {
                AccionBoleto(icono: "doc.text", titulo: "Compra", pista: "Detalle de la compra", accion: compra)
            }
        }
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    /// Cómo llegar: la pestaña Info del evento de la app, o el mapa de la sede de la orden (modo cartelera).
    private var llegar: (() -> Void)? {
        if modelo.modoInicio == .evento, orden.host.caseInsensitiveCompare(modelo.cliente.host) == .orderedSame {
            return {
                modelo.pestana = .info
                alSalir()
            }
        }
        if let sede = orden.sede, !sede.isEmpty,
           let url = sede.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed).flatMap({ URL(string: "maps://?q=\($0)") }) {
            return { abrirURL(url) }
        }
        return nil
    }
}

private struct AccionBoleto: View {
    @Environment(\.paleta) private var p
    let icono: String
    let titulo: String
    let pista: String
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            VStack(spacing: 6) {
                Image(systemName: icono).font(.system(size: 21, weight: .medium)).frame(height: 26)
                Text(titulo).font(Tipo.nota()).lineLimit(1).minimumScaleFactor(0.8)
            }
            .foregroundStyle(p.texto)
            .frame(maxWidth: .infinity, minHeight: 60)
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(titulo)
        .accessibilityHint(pista)
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: - Avisos del boleto

/// Aviso a pantalla del boleto (sin QR todavía o una orden sin pagar): nunca se muestra un código que no entraría.
private struct CarteraAvisoBoleto<Acciones: View>: View {
    @Environment(Modelo.self) private var modelo
    let orden: OrdenGuardada
    let icono: String
    let titulo: String
    let texto: String
    @ViewBuilder let acciones: Acciones

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            queCompra
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: Medida.m) {
                    Image(systemName: icono).font(.system(size: 19, weight: .semibold)).foregroundStyle(Color.white)
                        .frame(width: 40, height: 40).background(Circle().fill(Color.white.opacity(0.1)))
                        .accessibilityHidden(true)
                    Text(titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(Color.white)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                }
                Text(texto).font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xA3AAB4)).padding(.top, Medida.m)
                    .fixedSize(horizontal: false, vertical: true)
                VStack(spacing: Medida.m) { acciones }
                    .padding(.top, Medida.xl)
            }
            .padding(Medida.xl)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).fill(Color(hex: 0x15181D)))
        .clipShape(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).strokeBorder(Color.white.opacity(0.08)))
    }

    /// De qué era la compra: la foto del evento con su nombre y fecha y, si se sabe, qué boletos y cuánto.
    @ViewBuilder private var queCompra: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(orden.detalle?.event?.title ?? orden.titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).lineLimit(3)
            if let fechas = modelo.fechas(de: orden) { Text(fechas).font(Tipo.secundario()) }
        }
        .foregroundStyle(Color.white)
        .padding(.horizontal, Medida.xl).padding(.vertical, Medida.l)
        .frame(maxWidth: .infinity, minHeight: 148, alignment: .bottomLeading)
        .background {
            GeometryReader { g in CarteraFoto(orden: orden, alto: g.size.height) }
                .overlay(LinearGradient(colors: [.black.opacity(0.1), .black.opacity(0.8)], startPoint: .top, endPoint: .bottom))
        }
        .accessibilityElement(children: .combine)
        if let boletos {
            HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                Text(boletos).font(Tipo.fila()).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                if let total = orden.detalle?.totalAmount?.valor { Text(Formato.pesos(total)).font(Tipo.dato()) }
            }
            .foregroundStyle(Color.white)
            .padding(.horizontal, Medida.xl).padding(.vertical, Medida.l)
            .accessibilityElement(children: .combine)
            Rectangle().fill(Color.white.opacity(0.08)).frame(height: 1)
        }
    }

    /// «2 × VIP, 1 × General».
    private var boletos: String? {
        let lineas = (orden.detalle?.items ?? []).map { "\($0.quantity ?? 1) × \($0.offer?.name ?? "Acceso")" }
        return lineas.isEmpty ? nil : lineas.joined(separator: ", ")
    }
}

/// Llave de la orden vencida: el QR guardado sigue, pero pide abrir el enlace del correo para reactivarlo.
private struct CarteraBandaVencida: View {
    let recuperar: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.s) {
            Label("Enlace vencido", systemImage: "link").font(Tipo.renglon()).foregroundStyle(Color.white)
            Text(TextoOrden.vencido).font(Tipo.secundario()).foregroundStyle(Color(hex: 0xA3AAB4))
                .fixedSize(horizontal: false, vertical: true)
            BotonTonal(texto: "Recuperar mis boletos", icono: "arrow.down.doc", accion: recuperar)
                .padding(.top, Medida.xs)
        }
        .padding(Medida.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous).fill(Color(hex: 0x15181D)))
        .overlay(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous).strokeBorder(Color.white.opacity(0.08)))
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

// MARK: - El boleto con muescas

/// Mitad del boleto: esquinas redondas por fuera y, en el corte, dos muescas semicirculares.
struct CarteraMitadBoleto: Shape {
    /// `true`: mitad de arriba (muescas en su borde inferior); `false`: la de abajo (muescas en el superior).
    var arriba: Bool
    var radio: CGFloat = 32
    var muesca: CGFloat = 11

    func path(in rect: CGRect) -> Path {
        let base = UnevenRoundedRectangle(
            topLeadingRadius: arriba ? radio : 0,
            bottomLeadingRadius: arriba ? 0 : radio,
            bottomTrailingRadius: arriba ? 0 : radio,
            topTrailingRadius: arriba ? radio : 0,
            style: .continuous
        ).path(in: rect)
        let y = arriba ? rect.maxY : rect.minY
        var cortes = Path()
        cortes.addEllipse(in: CGRect(x: rect.minX - muesca, y: y - muesca, width: muesca * 2, height: muesca * 2))
        cortes.addEllipse(in: CGRect(x: rect.maxX - muesca, y: y - muesca, width: muesca * 2, height: muesca * 2))
        return base.subtracting(cortes)
    }
}

/// Raya punteada del corte del boleto, de muesca a muesca.
private struct CarteraRaya: View {
    let color: Color
    var body: some View {
        GeometryReader { g in
            Path { ruta in
                ruta.move(to: CGPoint(x: 0, y: 1))
                ruta.addLine(to: CGPoint(x: g.size.width, y: 1))
            }
            .stroke(color, style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [6, 5]))
        }
        .frame(height: 2)
        .accessibilityHidden(true)
    }
}

/// Anillo de renovación: se vacía hasta el próximo cambio del QR.
private struct CarteraAnillo: View {
    @Environment(\.accessibilityReduceMotion) private var quieto
    let datos: PasesGuardados
    let color: Color
    let pista: Color

    var body: some View {
        TimelineView(.periodic(from: .now, by: quieto ? 1 : 0.1)) { ctx in
            ZStack {
                Circle().stroke(pista, lineWidth: 3)
                Circle().trim(from: 0, to: CGFloat(min(1, max(0.02, 1 - datos.avance(ctx.date)))))
                    .stroke(color, style: StrokeStyle(lineWidth: 3, lineCap: .round))
                    .rotationEffect(.degrees(-90))
            }
        }
        .frame(width: 22, height: 22)
        .accessibilityHidden(true)
    }
}

/// Un acceso: foto con el nombre encima, QR dinámico grande y, tras la raya de corte, zona, fila, lugar y cuál boleto es.
/// El papel siempre es blanco. «Usado» si la API lo dice.
struct CarteraPaseBoleto: View {
    @Environment(Modelo.self) private var modelo
    let orden: OrdenGuardada
    let pase: Pase
    let n: Int
    let total: Int
    let datos: PasesGuardados
    let cache: CacheQr

    /// Teléfonos bajos (iPhone SE): cabecera y QR más justos.
    private let compacto = UIScreen.main.bounds.height < 700
    private let muesca: CGFloat = 11

    private var papel: Paleta { modelo.paleta(de: orden.host, oscuro: false) }

    /// Lado del QR: lo más grande que cabe sin desplazar, entre 220 y 264.
    private var ladoQr: CGFloat {
        let pantalla = UIScreen.main.bounds
        let porAncho = min(pantalla.width, 560) - 2 * Medida.margen - 2 * Medida.l - 24
        let porAlto = pantalla.height - 500
        return max(220, min(porAncho, porAlto, 264))
    }

    private var datosLugar: [CarteraDato] {
        CarteraLugares.columnas(de: [pase], sinLugar: CarteraDato(etiqueta: "Zona", valor: "Entrada general"))
            + (total > 1 ? [CarteraDato(etiqueta: "Boleto", valor: "\(n) de \(total)")] : [])
    }

    var body: some View {
        VStack(spacing: 0) {
            VStack(spacing: Medida.l) {
                foto
                codigo.padding(.bottom, Medida.l)
            }
            .frame(maxWidth: .infinity)
            .background(papel.superficie)
            .clipShape(CarteraMitadBoleto(arriba: true, muesca: muesca))
            .overlay(alignment: .bottom) {
                CarteraRaya(color: papel.texto.opacity(0.2)).padding(.horizontal, muesca + Medida.m).offset(y: 1)
            }
            CarteraColumnas(datos: datosLugar)
                .strikethrough(pase.usado)
                .padding(.horizontal, Medida.margen).padding(.vertical, Medida.l)
                .background(papel.superficie)
                .clipShape(CarteraMitadBoleto(arriba: false, muesca: muesca))
        }
        // La única sombra de la app: el boleto es un papel.
        .shadow(color: .black.opacity(0.16), radius: 14, y: 6)
        // Boleto de diseño fijo (como Wallet): la letra crece hasta xLarge; el QR nunca se encoge por la letra.
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .environment(\.colorScheme, .light)
        .environment(\.paleta, papel)
    }

    private var foto: some View {
        CarteraFoto(orden: orden, alto: compacto ? 92 : 116, conTexto: true)
            .overlay {
                LinearGradient(stops: [
                    .init(color: .black.opacity(0), location: 0.1),
                    .init(color: .black.opacity(0.8), location: 1),
                ], startPoint: .top, endPoint: .bottom)
            }
            .overlay(alignment: .bottomLeading) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(orden.titulo).font(Tipo.heroe(24)).tracking(Tipo.apretado(24)).foregroundStyle(Color.white)
                        .lineLimit(1).minimumScaleFactor(0.7)
                    let cuando = [modelo.fechas(de: orden), orden.sede].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
                    if !cuando.isEmpty {
                        Text(cuando).font(Tipo.secundario()).foregroundStyle(Color.white.opacity(0.92)).lineLimit(1).minimumScaleFactor(0.85)
                    }
                }
                .padding(Medida.l)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
    }

    /// El QR cambia con la ventana del servidor; solo el anillo late seguido.
    private var codigo: some View {
        VStack(spacing: Medida.m) {
            TimelineView(.periodic(from: datos.inicioVentana(.now), by: 1)) { ctx in qr(ctx.date) }
                .frame(width: ladoQr, height: ladoQr)
            if pase.usado {
                Label("Este acceso ya entró.", systemImage: "xmark.circle").font(Tipo.fila()).foregroundStyle(papel.apagado)
            } else {
                HStack(spacing: Medida.s) {
                    CarteraAnillo(datos: datos, color: papel.exito, pista: papel.superficie2)
                    Text("Se renueva solo · funciona sin señal").font(Tipo.nota()).foregroundStyle(papel.apagado)
                        .lineLimit(2).multilineTextAlignment(.leading)
                }
                .padding(.horizontal, Medida.margen)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Código vivo. Se renueva solo cada \(datos.rotationSeconds) segundos y funciona sin señal.")
            }
        }
    }

    private func qr(_ ahora: Date) -> some View {
        ZStack {
            if let imagen = cache.imagen(pase, ventana: datos.ventana(ahora)) {
                Image(uiImage: imagen).interpolation(.none).resizable().scaledToFit()
                    .opacity(pase.usado ? 0.12 : 1)
                    .accessibilityLabel(pase.usado ? "Código QR del acceso \(n), ya usado" : "Código QR dinámico del acceso \(n) de \(total)")
            } else {
                RoundedRectangle(cornerRadius: Medida.radioFila).fill(Color.black.opacity(0.06))
            }
            if pase.usado {
                Text("USADO").font(Tipo.heroe(34)).tracking(2).foregroundStyle(papel.texto)
                    .padding(.horizontal, Medida.xl).padding(.vertical, Medida.s)
                    .overlay(Capsule().strokeBorder(papel.texto, lineWidth: 3))
                    .rotationEffect(.degrees(-12))
                    .accessibilityHidden(true)
            }
        }
    }
}

extension PasesGuardados {
    private var periodo: Double { Double(rotationSeconds > 0 ? rotationSeconds : 15) }

    /// Lo que lleva la ventana actual, de 0 a 1, con la hora del servidor.
    func avance(_ ahora: Date) -> Double { (ahoraServidorMs(ahora) / 1000).truncatingRemainder(dividingBy: periodo) / periodo }

    /// Cuándo empezó la ventana actual (un pelo después, para que el reloj ya caiga dentro).
    func inicioVentana(_ ahora: Date) -> Date { ahora.addingTimeInterval(0.02 - avance(ahora) * periodo) }
}
