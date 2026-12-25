import SwiftUI

/// Comprar: título grande → franja de venta cerrada (sin botón propio) → el boleto (el producto, en cromo sutil) o,
/// con varias ofertas, la lista con un selector por oferta → «Resumen» con cargos e IVA si los hay → garantías en
/// lista agrupada. La barra fija de abajo lleva el total real (`POST /pricing/calculate-cart`) en mono y el único
/// primario de la pantalla: «Pagar $N» con la venta abierta, «Avisarme» (notificación local) con la venta cerrada.
///
/// Evento con mapa (`saleMode = map`): la compra son tres pasos a pantalla completa. «Zona» (`ElegirZona`: recinto 3D o
/// plano y hoja de zonas; su barra la pinta `barraZona`), «Lugares» (`ElegirLugares`, solo zonas numeradas) y «Pagar»
/// (`HojaDatos`: resumen, datos, código, desglose y método de pago). «Pagar» también cierra la compra de la lista.
///
/// Sirve para cualquier evento de cualquier cliente (ronda 9 §1.6): el de la pestaña (modo evento) o el que se abrió
/// desde su detalle (`apilado`, modo cartelera). Todo va por el host del evento.
struct Comprar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    @Environment(\.dismiss) private var cerrar
    @Environment(\.ancho) private var ancho
    /// Abierta desde el detalle de un evento (dentro de la pila del Inicio).
    var apilado = false
    /// Una sola oferta: la tarjeta del boleto con su cantidad (la Feria).
    @State private var cantidad = 1
    /// Varias ofertas: cantidad por oferta.
    @State private var seleccion: Seleccion = [:]
    @State private var hojaDatos = false
    @State private var agendar = false
    @State private var dejarAviso = false
    @State private var pago: URL?
    /// Apartando la selección antes de abrir la hoja de datos.
    @State private var apartando = false
    /// Zonas del mapa del evento (`saleMode = map`); vacío = lista de ofertas.
    @State private var zonas: [ZonaVenta] = []
    @State private var plano: PlanoZonas?
    /// Zona cuyo paso «Lugares» está abierto (lo abre «Elegir lugares» de la barra o de la tarjeta de la zona).
    @State private var zonaLugares: ZonaVenta?

    var body: some View {
        let sel = seleccionVigente
        let boletos: Int = sel.values.reduce(0, +)
        // Partido en tres: con todo en una sola cadena el compilador no alcanzaba a revisar los tipos.
        return conHojas(conCambios(conTareas(pantalla, sel: sel, boletos: boletos)), sel: sel)
    }

    /// Con mapa (zonas ligadas a boletos) la compra es la pantalla completa de «Zona»; si no, la lista de siempre.
    @ViewBuilder private var pantalla: some View {
        if !zonas.isEmpty, let plano, case let .listo(evento, _) = modelo.carga {
            pantallaZona(evento: evento, plano: plano)
        } else {
            pantallaLista
        }
    }

    /// Paso «Zona»: la escena a pantalla completa y la hoja de zonas (`ElegirZona`), con la barra fija de abajo.
    private func pantallaZona(evento: Evento, plano: PlanoZonas) -> some View {
        let pr = modelo.presentacionCompra
        let conCodigo = modelo.carga.ventaConCodigo
        let abierta = modelo.carga.ventaAbierta || conCodigo
        let sel = seleccionActual(nil)
        let exacto = modelo.totalExacto(sel)
        let estimado = evento.ofertas.reduce(0.0) { $0 + $1.precio * Double(sel[$1.id] ?? 0) }
        let boletos = sel.values.reduce(0, +)
        let atras: (() -> Void)? = apilado ? { cerrar() } : nil
        return ElegirZona(plano: plano, zonas: zonas, crudo: modelo.mapaCrudo, ofertas: evento.ofertas, nombre: evento.title,
                          fecha: evento.startsAt.map { Formato.rangoFechas($0, evento.endsAt) },
                          cartel: evento.imagenRef(host: modelo.hostCompra), maximo: evento.maximoPorCompra,
                          alAtras: atras,
                          seleccion: $seleccion, eligiendo: $zonaLugares, alContinuar: { pagar($0) }) {
            if conCodigo {
                // Preventa con código: el código es el primer paso.
                SeccionCodigo(evento: evento, seleccion: sel, preventa: true)
            }
            if !abierta {
                // La fecha real de apertura que manda la API; el texto de la build solo si no viene.
                VStack(alignment: .leading, spacing: 0) {
                    FranjaInfo(icono: "clock",
                               titulo: evento.salesStartAt.map(Formato.aperturaVenta) ?? pr.aperturaTexto ?? "La venta aún no abre",
                               detalle: pr.ventaCerradaTexto)
                    // El calendario queda como respaldo del aviso (el primario «Avisarme» está en la barra).
                    BotonTexto(texto: "Agregar al calendario", icono: "calendar.badge.plus") { agendar = true }
                        .padding(.leading, -Medida.m + Medida.xs)
                }
            }
        } pie: {
            if ancho.doble { barraZona(abierta: abierta, boletos: boletos, exacto: exacto, estimado: estimado) }
        }
        .ignoresSafeArea(edges: .top)
        .background(p.fondo)
        .toolbar(.hidden, for: .navigationBar)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !ancho.doble { barraZona(abierta: abierta, boletos: boletos, exacto: exacto, estimado: estimado) }
        }
    }

    @ViewBuilder private var pantallaLista: some View {
        let pr = modelo.presentacionCompra
        let conCodigo = modelo.carga.ventaConCodigo
        let abierta = modelo.carga.ventaAbierta || conCodigo
        let evento = modelo.carga.evento
        let disponibles = evento?.ofertas.filter(\.disponible) ?? []
        let unica = disponibles.count == 1 && zonas.isEmpty ? disponibles.first : nil
        let sel = seleccionActual(unica)
        let exacto = modelo.totalExacto(sel)
        let estimado = (evento?.ofertas ?? []).reduce(0.0) { $0 + $1.precio * Double(sel[$1.id] ?? 0) }
        let boletos = sel.values.reduce(0, +)

        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                TituloPantalla("Comprar", subtitulo: [pr.titulo, pr.fechas].compactMap { $0 }.joined(separator: " · "))

                switch modelo.carga {
                case .cargando:
                    RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).fill(p.superficie2)
                        .frame(height: 320)
                        .accessibilityLabel("Cargando boletos")
                case let .error(mensaje, sinRed):
                    VStack(alignment: .leading, spacing: Medida.m) {
                        FranjaInfo(icono: sinRed ? "wifi.slash" : "exclamationmark.triangle",
                                   titulo: sinRed ? "Sin conexión" : "No pudimos cargar los boletos",
                                   detalle: mensaje)
                        BotonTonal(texto: "Reintentar", icono: "arrow.clockwise") { Task { await modelo.recargar() } }
                    }
                case let .listo(evento, _):
                    if conCodigo {
                        // Preventa con código: el código es el primer paso.
                        SeccionCodigo(evento: evento, seleccion: sel, preventa: true)
                    }
                    if !abierta {
                        // La fecha real de apertura que manda la API; el texto de la build solo si no viene.
                        VStack(alignment: .leading, spacing: 0) {
                            FranjaInfo(icono: "clock",
                                       titulo: evento.salesStartAt.map(Formato.aperturaVenta) ?? pr.aperturaTexto ?? "La venta aún no abre",
                                       detalle: pr.ventaCerradaTexto)
                            // El calendario queda como respaldo del aviso (el primario «Avisarme» está en la barra).
                            BotonTexto(texto: "Agregar al calendario", icono: "calendar.badge.plus") { agendar = true }
                                .padding(.leading, -Medida.m + Medida.xs)
                        }
                    }
                    if let unica {
                        TarjetaBoleto(oferta: unica, cantidad: $cantidad, abierta: abierta, beneficios: pr.beneficios,
                                      etiqueta: pr.etiquetaOferta, maximo: min(unica.maximo, evento.maximoPorCompra))
                    } else if !evento.ofertas.isEmpty, !disponibles.isEmpty {
                        TarjetaOfertas(evento: evento, seleccion: $seleccion, abierta: abierta, beneficios: pr.beneficios)
                    } else {
                        FranjaInfo(icono: "ticket", titulo: "Sin accesos disponibles por ahora",
                                   detalle: "Vuelve en un rato: se liberan accesos de compras que no se pagaron.")
                    }
                    // El código de promoción se escribe al pagar (paso «Pagar»); aquí solo el desglose si ya hay total.
                    if let exacto, exacto.tieneDesglose {
                        ResumenTotal(total: exacto, cantidad: boletos)
                    }
                }

                Grupo {
                    FilaGrupo(icono: "checkmark.shield", titulo: "Boletos oficiales", detalle: pr.avisoExclusividad)
                    DivisorFila()
                    FilaGrupo(icono: "lock", titulo: "Pago seguro", detalle: "Con tarjeta, en la página de cobro segura del evento.")
                }
                .padding(.top, Medida.s)
            }
            .padding(.horizontal, Medida.margen)
            .padding(.bottom, Medida.xl)
            .columna(760)
        }
        .background(p.fondo)
        .toolbar(apilado ? .visible : .hidden, for: .navigationBar)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            barra(abierta: abierta, boletos: boletos, exacto: exacto, estimado: estimado)
        }
    }

    /// Cupo de cada oferta: al cambiar (sondeo de 15 s) se repintan las zonas.
    private var cupos: [Int] { (modelo.carga.evento?.ofertas ?? []).compactMap(\.remainingQuantity) }

    private func conTareas<V: View>(_ vista: V, sel: Seleccion, boletos: Int) -> some View {
        let evento = modelo.carga.evento
        let claveTotal: String = Modelo.claveTotal(sel) + modelo.sufijoPromo
        let idSondeo: String = zonas.isEmpty ? "" : (evento?.id ?? "")
        return vista
        // Total real al cambiar la selección: freno de 300 ms; `.task(id:)` cancela el cálculo anterior.
        .task(id: claveTotal) {
            guard boletos > 0 else { return }
            try? await Task.sleep(for: .milliseconds(300))
            guard !Task.isCancelled else { return }
            await modelo.calcularTotal(sel)
        }
        .task(id: evento?.id) { await modelo.cargarCampos() }
        // Mapa de zonas (`saleMode = map`): sin zonas ligadas a boletos, la lista de ofertas de siempre.
        .task(id: evento?.id) { await cargarPlano(evento) }
        // Disponibilidad del mapa: las ofertas del evento cada 15 s mientras se ve el plano.
        .task(id: idSondeo) {
            guard !zonas.isEmpty else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(15))
                guard !Task.isCancelled else { return }
                await modelo.refrescarOfertas()
            }
        }
        .onChange(of: cupos) { _, _ in
            if let plano, let e = modelo.carga.evento { zonas = plano.zonas(ofertas: e.ofertas) }
        }
        #if DEBUG
        // Captura `comprar-pagar`: dos boletos de la primera zona con apartado de muestra y Pagar abierto.
        .task(id: zonas.count) { await demoPagar() }
        #endif
    }

    #if DEBUG
    private func demoPagar() async {
        guard modelo.demoCliente, UserDefaults.standard.string(forKey: "pantalla") == "comprar-pagar",
              !hojaDatos, let z = zonas.first(where: { !$0.agotada }) else { return }
        let sel: Seleccion = [z.ofertaId: 2]
        seleccion = sel
        await modelo.calcularTotal(sel)
        _ = await modelo.apartarSeleccion(sel)
        hojaDatos = true
    }
    #endif

    private func conCambios<V: View>(_ vista: V) -> some View {
        let evento = modelo.carga.evento
        return vista
        .onChange(of: modelo.compra) { _, nueva in
            if case let .enPago(_, url) = nueva {
                hojaDatos = false
                // Deja cerrar la hoja de datos antes de presentar Safari.
                Task {
                    try? await Task.sleep(for: .milliseconds(450))
                    pago = url
                }
            }
        }
        // Otro evento en compra: la selección empieza de cero.
        .onChange(of: evento?.id) { _, _ in
            seleccion = [:]
            cantidad = 1
            modelo.reiniciarCodigos()
            Task { await modelo.soltarApartado() }
        }
        // La API pidió fila (o el pase venció) al apartar: se cierra la hoja de datos y se abre la fila.
        .onChange(of: modelo.filaPendiente) { _, pendiente in
            guard pendiente else { return }
            modelo.filaPendiente = false
            hojaDatos = false
            Task {
                try? await Task.sleep(for: .milliseconds(450))
                await modelo.entrarFila()
            }
        }
        // Admitido en la fila (o el evento no la tenía): vuelve con la hoja de datos abierta.
        .onChange(of: modelo.pedirDatos) { _, pedir in
            guard pedir else { return }
            modelo.pedirDatos = false
            Task {
                try? await Task.sleep(for: .milliseconds(450))
                abrirDatos()
            }
        }
    }

    private func conHojas<V: View>(_ vista: V, sel: Seleccion) -> some View {
        @Bindable var m = modelo
        let pr = modelo.presentacionCompra
        let evento = modelo.carga.evento
        return vista
        // Pagar es una pantalla completa (no una hoja a media altura): resumen, datos, método y la barra del pago.
        .fullScreenCover(isPresented: $hojaDatos, onDismiss: {
            // Salió de la compra sin pagar: los boletos apartados se liberan.
            Task { await modelo.soltarApartado() }
        }) {
            if let evento {
                HojaDatos(seleccion: sel, evento: evento)
                    .environment(\.paleta, p)
            }
        }
        .sheet(isPresented: $agendar) {
            AgendarEvento(titulo: "Abre la venta: \(pr.titulo)", inicio: modelo.aperturaVenta,
                          enlace: Api(host: modelo.hostCompra).web.appendingPathComponent("boletos")).ignoresSafeArea()
        }
        .sheet(item: Binding(get: { pago.map(UrlId.init) }, set: { pago = $0?.url }), onDismiss: {
            if case let .enPago(id, _) = modelo.compra { Task { await modelo.revisar(id) } }
        }) { item in
            SafariVista(url: item.url).ignoresSafeArea()
        }
        .fullScreenCover(isPresented: $m.filaVisible) {
            FilaVirtual().environment(\.paleta, p)
        }
        .confirmationDialog("¿Dejar de avisarte?", isPresented: $dejarAviso, titleVisibility: .visible) {
            Button("Dejar de avisarme", role: .destructive) { modelo.desactivarAviso() }
        } message: {
            Text("Ya no recibirás los avisos de la apertura de la venta.")
        }
        .sheet(isPresented: Binding(get: { modelo.compra.muestraResultado }, set: { if !$0 { modelo.terminarCompraSiSePuede() } })) {
            ResultadoCompra()
                .presentationDetents([.medium])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
    }

    /// Lo que se va a comprar: la oferta única con su cantidad, o lo elegido por oferta.
    private func seleccionActual(_ unica: Oferta?) -> Seleccion {
        if let unica { return [unica.id: cantidad] }
        return seleccion.filter { $0.value > 0 }
    }

    /// La selección de ahora, fuera de `body` (al pagar y al volver de la fila).
    private var seleccionVigente: Seleccion {
        let disponibles = modelo.carga.evento?.ofertas.filter(\.disponible) ?? []
        return seleccionActual(disponibles.count == 1 && zonas.isEmpty ? disponibles.first : nil)
    }

    /// «Pagar»: con la fila encendida y sin pase, primero a la fila; si no, aparta y abre la hoja de datos.
    private func pagar(_ elegida: Seleccion? = nil) {
        if modelo.debeFormarse {
            Task { await modelo.entrarFila() }
        } else {
            abrirDatos(elegida)
        }
    }

    /// Aparta la selección (el reloj de 15 min empieza aquí) y abre la hoja de datos.
    private func abrirDatos(_ elegida: Seleccion? = nil) {
        guard !apartando else { return }
        let sel = elegida ?? seleccionVigente
        guard !sel.isEmpty else { return }
        apartando = true
        Task {
            let resultado = await modelo.apartarSeleccion(sel)
            apartando = false
            switch resultado {
            case .listo: hojaDatos = true
            case .fila, .codigo: break
            case let .error(mensaje): modelo.compra = .fallo(mensaje)
            }
        }
    }

    /// Lee el mapa del evento si vende por zonas. Cualquier falla deja la lista de ofertas.
    private func cargarPlano(_ evento: Evento?) async {
        guard let evento, evento.porMapa else {
            plano = nil
            zonas = []
            modelo.ofertasSentadas = []
            modelo.butacas = [:]
            return
        }
        guard let leido = await modelo.planoZonas(evento) else { return }
        let orientado = leido.orientado()
        plano = orientado
        zonas = orientado.zonas(ofertas: evento.ofertas)
        modelo.ofertasSentadas = Set(zonas.filter(\.sentada).map(\.ofertaId))
    }

    /// «Avisarme»: pide permiso de notificaciones en contexto. Si lo niega, aviso y el calendario como respaldo.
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

    /// Barra fija: total en mono a la izquierda, primario a la derecha.
    private func barra(abierta: Bool, boletos: Int, exacto: TotalCarrito?, estimado: Double) -> some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.m))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.l))
        // Total exacto de la API; mientras carga, una raya; sin red y sin cálculo previo, el subtotal a precio de lista.
        let cifra = exacto.map { Formato.pesos($0.total.valor) } ?? (modelo.totalCargando ? "—" : Formato.pesos(estimado))
        let etiqueta = exacto != nil || modelo.totalCargando ? "Total" : "Subtotal"
        let lecturaTotal: String = cifra == "—" ? "Calculando el total" : "\(etiqueta): \(cifra)"
        return pila {
            // Sin precios cargados (sin señal) no se enseña un «$0» que no dice nada: solo el botón.
            if abierta || exacto != nil || modelo.totalCargando || estimado > 0 { VStack(alignment: .leading, spacing: 0) {
                Text(etiqueta).font(Tipo.nota()).foregroundStyle(p.apagado)
                Text(cifra).font(Tipo.dato(22, relativeTo: .title3)).foregroundStyle(p.texto)
                    .contentTransition(.numericText())
                    .lineLimit(1).minimumScaleFactor(0.7)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(lecturaTotal) }
            if !letra.isAccessibilitySize { Spacer(minLength: 0) }
            if abierta, boletos > 0, modelo.carga.ventaConCodigo, modelo.codigoPreventa.trimmingCharacters(in: .whitespaces).isEmpty {
                BotonPrimario(texto: "Escribe tu código", habilitado: false, completo: letra.isAccessibilitySize) {}
            } else if abierta, boletos > 0 {
                BotonPrimario(texto: exacto.map { "Pagar \(Formato.pesos($0.total.valor))" } ?? "Pagar",
                              cargando: apartando, completo: letra.isAccessibilitySize) { pagar() }
            } else if abierta {
                BotonPrimario(texto: "Elige tus boletos", habilitado: false, completo: letra.isAccessibilitySize) {}
            } else if modelo.avisoActivo {
                BotonTonal(texto: "Te avisaremos", icono: "bell.fill", completo: letra.isAccessibilitySize) { dejarAviso = true }
                    .accessibilityLabel("Te avisaremos cuando abra la venta, \(Avisos.fechaCorta(modelo.aperturaVenta))")
                    .accessibilityHint("Toca para dejar de recibir el aviso")
            } else {
                BotonPrimario(texto: "Avisarme", icono: "bell", completo: letra.isAccessibilitySize) { avisar() }
                    .accessibilityHint("Te mandamos una notificación cuando abra la venta")
            }
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity)
        // Barra fija del mismo fondo que la pantalla y la franja de la barra de pestañas: una sola pieza de abajo,
        // separada del contenido por un filo (antes material gris + fondo negro: dos bandas encimadas en oscuro).
        .background(p.fondo)
        .overlay(alignment: .top) { Rectangle().fill(p.linea).frame(height: 0.5) }
        // Es una barra: con letra 2.0 se comía un tercio de la pantalla. Crece hasta accessibility1.
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    /// Barra fija del paso «Zona»: la zona elegida y su total a la izquierda; a la derecha, el paso que sigue:
    /// «Elegir lugares» (zona numerada sin lugares), «Continuar» (a Pagar) o, con la venta cerrada, «Avisarme».
    private func barraZona(abierta: Bool, boletos: Int, exacto: TotalCarrito?, estimado: Double) -> some View {
        let sel = seleccionActual(nil)
        let zona: ZonaVenta? = zonas.first { (sel[$0.ofertaId] ?? 0) > 0 }
        let faltanLugares: Bool = zona.map { $0.sentada && modelo.butacasDe(sel)[$0.ofertaId] == nil } ?? false
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.m))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.l))
        let cifra: String = exacto.map { Formato.pesos($0.total.valor) } ?? (modelo.totalCargando ? "—" : Formato.pesos(estimado))
        let cuantos: String = boletos == 1 ? "1 boleto" : "\(boletos) boletos"
        let nombreZona: String = zona?.nombre ?? ""
        let lecturaTotal: String = cifra == "—" ? "Calculando el total" : "\(nombreZona), \(cuantos), total \(cifra)"
        return pila {
            if zona != nil, boletos > 0 {
                VStack(alignment: .leading, spacing: 0) {
                    Text("\(nombreZona) · \(cuantos)").font(Tipo.nota()).foregroundStyle(p.apagado).lineLimit(1)
                    Text(cifra).font(Tipo.dato(22, relativeTo: .title3)).foregroundStyle(p.texto)
                        .contentTransition(.numericText())
                        .lineLimit(1).minimumScaleFactor(0.7)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(lecturaTotal)
            }
            if !letra.isAccessibilitySize { Spacer(minLength: 0) }
            if !abierta {
                if modelo.avisoActivo {
                    BotonTonal(texto: "Te avisaremos", icono: "bell.fill", completo: letra.isAccessibilitySize) { dejarAviso = true }
                        .accessibilityLabel("Te avisaremos cuando abra la venta, \(Avisos.fechaCorta(modelo.aperturaVenta))")
                        .accessibilityHint("Toca para dejar de recibir el aviso")
                } else {
                    BotonPrimario(texto: "Avisarme", icono: "bell", completo: letra.isAccessibilitySize) { avisar() }
                        .accessibilityHint("Te mandamos una notificación cuando abra la venta")
                }
            } else if boletos > 0, modelo.carga.ventaConCodigo, modelo.codigoPreventa.trimmingCharacters(in: .whitespaces).isEmpty {
                BotonPrimario(texto: "Escribe tu código", habilitado: false, completo: letra.isAccessibilitySize) {}
            } else if boletos == 0 {
                BotonPrimario(texto: "Elige una zona", habilitado: false, completo: letra.isAccessibilitySize) {}
            } else if faltanLugares, let zona {
                BotonPrimario(texto: "Elegir lugares", completo: letra.isAccessibilitySize) { zonaLugares = zona }
            } else {
                BotonPrimario(texto: "Continuar", cargando: apartando, completo: letra.isAccessibilitySize) { pagar() }
            }
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity)
        .background(p.fondo)
        .overlay(alignment: .top) { Rectangle().fill(p.linea).frame(height: 0.5) }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

/// Varias ofertas (ronda 9 §1.6): una fila por oferta con su precio y un selector de 48, agotadas al final, y el tope
/// de boletos por compra.
private struct TarjetaOfertas: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let evento: Evento
    @Binding var seleccion: Seleccion
    let abierta: Bool
    let beneficios: [String]

    private var total: Int { seleccion.values.reduce(0, +) }
    private var tope: Int { evento.maximoPorCompra }

    var body: some View {
        let ordenadas = evento.ofertas.filter(\.disponible) + evento.ofertas.filter { !$0.disponible }
        VStack(alignment: .leading, spacing: Medida.m) {
            if !beneficios.isEmpty {
                VStack(alignment: .leading, spacing: Medida.s) {
                    ForEach(beneficios, id: \.self) { b in
                        HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                            Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(p.texto)
                                .accessibilityHidden(true)
                            Text(b).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                        }
                    }
                }
                .padding(.bottom, Medida.xs)
            }
            Grupo(titulo: "Elige tus boletos", pie: "Máximo \(tope) boletos por compra.") {
                ForEach(Array(ordenadas.enumerated()), id: \.element.id) { i, o in
                    if i > 0 { DivisorFila(sangria: Medida.l) }
                    FilaOferta(oferta: o, cantidad: seleccion[o.id] ?? 0,
                               maximo: min(o.maximo, o.remainingQuantity ?? Int.max, (seleccion[o.id] ?? 0) + tope - total),
                               cambiar: { n in withAnimation(Movimiento.corto(quieto)) { seleccion[o.id] = n } })
                }
            }
            if !abierta {
                Text("Arma tu compra desde hoy; el pago se habilita al abrir la venta.")
                    .font(Tipo.nota()).foregroundStyle(p.apagado)
            }
        }
        .sensoryFeedback(.selection, trigger: total)
    }
}

/// Fila de una oferta: nombre, descripción, precio en mono y − n +. Agotada: tachada y sin selector.
private struct FilaOferta: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let oferta: Oferta
    let cantidad: Int
    let maximo: Int
    let cambiar: (Int) -> Void

    var body: some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.s))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.m))
        pila {
            VStack(alignment: .leading, spacing: 2) {
                Text(oferta.name).font(Tipo.fila()).foregroundStyle(oferta.disponible ? p.texto : p.apagado)
                    .strikethrough(!oferta.disponible, color: p.apagado)
                if let d = oferta.description, !d.isEmpty {
                    Text(d).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2)
                }
                Text(oferta.disponible ? Formato.pesos(oferta.precio) : "Agotado")
                    .font(Tipo.dato(15)).foregroundStyle(oferta.disponible ? p.texto : p.apagado)
            }
            if !letra.isAccessibilitySize { Spacer(minLength: Medida.s) }
            if oferta.disponible {
                HStack(spacing: Medida.s) {
                    paso("minus", activo: cantidad > 0, etiqueta: "Quitar un boleto de \(oferta.name)") { cambiar(cantidad - 1) }
                    Text("\(cantidad)").font(Tipo.dato(20, relativeTo: .title3)).foregroundStyle(p.texto)
                        .frame(minWidth: 28)
                        .contentTransition(.numericText())
                        .accessibilityLabel("\(cantidad) de \(oferta.name)")
                    paso("plus", activo: cantidad < maximo, etiqueta: "Agregar un boleto de \(oferta.name)") { cambiar(cantidad + 1) }
                }
            }
        }
        .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity, minHeight: 64, alignment: .leading)
    }

    private func paso(_ sistema: String, activo: Bool, etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: sistema).font(.system(size: 16, weight: .semibold))
                .foregroundStyle(activo ? p.superficie : p.apagado.opacity(0.6))
                .frame(width: Medida.toque - 4, height: Medida.toque - 4)
                .background(Circle().fill(activo ? p.texto : p.superficie2))
                .frame(width: Medida.toque, height: Medida.toque)
                .contentShape(Circle())
        }
        .buttonStyle(Presionable())
        .disabled(!activo)
        .accessibilityLabel(etiqueta)
    }
}

/// «Resumen»: boletos, cargo por servicio, IVA, descuento y el total (solo si hay algo más que el precio).
private struct ResumenTotal: View {
    @Environment(\.paleta) private var p
    let total: TotalCarrito
    let cantidad: Int

    var body: some View {
        Grupo(titulo: "Resumen") {
            FilaGrupo(titulo: cantidad == 1 ? "Boletos (1)" : "Boletos (\(cantidad))", valor: Formato.pesos(total.subtotal.valor))
            if total.cargos > 0.004 {
                DivisorFila(sangria: Medida.l)
                FilaGrupo(titulo: "Cargo por servicio", valor: Formato.pesos(total.cargos))
            }
            if total.iva > 0.004 {
                DivisorFila(sangria: Medida.l)
                FilaGrupo(titulo: "IVA", valor: Formato.pesos(total.iva))
            }
            if total.descuento > 0.004 {
                DivisorFila(sangria: Medida.l)
                FilaGrupo(titulo: "Descuento", valor: "−" + Formato.pesos(total.descuento))
            }
            DivisorFila(sangria: 0)
            HStack(alignment: .firstTextBaseline) {
                Text("Total").font(Tipo.renglon()).foregroundStyle(p.texto)
                Spacer(minLength: Medida.s)
                Text(Formato.pesos(total.total.valor)).font(Tipo.dato(18, relativeTo: .headline)).foregroundStyle(p.texto)
            }
            .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
            .frame(minHeight: 52)
            .accessibilityElement(children: .combine)
        }
    }
}

private struct UrlId: Identifiable { let url: URL; var id: String { url.absoluteString } }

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

/// El producto: qué es, cuánto cuesta, qué incluye y cuántos quieres.
private struct TarjetaBoleto: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let oferta: Oferta
    @Binding var cantidad: Int
    let abierta: Bool
    let beneficios: [String]
    /// «Acceso general» en la Feria; el tipo de boleto que diga la build o la página del cliente.
    let etiqueta: String
    /// Tope de la compra: el menor entre el de la oferta y el del evento.
    let maximo: Int

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Etiqueta(texto: etiqueta)
            HStack(alignment: .firstTextBaseline, spacing: Medida.s) {
                Text(oferta.name).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                Spacer(minLength: Medida.s)
                Text(Formato.pesos(oferta.precio)).font(Tipo.dato(22, relativeTo: .title2)).foregroundStyle(p.texto)
            }
            .padding(.top, Medida.xs)
            VStack(alignment: .leading, spacing: Medida.s) {
                ForEach(beneficios, id: \.self) { b in
                    HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                        Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(p.exito)
                            .accessibilityHidden(true)
                        Text(b).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                    }
                }
            }
            .padding(.top, Medida.l)

            Rectangle().fill(p.linea).frame(height: 1).padding(.vertical, Medida.l).accessibilityHidden(true)

            HStack(spacing: Medida.m) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Cantidad").font(Tipo.fila()).foregroundStyle(p.texto)
                    Text("Máximo \(maximo) por compra").font(Tipo.nota()).foregroundStyle(p.apagado)
                }
                Spacer(minLength: 0)
                paso("minus", activo: cantidad > 1, etiqueta: "Quitar un acceso") { cantidad -= 1 }
                Text("\(cantidad)").font(Tipo.dato(22, relativeTo: .title2)).foregroundStyle(p.texto)
                    .frame(minWidth: 32)
                    .contentTransition(.numericText())
                    .accessibilityLabel("\(cantidad) accesos")
                paso("plus", activo: cantidad < maximo, etiqueta: "Agregar un acceso") { cantidad += 1 }
            }
            if !abierta {
                Text("Arma tu compra desde hoy; el pago se habilita al abrir la venta.")
                    .font(Tipo.nota()).foregroundStyle(p.apagado).padding(.top, Medida.m)
            }
        }
        .padding(Medida.l)
        .background(p.superficie, in: RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
        .sensoryFeedback(.selection, trigger: cantidad)
    }

    private func paso(_ sistema: String, activo: Bool, etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button {
            withAnimation(Movimiento.corto(quieto)) { accion() }
        } label: {
            Image(systemName: sistema).font(.system(size: 17, weight: .semibold))
                .foregroundStyle(activo ? p.superficie : p.texto.opacity(0.35))
                .frame(width: Medida.toque, height: Medida.toque)
                .background(Circle().fill(activo ? p.texto : p.texto.opacity(0.1)))
                .contentShape(Circle())
        }
        .buttonStyle(Presionable())
        .disabled(!activo)
        .accessibilityLabel(etiqueta)
    }
}

/// Paso «Pagar», a pantalla completa: resumen del evento con foto, datos del comprador y, si el evento los pide, los de
/// cada asistente en el orden de los boletos; código de promoción, desglose con el total exacto y el método de pago.
/// La barra fija de abajo lleva el total y «Pagar». El reloj del apartado solo existe con un apartado real.
private struct HojaDatos: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.dynamicTypeSize) private var letra
    let seleccion: Seleccion
    let evento: Evento
    @State private var nombre = ""
    @State private var correo = ""
    @State private var asistentes: [Asistente] = []
    @State private var intento = false
    /// Golpe háptico a los 2 minutos del vencimiento del apartado.
    @State private var avisoDosMinutos = 0
    @State private var reapartando = false
    @State private var errorReapartar: String?
    @State private var buscandoOtros = false
    @State private var errorOtros: String?

    private var nombreOk: Bool { nombre.trimmingCharacters(in: .whitespaces).count >= 3 }
    private var correoOk: Bool { correo.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }

    /// Ofertas elegidas en el orden del evento (el mismo de `attendees[]`).
    private var lineas: [(oferta: Oferta, cantidad: Int)] {
        evento.ofertas.compactMap { o -> (oferta: Oferta, cantidad: Int)? in
            guard let n = seleccion[o.id], n > 0 else { return nil }
            return (o, n)
        }
    }

    /// «2 × VIP» (o «2 × VIP, 1 × General»): lo que se compra, con los nombres de la API.
    private var resumenBoletos: String {
        lineas.map { "\($0.cantidad) × \($0.oferta.name)" }.joined(separator: ", ")
    }

    /// Una etiqueta por boleto: «Boleto 1 · General».
    private var boletos: [String] {
        let nombres: [String] = lineas.flatMap { l -> [String] in Array(repeating: l.oferta.name, count: l.cantidad) }
        return nombres.enumerated().map { "Boleto \($0.offset + 1) · \($0.element)" }
    }

    private var campos: CamposCompra? {
        guard let c = modelo.campos[evento.id], c.pideDatos else { return nil }
        return c
    }

    private var asistentesOk: Bool {
        guard let campos else { return true }
        return asistentes.allSatisfy { FichaAsistente.completa($0, campos: campos) }
    }

    /// El código de promoción se ofrece con la venta abierta y sin preventa (la preventa pide su código al inicio).
    private var ofreceCodigo: Bool {
        modelo.carga.ventaAbierta && !modelo.carga.ventaConCodigo
    }

    /// Total nuevo que la API calculó al crear la orden, si cambió respecto al mostrado.
    private var totalNuevo: Double? {
        if case let .totalCambio(_, _, total, _, _) = modelo.compra { return total }
        return nil
    }

    private var tituloCambio: String {
        guard let totalNuevo else { return "El total cambió" }
        return "El total cambió a \(Formato.pesos(totalNuevo))"
    }

    private var botonCambio: String {
        guard let totalNuevo else { return "Pagar" }
        return "Pagar \(Formato.pesos(totalNuevo))"
    }

    /// «Al pagar aceptas los **Términos** y el **Aviso de privacidad**.» con sus enlaces.
    private var terminos: AttributedString {
        let web = Api(host: modelo.hostCompra).web
        let md = "Al pagar aceptas los [**Términos**](\(web.appendingPathComponent("terminos").absoluteString)) "
            + "y el [**Aviso de privacidad**](\(web.appendingPathComponent("privacidad").absoluteString))."
        return (try? AttributedString(markdown: md)) ?? AttributedString("Al pagar aceptas los Términos y el Aviso de privacidad.")
    }

    var body: some View {
        VStack(spacing: 0) {
            cabecera
            Group {
                if modelo.apartadoVencido {
                    ApartadoLiberado(cargando: reapartando, error: errorReapartar, reintentar: reapartar)
                } else {
                    formulario
                }
            }
        }
        .background(p.fondo)
        // Reloj del apartado: aviso a 2 min (háptico y lector de pantalla) y, al vencer, «Se liberaron tus boletos».
        .task(id: modelo.apartado?.vence) {
            guard let vence = modelo.apartado?.vence else { return }
            let antesDelAviso = vence.timeIntervalSinceNow - 120
            if antesDelAviso > 0 {
                try? await Task.sleep(for: .seconds(antesDelAviso))
                guard !Task.isCancelled else { return }
                avisoDosMinutos += 1
                UIAccessibility.post(notification: .announcement, argument: "Te quedan 2 minutos")
            }
            let resto = vence.timeIntervalSinceNow
            if resto > 0 { try? await Task.sleep(for: .seconds(resto)) }
            guard !Task.isCancelled, modelo.apartado?.vence == vence, modelo.compra != .apartando else { return }
            modelo.vencerApartado()
        }
        .sensoryFeedback(.warning, trigger: avisoDosMinutos)
    }

    /// Volver, «Pagar» y, con apartado real, su cuenta regresiva. Volver suelta el apartado (lo hace el `onDismiss`).
    private var cabecera: some View {
        HStack(spacing: Medida.s) {
            Button { cerrar() } label: {
                Image(systemName: "chevron.left").font(.system(size: 17, weight: .semibold)).foregroundStyle(p.texto)
                    .frame(width: Medida.toque, height: Medida.toque).contentShape(Rectangle())
            }
            .buttonStyle(Presionable())
            .disabled(modelo.compra == .apartando)
            .accessibilityLabel("Volver")
            VStack(alignment: .leading, spacing: 1) {
                Text("Pagar").font(Tipo.renglon()).foregroundStyle(p.texto).accessibilityAddTraits(.isHeader)
                if modelo.apartado != nil, !modelo.apartadoVencido {
                    Text("Tus boletos están apartados").font(Tipo.nota()).foregroundStyle(p.apagado)
                }
            }
            Spacer(minLength: Medida.s)
            if let apartado = modelo.apartado, !modelo.apartadoVencido {
                ComprarRelojChip(vence: apartado.vence)
            }
        }
        .padding(.horizontal, Medida.s).padding(.vertical, Medida.xs)
        .overlay(alignment: .bottom) { Rectangle().fill(p.linea).frame(height: 0.5) }
    }

    /// «Buscar otros» lugares numerados.
    private func buscarOtros() {
        guard !buscandoOtros else { return }
        buscandoOtros = true
        errorOtros = nil
        Task {
            errorOtros = await modelo.buscarOtrosLugares(seleccion)
            buscandoOtros = false
        }
    }

    /// «Volver a intentarlo»: aparta otra vez la misma selección (los datos escritos se conservan).
    private func reapartar() {
        guard !reapartando else { return }
        reapartando = true
        errorReapartar = nil
        Task {
            let r = await modelo.apartarSeleccion(seleccion)
            reapartando = false
            switch r {
            case .listo, .fila: break
            case let .codigo(m), let .error(m): errorReapartar = m
            }
        }
    }

    private var formulario: some View {
        let exacto = modelo.totalExacto(seleccion)
        return ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                if modelo.apartado == nil, case let .turno(vence) = modelo.fila {
                    TurnoVigente(vence: vence)
                }
                ComprarResumenEvento(evento: evento, boletos: resumenBoletos)
                if let lugares = modelo.apartado?.resumenLugares {
                    TusLugares(resumen: lugares, buscando: buscandoOtros, error: errorOtros, buscarOtros: buscarOtros)
                }
                comprador
                if let campos, asistentes.count == boletos.count {
                    DatosAsistentes(campos: campos, etiquetas: boletos, asistentes: $asistentes, intento: intento)
                        .padding(Medida.l)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .tarjeta()
                }
                if ofreceCodigo {
                    SeccionCodigo(evento: evento, seleccion: seleccion, preventa: false)
                }
                VStack(alignment: .leading, spacing: Medida.m) {
                    Etiqueta(texto: "Resumen").accessibilityAddTraits(.isHeader)
                    desglose(exacto)
                }
                .padding(Medida.l)
                .frame(maxWidth: .infinity, alignment: .leading)
                .tarjeta()
                VStack(alignment: .leading, spacing: Medida.s) {
                    Etiqueta(texto: "Método de pago").padding(.horizontal, Medida.l).accessibilityAddTraits(.isHeader)
                    ComprarMetodoPago()
                }
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.l).padding(.bottom, Medida.xl)
            .columna(760)
        }
        .scrollDismissesKeyboard(.interactively)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .safeAreaInset(edge: .bottom, spacing: 0) { barraPago(exacto) }
        .onAppear(perform: prepararAsistentes)
        .onChange(of: modelo.campos[evento.id]) { _, _ in prepararAsistentes() }
        .alert(tituloCambio, isPresented: Binding(get: { totalNuevo != nil }, set: { _ in })) {
            Button(botonCambio) {
                Task { await modelo.aceptarTotalNuevo() }
            }
            Button("Cancelar", role: .cancel) {
                Task { await modelo.cancelarTotalNuevo() }
            }
        } message: {
            Text("La tienda calculó cargos o impuestos al apartar tus accesos. Si cancelas, se liberan y no se cobra nada.")
        }
    }

    /// «¿A nombre de quién?»: nombre y correo de quien compra.
    private var comprador: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            VStack(alignment: .leading, spacing: Medida.xs) {
                Text("¿A nombre de quién?").font(Tipo.renglon()).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
                Text("Te mandamos los QR a tu correo y quedan en Mis boletos.").font(Tipo.secundario()).foregroundStyle(p.apagado)
            }
            Campo(titulo: "Nombre completo", texto: $nombre, error: intento && !nombreOk ? "Escribe tu nombre" : nil)
                .textContentType(.name).textInputAutocapitalization(.words)
            Campo(titulo: "Correo electrónico", texto: $correo, error: intento && !correoOk ? "Revisa tu correo" : nil)
                .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
        }
        .padding(Medida.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .tarjeta()
    }

    /// Barra fija: total a la izquierda, «Pagar» a la derecha y, debajo del primario, los términos (como piden las
    /// tiendas y la PROFECO en compras).
    private func barraPago(_ exacto: TotalCarrito?) -> some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.m))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.l))
        let cifra: String = exacto.map { Formato.pesos($0.total.valor) } ?? "—"
        return VStack(alignment: .leading, spacing: Medida.s) {
            pila {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Total").font(Tipo.nota()).foregroundStyle(p.apagado)
                    Text(cifra).font(Tipo.dato(22, relativeTo: .title3)).foregroundStyle(p.texto)
                        .contentTransition(.numericText())
                        .lineLimit(1).minimumScaleFactor(0.7)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(cifra == "—" ? "Calculando el total" : "Total: \(cifra)")
                if !letra.isAccessibilitySize { Spacer(minLength: 0) }
                BotonPrimario(texto: "Pagar", cargando: modelo.compra == .apartando, completo: letra.isAccessibilitySize) { pagar() }
            }
            Text(terminos).font(Tipo.nota()).foregroundStyle(p.apagado).tint(p.texto)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(p.fondo)
        .overlay(alignment: .top) { Rectangle().fill(p.linea).frame(height: 0.5) }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    /// Una ficha por boleto, con una respuesta por pregunta. Conserva lo ya escrito si no cambió el número.
    private func prepararAsistentes() {
        guard let campos else { asistentes = []; return }
        let preguntas = (campos.questions ?? []).count
        if asistentes.count == boletos.count, asistentes.allSatisfy({ $0.respuestas.count == preguntas }) { return }
        asistentes = boletos.indices.map { i in
            var a = i < asistentes.count ? asistentes[i] : Asistente()
            a.respuestas = Array((a.respuestas + Array(repeating: "", count: preguntas)).prefix(preguntas))
            return a
        }
    }

    private func pagar() {
        intento = true
        guard nombreOk && correoOk && asistentesOk else { return }
        // Si no lo pidió, el nombre del asistente es el del comprador (así lo hace la web).
        let lista = campos == nil ? [] : asistentes
        Task { await modelo.comprar(seleccion: seleccion, nombre: nombre, correo: correo, asistentes: lista) }
    }

    @ViewBuilder
    private func desglose(_ exacto: TotalCarrito?) -> some View {
        VStack(spacing: Medida.s) {
            let ls = lineas
            ForEach(ls.indices, id: \.self) { i in
                linea("\(ls[i].cantidad) × \(ls[i].oferta.name)", ls[i].oferta.precio * Double(ls[i].cantidad))
            }
            if let exacto, exacto.tieneDesglose || lineas.count > 1 {
                if exacto.cargos > 0.004 { linea("Cargo por servicio", exacto.cargos) }
                if exacto.iva > 0.004 { linea("IVA", exacto.iva) }
                if exacto.descuento > 0.004 { linea("Descuento", -exacto.descuento) }
                Rectangle().fill(p.linea).frame(height: 0.5).accessibilityHidden(true)
                linea("Total", exacto.total.valor, fuerte: true)
            }
        }
    }

    private func linea(_ titulo: String, _ monto: Double, fuerte: Bool = false) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(titulo).font(fuerte ? Tipo.renglon() : Tipo.cuerpo()).foregroundStyle(p.texto)
            Spacer(minLength: Medida.s)
            Text(Formato.pesos(monto)).font(Tipo.dato(fuerte ? 18 : 15, relativeTo: fuerte ? .headline : .subheadline))
                .foregroundStyle(fuerte ? p.texto : p.apagado)
        }
        .accessibilityElement(children: .combine)
    }
}

/// Datos por boleto que pide el evento: nombre, identificación y preguntas, en una ficha por boleto.
private struct DatosAsistentes: View {
    @Environment(\.paleta) private var p
    let campos: CamposCompra
    let etiquetas: [String]
    @Binding var asistentes: [Asistente]
    let intento: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.l) {
            VStack(alignment: .leading, spacing: Medida.xs) {
                Text("Datos de cada boleto").font(Tipo.renglon()).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
                Text("El organizador los pide para validar cada acceso.")
                    .font(Tipo.secundario()).foregroundStyle(p.apagado)
            }
            ForEach(asistentes.indices, id: \.self) { i in
                FichaAsistente(titulo: i < etiquetas.count ? etiquetas[i] : "Boleto \(i + 1)",
                               campos: campos, asistente: $asistentes[i], intento: intento)
            }
        }
    }
}

private struct FichaAsistente: View {
    @Environment(\.paleta) private var p
    let titulo: String
    let campos: CamposCompra
    @Binding var asistente: Asistente
    let intento: Bool

    static func completa(_ a: Asistente, campos: CamposCompra) -> Bool {
        if campos.holderName == true, a.nombre.trimmingCharacters(in: .whitespaces).count < 3 { return false }
        if campos.holderId == true, a.identificacion.trimmingCharacters(in: .whitespaces).count < 4 { return false }
        for (i, q) in (campos.questions ?? []).enumerated() where q.required == true {
            if i >= a.respuestas.count || a.respuestas[i].trimmingCharacters(in: .whitespaces).isEmpty { return false }
        }
        return true
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            Etiqueta(texto: titulo, color: p.apagado)
            if campos.holderName == true {
                Campo(titulo: "Nombre del asistente", texto: limite(\.nombre, 120),
                      error: intento && asistente.nombre.trimmingCharacters(in: .whitespaces).count < 3 ? "Escribe su nombre" : nil)
                    .textContentType(.name).textInputAutocapitalization(.words)
            }
            if campos.holderId == true {
                Campo(titulo: "Identificación (INE, pasaporte)", texto: limite(\.identificacion, 30),
                      error: intento && asistente.identificacion.trimmingCharacters(in: .whitespaces).count < 4 ? "Revisa la identificación" : nil)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled()
            }
            ForEach(Array((campos.questions ?? []).enumerated()), id: \.offset) { i, q in
                Campo(titulo: q.required == true ? q.label : "\(q.label) (opcional)", texto: respuesta(i),
                      error: intento && q.required == true && vacia(i) ? "Responde esta pregunta" : nil)
            }
        }
        .padding(Medida.l)
        .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.fondo))
    }

    private func vacia(_ i: Int) -> Bool {
        i >= asistente.respuestas.count || asistente.respuestas[i].trimmingCharacters(in: .whitespaces).isEmpty
    }

    private func limite(_ campo: WritableKeyPath<Asistente, String>, _ maximo: Int) -> Binding<String> {
        Binding(get: { asistente[keyPath: campo] },
                set: { asistente[keyPath: campo] = String($0.prefix(maximo)) })
    }

    private func respuesta(_ i: Int) -> Binding<String> {
        Binding(get: { i < asistente.respuestas.count ? asistente.respuestas[i] : "" },
                set: { nuevo in
                    guard i < asistente.respuestas.count else { return }
                    asistente.respuestas[i] = String(nuevo.prefix(200))
                })
    }
}

/// «Es tu turno · Tienes 9:41 para apartar» arriba de la hoja de datos mientras dura el pase de la fila.
private struct TurnoVigente: View {
    @Environment(\.paleta) private var p
    let vence: Date

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let faltan = Int(vence.timeIntervalSince(ctx.date).rounded(.down))
            HStack(spacing: Medida.s) {
                Image(systemName: faltan > 0 ? "checkmark.circle.fill" : "clock.badge.xmark")
                    .foregroundStyle(faltan > 0 ? p.exito : p.aviso)
                    .accessibilityHidden(true)
                Text(faltan > 0 ? "Es tu turno · Tienes" : "Tu turno venció")
                    .font(Tipo.nota()).foregroundStyle(p.texto)
                if faltan > 0 {
                    Text(Formato.minutosSegundos(faltan)).font(Tipo.dato(14, relativeTo: .footnote)).foregroundStyle(p.texto)
                        .monospacedDigit()
                    Text("para apartar").font(Tipo.nota()).foregroundStyle(p.texto)
                }
            }
            .padding(.horizontal, Medida.m).padding(.vertical, Medida.s)
            .background(Capsule().fill(p.superficie2))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(faltan > 0
                ? String(localized: "Es tu turno. Tienes \(faltan / 60) minutos y \(faltan % 60) segundos para apartar.")
                : String(localized: "Tu turno venció. Al pagar te volvemos a formar."))
        }
    }
}

struct Campo: View {
    @Environment(\.paleta) private var p
    let titulo: String
    @Binding var texto: String
    let error: String?
    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            TextField(titulo, text: $texto)
                .font(Tipo.cuerpo()).foregroundStyle(p.texto)
                .padding(.horizontal, Medida.l).frame(minHeight: Medida.boton)
                .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.fondo))
                .overlay {
                    if error != nil {
                        RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).strokeBorder(p.error, lineWidth: 1.5)
                    }
                }
            if let error { Text(error).font(Tipo.nota()).foregroundStyle(p.error) }
        }
    }
}

private struct ResultadoCompra: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    private var datos: (icono: String, color: Color, titulo: String, texto: String) {
        switch modelo.compra {
        case .revisando: return ("hourglass", p.texto, "Confirmando tu pago", "Esto toma unos segundos. No cierres la app.")
        case .pendiente: return ("clock", p.aviso, "Pago en revisión", "El banco aún no confirma. Tu boleto aparecerá en Mis boletos en cuanto se acredite.")
        case .lista: return ("checkmark.circle.fill", p.exito, "¡Listo, ya tienes tus boletos!", "Tu QR dinámico quedó guardado y funciona sin señal.")
        case let .fallo(m): return ("exclamationmark.circle", p.error, "No se completó la compra", m)
        default: return ("ticket", p.texto, "", "")
        }
    }

    private var lista: Bool { if case .lista = modelo.compra { return true }; return false }

    var body: some View {
        VStack(spacing: 0) {
            Image(systemName: datos.icono).font(.system(size: 30, weight: .semibold)).foregroundStyle(datos.color)
                .frame(width: 64, height: 64).background(Circle().fill(p.superficie2))
                .accessibilityHidden(true)
            Text(datos.titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .multilineTextAlignment(.center).padding(.top, Medida.l)
            Text(datos.texto).font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.center).padding(.top, Medida.s)
            if case .revisando = modelo.compra {
                ProgressView().padding(.top, Medida.xl)
            } else {
                BotonPrimario(texto: {
                    switch modelo.compra {
                    case .lista: "Ver mis boletos"
                    case .pendiente: "Revisar de nuevo"
                    default: "Entendido"
                    }
                }()) {
                    switch modelo.compra {
                    case let .lista(id):
                        modelo.compra = .quieta
                        modelo.pestana = .cartera
                        modelo.boletoAbierto = id
                    case let .pendiente(id):
                        Task { await modelo.revisar(id) }
                    default:
                        modelo.compra = .quieta
                    }
                }
                .padding(.top, Medida.xl)
            }
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.xl)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(p.superficie)
        .sensoryFeedback(.success, trigger: lista)
    }
}
