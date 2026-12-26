import SwiftUI

/// Lo elegido y el paso en que va una compra. Lo comparten el evento (admisión general), los lugares numerados y la
/// pestaña Comprar de una app de un solo evento.
@MainActor @Observable final class FlujoCompra {
    /// Qué sigue cuando termine de cerrarse Pagar.
    enum Sigue { case cobro(URL), fila }

    var seleccion: Seleccion = [:]
    /// Zonas del mapa ligadas a boletos; vacío = lista de ofertas.
    var zonas: [ZonaVenta] = []
    var plano: PlanoZonas?
    /// Ya se sabe si el evento vende por mapa.
    var planoListo = false
    var pagando = false
    /// Pagar sigue en pantalla (hasta que termina de cerrarse).
    var pagarVisible = false
    var agendar = false
    var dejarAviso = false
    var cobro: URL?
    var apartando = false
    @ObservationIgnored var sigue: Sigue?
    @ObservationIgnored var filaVisible = false
    @ObservationIgnored var pagarTrasFila = false

    var elegida: Seleccion { seleccion.filter { $0.value > 0 } }
    var boletos: Int { seleccion.values.reduce(0, +) }

    /// Zona que se tocó en el evento: con ella abren los lugares.
    var zonaInicial: String?

    /// Otro evento en compra: se empieza de cero.
    func vaciar() {
        seleccion = [:]
        zonaInicial = nil
        zonas = []
        plano = nil
        planoListo = false
    }
}

/// El motor de la compra: total real, campos del evento, mapa, apartado, fila virtual, cobro y resultado. `activo`: solo
/// la pantalla de arriba presenta (el evento sigue vivo debajo de los lugares).
struct MotorCompra: ViewModifier {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let flujo: FlujoCompra
    var activo = true

    func body(content: Content) -> some View { hojas(cambios(tareas(content))) }

    /// Cupo de cada oferta: al cambiar (sondeo de 15 s) se repintan las zonas.
    private var cupos: [Int] { (modelo.carga.evento?.ofertas ?? []).compactMap(\.remainingQuantity) }

    private func tareas<V: View>(_ vista: V) -> some View {
        let evento = activo ? modelo.carga.evento : nil
        let sel = flujo.elegida
        let claveTotal: String = activo ? Modelo.claveTotal(sel) + modelo.sufijoPromo : ""
        let idSondeo: String = flujo.zonas.isEmpty ? "" : (evento?.id ?? "")
        return vista
        // Total real al cambiar la selección: freno de 300 ms; `.task(id:)` cancela el cálculo anterior.
        .task(id: claveTotal) {
            guard !sel.isEmpty, activo, modelo.totalExacto(sel) == nil else { return }
            try? await Task.sleep(for: .milliseconds(300))
            guard !Task.isCancelled else { return }
            await modelo.calcularTotal(sel)
        }
        .task(id: evento?.id) {
            guard evento != nil else { return }
            async let campos: Void = modelo.cargarCampos()
            async let precios: Void = modelo.cotizarOfertas()
            await leerPlano(evento)
            _ = await (campos, precios)
        }
        // Disponibilidad del mapa: las ofertas del evento cada 15 s mientras se ve.
        .task(id: idSondeo) {
            guard !idSondeo.isEmpty else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(15))
                guard !Task.isCancelled else { return }
                await modelo.refrescarOfertas()
            }
        }
        .onChange(of: cupos) { _, _ in
            if let plano = flujo.plano, let e = modelo.carga.evento { flujo.zonas = plano.zonas(ofertas: e.ofertas) }
        }
    }

    private func cambios<V: View>(_ vista: V) -> some View {
        vista
        .onChange(of: modelo.compra) { _, nueva in
            guard activo else { return }
            switch nueva {
            case let .enPago(_, url): tras(.cobro(url))
            case .revisando, .pendiente, .lista: flujo.pagando = false
            default: break
            }
        }
        // La API pidió fila (o el pase venció) al apartar: se cierra Pagar y se abre la fila.
        .onChange(of: modelo.filaPendiente) { _, pendiente in
            guard pendiente, activo else { return }
            modelo.filaPendiente = false
            tras(.fila)
        }
        // Admitido en la fila (o el evento no la tenía): sigue Pagar.
        .onChange(of: modelo.pedirDatos) { _, pedir in
            guard pedir, activo else { return }
            modelo.pedirDatos = false
            if flujo.filaVisible { flujo.pagarTrasFila = true } else { abrirPagar(modelo, flujo) }
        }
    }

    /// Una pantalla a la vez: lo que sigue espera a que Pagar termine de cerrarse (`onDismiss`), sin adivinar cuánto tarda.
    private func tras(_ paso: FlujoCompra.Sigue) {
        if flujo.pagarVisible {
            flujo.sigue = paso
            flujo.pagando = false
        } else {
            seguir(paso)
        }
    }

    private func seguir(_ paso: FlujoCompra.Sigue) {
        switch paso {
        case let .cobro(url): flujo.cobro = url
        case .fila: Task { await modelo.entrarFila() }
        }
    }

    private func hojas<V: View>(_ vista: V) -> some View {
        let pr = modelo.presentacionCompra
        let evento = modelo.carga.evento
        let resultado = activo && modelo.compra.muestraResultado && !flujo.pagarVisible
        return vista
        .fullScreenCover(isPresented: Binding(get: { activo && flujo.pagando }, set: { flujo.pagando = $0 }), onDismiss: {
            flujo.pagarVisible = false
            if let paso = flujo.sigue {
                flujo.sigue = nil
                seguir(paso)
            } else {
                // Salió de la compra sin pagar: los boletos apartados se liberan.
                Task { await modelo.soltarApartado() }
            }
        }) {
            if let evento {
                Pagar(seleccion: flujo.elegida, evento: evento)
                    .environment(\.paleta, p)
                    .onAppear { flujo.pagarVisible = true }
            }
        }
        .sheet(isPresented: Binding(get: { activo && flujo.agendar }, set: { flujo.agendar = $0 })) {
            AgendarEvento(titulo: "Abre la venta: \(pr.titulo)", inicio: modelo.aperturaVenta,
                          enlace: Api(host: modelo.hostCompra).web.appendingPathComponent("boletos")).ignoresSafeArea()
        }
        .sheet(item: Binding(get: { activo ? flujo.cobro.map(UrlId.init) : nil }, set: { flujo.cobro = $0?.url }), onDismiss: {
            if case let .enPago(id, _) = modelo.compra { Task { await modelo.revisar(id) } }
        }) { item in
            SafariVista(url: item.url).ignoresSafeArea()
        }
        .fullScreenCover(isPresented: Binding(get: { activo && modelo.filaVisible }, set: { modelo.filaVisible = $0 }), onDismiss: {
            flujo.filaVisible = false
            if flujo.pagarTrasFila {
                flujo.pagarTrasFila = false
                abrirPagar(modelo, flujo)
            }
        }) {
            FilaVirtual().environment(\.paleta, p).onAppear { flujo.filaVisible = true }
        }
        .confirmationDialog("¿Dejar de avisarte?", isPresented: Binding(get: { activo && flujo.dejarAviso }, set: { flujo.dejarAviso = $0 }), titleVisibility: .visible) {
            Button("Dejar de avisarme", role: .destructive) { modelo.desactivarAviso() }
        } message: {
            Text("Ya no recibirás los avisos de la apertura de la venta.")
        }
        .sheet(isPresented: Binding(get: { resultado }, set: { if !$0 { modelo.terminarCompraSiSePuede() } })) {
            ResultadoCompra()
                .presentationDetents([.medium])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
    }

    /// Lee el mapa del evento si vende por zonas. Cualquier falla deja la lista de ofertas.
    private func leerPlano(_ evento: Evento?) async {
        guard let evento, flujo.plano == nil else { return }
        defer { flujo.planoListo = true }
        guard evento.porMapa, let leido = await modelo.planoZonas(evento) else {
            flujo.zonas = []
            modelo.ofertasSentadas = []
            return
        }
        let orientado = leido.orientado()
        flujo.plano = orientado
        flujo.zonas = orientado.zonas(ofertas: evento.ofertas)
        modelo.ofertasSentadas = Set(flujo.zonas.filter(\.sentada).map(\.ofertaId))
    }
}

/// «Continuar»: con la fila encendida y sin pase, primero a la fila; si no, aparta y abre Pagar.
@MainActor func continuarCompra(_ modelo: Modelo, _ flujo: FlujoCompra) {
    if modelo.debeFormarse {
        Task { await modelo.entrarFila() }
    } else {
        abrirPagar(modelo, flujo)
    }
}

/// Aparta lo elegido (el reloj empieza aquí) y abre Pagar.
@MainActor private func abrirPagar(_ modelo: Modelo, _ flujo: FlujoCompra) {
    let sel = flujo.elegida
    guard !flujo.apartando, !sel.isEmpty else { return }
    flujo.apartando = true
    Task {
        // La pasarela aún no responde: se pide otra vez antes de apartar.
        if !modelo.carga.pagoConocido, let e = modelo.carga.evento { await modelo.prepararCompra(e, host: modelo.hostCompra) }
        guard modelo.carga.ventaAbierta || modelo.carga.ventaConCodigo else {
            flujo.apartando = false
            modelo.aviso = modelo.carga.pagoConocido ? "La venta en línea no está disponible." : "Sin conexión. Inténtalo de nuevo."
            return
        }
        let resultado = await modelo.apartarSeleccion(sel)
        flujo.apartando = false
        switch resultado {
        case .listo: flujo.pagando = true
        case .fila, .codigo: break
        case let .error(mensaje):
            // Un lugar se ocupó: se eligen otros en la misma pantalla.
            if mensaje == Modelo.lugarOcupado { modelo.aviso = mensaje } else { modelo.compra = .fallo(mensaje) }
        }
    }
}

/// Avisar cuando abra la venta. Si niega el permiso, el calendario queda como respaldo.
@MainActor func avisarApertura(_ modelo: Modelo, _ flujo: FlujoCompra) {
    Task {
        if await modelo.activarAviso() {
            modelo.aviso = "Te avisaremos cuando abra la venta"
        } else {
            modelo.aviso = "Activa las notificaciones en Ajustes para avisarte"
            flujo.agendar = true
        }
    }
}

struct UrlId: Identifiable { let url: URL; var id: String { url.absoluteString } }

extension Compra {
    var muestraResultado: Bool {
        switch self {
        case .revisando, .pendiente, .lista, .fallo: true
        default: false
        }
    }
}

extension Modelo {
    func terminarCompraSiSePuede() {
        if case .revisando = compra { return }
        compra = .quieta
    }
}

extension Carga {
    /// Ya contestó la pasarela de la tienda.
    var pagoConocido: Bool { if case .listo(_, .some) = self { return true }; return false }

    /// La venta se ve abierta: el evento se vende y la pasarela no ha dicho que no puede cobrar.
    var seVende: Bool {
        guard case let .listo(e, pago) = self else { return false }
        return (e.puedeComprar || e.pideCodigo) && !e.agotado && (pago?.ventaEnLinea ?? true)
    }
}

// MARK: - Barra de la compra

/// Barra acoplada: dato y cifra a la izquierda, acción a la derecha. Con letra de accesibilidad se apila.
struct BarraCompra<Accion: View>: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    var titulo: String?
    var cifra: String?
    /// La cifra es la de antes: llega otra.
    var calculando = false
    /// iPad en horizontal: va dentro de su columna, sin línea.
    var suelta = false
    @ViewBuilder let accion: Accion

    var body: some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.m))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.l))
        pila {
            if titulo != nil || cifra != nil {
                VStack(alignment: .leading, spacing: 0) {
                    if let titulo {
                        Text(titulo).font(Tipo.secundario()).foregroundStyle(p.apagado)
                            .lineLimit(2).minimumScaleFactor(0.85)
                    }
                    if let cifra {
                        Text(cifra).font(Tipo.seccion()).tracking(Tipo.apretado(22)).monospacedDigit().foregroundStyle(p.texto)
                            .opacity(calculando ? 0.45 : 1)
                            .contentTransition(.numericText())
                            .lineLimit(1).minimumScaleFactor(0.7)
                    }
                }
                .layoutPriority(1)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(calculando ? "Calculando el total" : [titulo, cifra].compactMap { $0 }.joined(separator: ": "))
            }
            if !letra.isAccessibilitySize { Spacer(minLength: 0) }
            accion
        }
        .padding(.horizontal, suelta ? 0 : Medida.margen).padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity, minHeight: 76)
        .background(p.fondo, ignoresSafeAreaEdges: suelta ? [] : .bottom)
        .overlay(alignment: .top) { if !suelta { Raya() } }
        // Es una barra: con letra 2.0 se comía un tercio de la pantalla. Crece hasta accessibility1.
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

/// La cifra de la barra: el total exacto; mientras llega el nuevo, el de antes atenuado; sin red, el precio de lista.
struct CifraCompra: Equatable {
    var titulo: String
    var cifra: String
    var calculando = false

    @MainActor static func de(_ modelo: Modelo, _ seleccion: Seleccion, evento: Evento, titulo: String, anterior: Double?) -> CifraCompra {
        if let t = modelo.totalExacto(seleccion) { return CifraCompra(titulo: titulo, cifra: Formato.pesos(t.total.valor)) }
        let lista = evento.ofertas.reduce(0.0) { $0 + $1.precio * Double(seleccion[$1.id] ?? 0) }
        if modelo.totalCargando { return CifraCompra(titulo: titulo, cifra: Formato.pesos(anterior ?? lista), calculando: true) }
        return CifraCompra(titulo: "\(titulo), más cargos", cifra: Formato.pesos(lista))
    }
}
