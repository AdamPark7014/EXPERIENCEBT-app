import SwiftUI
import UIKit

// MARK: - Boleto abierto (QR dinámico)

/// El boleto a pantalla completa: fondo con la foto del evento oscurecida, boleto con muescas, QR dinámico grande
/// (siempre negro sobre blanco), brillo al máximo para el lector y, debajo, Enviar / Llegar / Compra.
struct BoletoPantalla: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.dismiss) private var cerrar
    @Environment(\.scenePhase) private var fase
    @Environment(\.openURL) private var abrirURL
    /// Apariencia de la app (antes de forzar el negro de sala a la pantalla): el papel del boleto la sigue.
    @Environment(\.colorScheme) private var esquemaApp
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

    /// Papel del boleto: claro u oscuro según la app, con el acento del cliente.
    private var papel: Paleta { modelo.paleta(de: modelo.ordenes.first { $0.publicId == publicId }?.host, oscuro: esquemaApp == .dark) }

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
                CarteraAvisoBoleto(icono: "antenna.radiowaves.left.and.right", titulo: "Conéctate una vez para activar tu QR", texto: textoSinPases) {
                    BotonPrimario(texto: "Reintentar", icono: "arrow.clockwise", cargando: actualizando) { actualizar() }
                }
                .padding(Medida.margen)
            }
        case .confirmando:
            CarteraAvisoBoleto(icono: "hourglass", titulo: "Confirmando tu pago",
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
            CarteraAvisoBoleto(icono: "clock", titulo: "Pago pendiente",
                  texto: "Tu pago no se confirmó. Si se hizo un cargo, se refleja en minutos.") {
                BotonPrimario(texto: "Actualizar", icono: "arrow.clockwise", cargando: actualizando) { actualizar() }
                BotonTonal(texto: "Quitar de este equipo", icono: "trash") { confirmarQuitar = true }
            }
            .padding(Medida.margen)
        case .noCompletada:
            CarteraAvisoBoleto(icono: "xmark.circle", titulo: "Pago no completado", texto: "No se completó el pago. No se hizo ningún cargo.") {
                BotonPrimario(texto: "Comprar de nuevo", icono: "ticket") {
                    cerrar()
                    modelo.comprarDeNuevo(orden)
                }
                BotonTonal(texto: "Quitar de este equipo", icono: "trash") { confirmarQuitar = true }
            }
            .padding(Medida.margen)
        case .atencion:
            CarteraAvisoBoleto(icono: "exclamationmark.triangle", titulo: "Requiere atención",
                  texto: "Tu pago llegó cuando ya no había lugar. Te contactaremos para devolverlo.") {
                BotonTonal(texto: "Ver detalle de la compra", icono: "doc.text") { verDetalle = true }
            }
            .padding(Medida.margen)
            GrupoAyudaCompra(folio: orden.publicId) { mensaje = "Folio copiado" }
                .padding(.horizontal, Medida.margen)
        case .reembolsada:
            CarteraAvisoBoleto(icono: "arrow.uturn.backward.circle", titulo: "Compra reembolsada",
                  texto: "Esta compra fue reembolsada; sus accesos ya no entran.") {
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
                    CarteraPaseBoleto(orden: orden, pase: datos.pases[i], n: i + 1, total: total, datos: datos, cache: cache, papel: papel)
                        .padding(.horizontal, Medida.margen)
                        .padding(.vertical, Medida.m)
                        .containerRelativeFrame(.horizontal)
                }
            }
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.paging)
        .scrollPosition(id: $pagina)

        if total > 1 { puntos(total) }

        acciones(orden)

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

    /// Puntos de página: el activo es una píldora.
    private func puntos(_ total: Int) -> some View {
        let activa = pagina ?? 0
        return HStack(spacing: 7) {
            ForEach(0..<total, id: \.self) { i in
                Capsule().fill(Color.white.opacity(i == activa ? 1 : 0.45))
                    .frame(width: i == activa ? 22 : 7, height: 7)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, Medida.s)
        .animation(.snappy(duration: 0.2), value: activa)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Acceso \(activa + 1) de \(total). Desliza para ver los demás.")
    }

    // MARK: Acciones

    /// Enviar, Llegar y Compra: solo las que tienen algo real que hacer con esta orden.
    @ViewBuilder
    private func acciones(_ orden: OrdenGuardada) -> some View {
        let llegar = destino(orden)
        HStack(alignment: .top, spacing: Medida.s) {
            if orden.pagada, orden.qrListo {
                CarteraAccion(modulo: "enviar", titulo: "Enviar", pista: "Pasa un boleto a otra persona") { transferir = true }
            }
            if let llegar {
                CarteraAccion(modulo: "llegar", titulo: "Llegar", pista: "Cómo llegar al evento", accion: llegar)
            }
            if !orden.recibida {
                CarteraAccion(modulo: "recibo", titulo: "Compra", pista: "Detalle de la compra") { verDetalle = true }
            }
        }
        .padding(.horizontal, Medida.margen).padding(.top, Medida.l)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    /// Cómo llegar: la pestaña Info del evento de la app, o el mapa de la sede de la orden (modo cartelera).
    private func destino(_ orden: OrdenGuardada) -> (() -> Void)? {
        if modelo.modoInicio == .evento, orden.host.caseInsensitiveCompare(modelo.cliente.host) == .orderedSame {
            return {
                modelo.pestana = .info
                cerrar()
            }
        }
        if let sede = orden.sede, !sede.isEmpty,
           let url = sede.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed).flatMap({ URL(string: "maps://?q=\($0)") }) {
            return { abrirURL(url) }
        }
        return nil
    }
}

// MARK: - Acción (ficha 3D + nombre)

private struct CarteraAccion: View {
    let modulo: String
    let titulo: String
    let pista: String
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            VStack(spacing: 6) {
                Icono3D(modulo: modulo, lado: 52)
                Text(titulo).font(Tipo.nota()).foregroundStyle(Color.white).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity, minHeight: Medida.toque)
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
    let icono: String
    let titulo: String
    let texto: String
    @ViewBuilder let acciones: Acciones

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Image(systemName: icono).font(.system(size: 26, weight: .semibold)).foregroundStyle(Color.white)
                .frame(width: 56, height: 56).background(Circle().fill(Color.white.opacity(0.1)))
                .accessibilityHidden(true)
            Text(titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(Color.white).padding(.top, Medida.l)
                .accessibilityAddTraits(.isHeader)
            Text(texto).font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xA3AAB4)).padding(.top, Medida.s)
                .fixedSize(horizontal: false, vertical: true)
            VStack(spacing: Medida.m) { acciones }
                .padding(.top, Medida.xl)
        }
        .padding(Medida.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).fill(Color(hex: 0x15181D)))
        .overlay(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).strokeBorder(Color.white.opacity(0.08)))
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
    /// Lo que queda de la ventana actual, de 0 a 1.
    let queda: Double
    let color: Color
    let pista: Color

    var body: some View {
        ZStack {
            Circle().stroke(pista, lineWidth: 3)
            Circle().trim(from: 0, to: CGFloat(min(1, max(0.02, queda))))
                .stroke(color, style: StrokeStyle(lineWidth: 3, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
        .frame(width: 22, height: 22)
        .accessibilityHidden(true)
    }
}

/// Un acceso: foto con nombre y fecha, zona/fila/lugar, raya de corte con muescas y el QR dinámico sobre blanco.
/// «Usado» si la API lo dice.
private struct CarteraPaseBoleto: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.accessibilityReduceMotion) private var quieto
    let orden: OrdenGuardada
    let pase: Pase
    let n: Int
    let total: Int
    let datos: PasesGuardados
    let cache: CacheQr
    /// Paleta del papel del boleto (claro u oscuro, como la app).
    let papel: Paleta

    private let verde = Color(hex: 0x0B7A4B)
    /// Teléfonos bajos (iPhone SE): cabecera y QR más justos.
    private let compacto = UIScreen.main.bounds.height < 700

    /// Lado del QR: lo más grande que cabe sin desplazar, entre 232 y 264.
    private var ladoQr: CGFloat {
        let pantalla = UIScreen.main.bounds
        let porAncho = min(pantalla.width, 560) - 2 * Medida.margen - 2 * Medida.l - 24
        let porAlto = pantalla.height - 500
        return max(232, min(porAncho, porAlto, 264))
    }

    private var etiquetaQr: String {
        pase.usado ? "Código QR del acceso \(n), ya usado" : "Código QR dinámico del acceso \(n) de \(total)"
    }

    private var datosLugar: [CarteraDato] {
        CarteraLugares.columnas(de: [pase], sinLugar: CarteraDato(etiqueta: "Acceso", valor: "Entrada general"))
    }

    var body: some View {
        VStack(spacing: 0) {
            superior
            inferior
        }
        .shadow(color: .black.opacity(0.45), radius: 24, y: 12)
        // Boleto de diseño fijo (como Wallet): la letra crece hasta xLarge; el QR nunca se encoge por la letra.
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .environment(\.colorScheme, papel.oscuro ? .dark : .light)
        .environment(\.paleta, papel)
    }

    // MARK: Mitad de arriba

    private var superior: some View {
        VStack(spacing: 0) {
            CarteraFoto(orden: orden, alto: compacto ? 84 : 120, conTexto: true)
                .overlay {
                    LinearGradient(stops: [
                        .init(color: .black.opacity(0), location: 0.15),
                        .init(color: .black.opacity(0.8), location: 1),
                    ], startPoint: .top, endPoint: .bottom)
                }
                .overlay(alignment: .bottomLeading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(orden.titulo).font(Tipo.heroe(24)).tracking(Tipo.apretado(24)).foregroundStyle(Color.white)
                            .lineLimit(1).minimumScaleFactor(0.7)
                        if let f = modelo.fechas(de: orden) {
                            Text(f).font(Tipo.dato(14)).foregroundStyle(Color.white.opacity(0.92)).lineLimit(1)
                        }
                    }
                    .padding(Medida.l)
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            CarteraColumnas(datos: datosLugar, fuenteValor: Tipo.seccion())
                .strikethrough(pase.usado)
                .padding(.horizontal, Medida.margen).padding(.top, Medida.l).padding(.bottom, Medida.l)
        }
        .background(papel.superficie)
        .clipShape(CarteraMitadBoleto(arriba: true))
        .overlay { if papel.oscuro { CarteraMitadBoleto(arriba: true).stroke(papel.linea, lineWidth: 1) } }
        // La raya del corte cae justo en la unión de las dos mitades, de muesca a muesca.
        .overlay(alignment: .bottom) {
            CarteraRaya(color: papel.texto.opacity(0.2))
                .padding(.horizontal, 11 + Medida.m)
                .offset(y: 1)
        }
    }

    // MARK: Mitad de abajo

    private var inferior: some View {
        VStack(spacing: Medida.m) {
            TimelineView(.periodic(from: .now, by: quieto ? 1 : 0.1)) { ctx in
                vivo(ahora: ctx.date)
            }
            HStack(alignment: .firstTextBaseline) {
                Text("Folio \(pase.folio)").font(Tipo.dato(15, relativeTo: .footnote)).foregroundStyle(papel.apagado)
                Spacer(minLength: Medida.s)
                if !orden.recibida {
                    Text("Orden \(String(orden.publicId.prefix(10)).uppercased())")
                        .font(Tipo.dato(15, relativeTo: .footnote)).foregroundStyle(papel.apagado)
                }
            }
            // Alto propio: sin esto, cuando el boleto va justo de alto el folio se encogía a 10 pt.
            .lineLimit(1).minimumScaleFactor(0.85).fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, Medida.margen)
        }
        .padding(.top, Medida.xl).padding(.bottom, Medida.l)
        .frame(maxWidth: .infinity)
        .background(papel.superficie)
        .clipShape(CarteraMitadBoleto(arriba: false))
        .overlay { if papel.oscuro { CarteraMitadBoleto(arriba: false).stroke(papel.linea, lineWidth: 1) } }
    }

    /// QR de la ventana vigente + anillo y texto de renovación.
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
                        .accessibilityLabel(etiquetaQr)
                } else {
                    RoundedRectangle(cornerRadius: Medida.radioFila).fill(Color.black.opacity(0.06))
                        .aspectRatio(1, contentMode: .fit)
                }
                if pase.usado {
                    Text("USADO").font(Tipo.heroe(34)).tracking(2).foregroundStyle(Color(hex: 0x07080A))
                        .padding(.horizontal, Medida.xl).padding(.vertical, Medida.s)
                        .overlay(Capsule().strokeBorder(Color(hex: 0x07080A), lineWidth: 3))
                        .rotationEffect(.degrees(-12))
                        .accessibilityHidden(true)
                }
            }
            .frame(width: ladoQr, height: ladoQr)
            // Placa blanca: el QR siempre es negro sobre blanco, también con la app en oscuro.
            .padding(12)
            .background(Color.white, in: RoundedRectangle(cornerRadius: 24, style: .continuous))

            if pase.usado {
                Label("Este acceso ya entró.", systemImage: "xmark.circle")
                    .font(Tipo.fila()).foregroundStyle(papel.apagado)
            } else {
                HStack(spacing: Medida.s) {
                    CarteraAnillo(queda: 1 - dentro / periodoMs, color: verde, pista: papel.superficie2)
                    Text("Se renueva solo · funciona sin señal").font(Tipo.nota()).foregroundStyle(papel.apagado)
                        .lineLimit(2).multilineTextAlignment(.leading)
                }
                .padding(.horizontal, Medida.margen)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Código vivo. Se renueva solo cada \(datos.rotationSeconds) segundos y funciona sin señal. Cambia en \(faltan) segundos.")
            }
        }
    }
}
