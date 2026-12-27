import SwiftUI

/// Los lugares numerados de un evento (apilada desde su pantalla) o, en una app de un solo evento, la pestaña Comprar con
/// sus boletos. En los dos casos «Continuar» aparta y pasa a Pagar.
struct Comprar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.dynamicTypeSize) private var letra
    /// Abierta desde el evento (dentro de la pila del Inicio).
    var apilado = false
    @State private var totalAnterior: Double?
    @State private var listaEspera = false

    var body: some View {
        let flujo = modelo.flujo
        Group {
            if let evento = modelo.carga.evento, let plano = flujo.plano, !flujo.zonas.isEmpty {
                ElegirLugares(evento: evento, plano: plano, zonas: flujo.zonas, totalAnterior: totalAnterior,
                              alAtras: apilado ? { cerrar() } : nil)
            } else if modelo.carga.evento?.porMapa == true, !flujo.planoListo {
                ProgressView().controlSize(.large).frame(maxWidth: .infinity, maxHeight: .infinity)
                    .accessibilityLabel("Cargando los lugares")
            } else {
                lista
            }
        }
        .background(p.fondo.ignoresSafeArea())
        .modifier(MotorCompra(flujo: flujo))
        .onChange(of: modelo.totalExacto(flujo.elegida)?.total.valor) { antes, _ in if let antes { totalAnterior = antes } }
        .task(id: modelo.carga.evento?.id) {
            if !apilado { await modelo.volverAlPrincipal() }
            preparar()
        }
        #if DEBUG
        // Capturas `comprar-pagar` y `comprar-desglose`: Pagar abierto con un apartado de muestra.
        .task(id: flujo.boletos > 0 && flujo.planoListo) { await demoPagar() }
        #endif
    }

    /// Un solo tipo de boleto: ya va uno puesto.
    private func preparar() {
        guard let e = modelo.carga.evento, !e.porMapa, modelo.flujo.boletos == 0 else { return }
        let libres = e.ofertas.filter(\.disponible)
        if libres.count == 1, let unica = libres.first, modelo.carga.seVende || modelo.totalDemo { modelo.flujo.seleccion = [unica.id: 1] }
    }

    #if DEBUG
    private func demoPagar() async {
        let pantalla = UserDefaults.standard.string(forKey: "pantalla")
        let flujo = modelo.flujo
        guard flujo.boletos > 0, flujo.planoListo, !flujo.pagando, (modelo.demoCliente && pantalla == "comprar-pagar") || modelo.totalDemo else { return }
        if modelo.cuenta == nil {
            modelo.cuentaDemo = true
            modelo.cuenta = Sesion(correo: "ana@ejemplo.com", nombre: "Ana Prueba", refresh: "demo", verificada: true, conClave: true)
        }
        await modelo.calcularTotal(flujo.elegida)
        _ = await modelo.apartarSeleccion(flujo.elegida)
        flujo.pagando = true
    }
    #endif

    // MARK: Pestaña Comprar

    private var lista: some View {
        let pr = modelo.presentacionCompra
        return ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                if !apilado { TituloPantalla("Comprar") }
                queEvento(pr)
                contenido(pr)
            }
            .padding(.horizontal, Medida.margen).padding(.bottom, Medida.xl)
            .columna(760)
        }
        .toolbar(apilado ? .visible : .hidden, for: .navigationBar)
        .safeAreaInset(edge: .bottom, spacing: 0) { if let e = modelo.carga.evento { barra(e) } }
        .sheet(isPresented: $listaEspera) {
            if let e = modelo.carga.evento {
                HojaListaEspera(evento: e, host: modelo.hostCompra)
                    .presentationDetents([.medium, .large]).presentationDragIndicator(.visible)
                    .environment(\.paleta, p)
            }
        }
    }

    /// Qué evento se compra: su foto, cuándo es y dónde.
    private func queEvento(_ pr: Presentacion) -> some View {
        HStack(alignment: .center, spacing: Medida.l) {
            if !letra.isAccessibilitySize {
                Color.clear.frame(width: 96, height: 96)
                    .overlay { ImagenCliente(ref: pr.portada, nombre: pr.titulo) }
                    .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(pr.titulo).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(3)
                if let fechas = pr.fechas, !fechas.isEmpty { Text(fechas).font(Tipo.secundario()).foregroundStyle(p.apagado) }
                if let lugar = pr.sede ?? pr.lugarCorto, !lugar.isEmpty {
                    Text(lugar).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2)
                }
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func contenido(_ pr: Presentacion) -> some View {
        switch modelo.carga {
        case .cargando:
            VStack(spacing: Medida.m) {
                ForEach(0..<2, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.superficie2).frame(height: 64)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Cargando boletos")
        case let .error(mensaje, sinRed):
            FranjaInfo(icono: sinRed ? "wifi.slash" : "exclamationmark.triangle",
                       titulo: sinRed ? "Sin conexión" : "No pudimos cargar los boletos", detalle: mensaje)
            BotonTonal(texto: "Reintentar", icono: "arrow.clockwise") { Task { await modelo.recargar() } }
        case let .listo(evento, _):
            if evento.pideCodigo { SeccionCodigo(evento: evento, seleccion: modelo.flujo.elegida, preventa: true) }
            if !evento.puedeComprar, !evento.pideCodigo {
                AvisoApertura(evento: evento) { modelo.flujo.agendar = true }
            }
            if evento.ofertas.isEmpty {
                FranjaInfo(icono: "ticket", titulo: "Sin boletos disponibles por ahora",
                           detalle: "Vuelve en un rato: se liberan los de compras que no se pagaron.")
            } else {
                FilasBoletos(evento: evento, abierta: modelo.carga.seVende, alAvisar: { listaEspera = true })
            }
            if !pr.beneficios.isEmpty {
                VStack(alignment: .leading, spacing: Medida.s) {
                    TituloBloque(texto: "Qué incluye")
                    ForEach(pr.beneficios, id: \.self) { b in
                        HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                            Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(p.texto)
                                .accessibilityHidden(true)
                            Text(b).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                        }
                    }
                }
                .padding(.top, Medida.s)
            }
        }
    }

    private func barra(_ e: Evento) -> some View {
        let flujo = modelo.flujo
        let n = flujo.boletos
        var titulo: String?
        var cifra: String?
        var calculando = false
        if n > 0 {
            let c = CifraCompra.de(modelo, flujo.elegida, evento: e, titulo: n == 1 ? "1 boleto, total" : "\(n) boletos, total", anterior: totalAnterior)
            (titulo, cifra, calculando) = (c.titulo, c.cifra, c.calculando)
        } else if !e.agotado, let d = modelo.desde(e) {
            (titulo, cifra) = (d.conCargos ? "Desde, con cargos" : "Desde, más cargos", Formato.pesos(d.monto))
        }
        return BarraCompra(titulo: titulo, cifra: cifra, calculando: calculando) {
            AccionCompra(evento: e, boletos: n, sinBoletos: "Elige tus boletos") { listaEspera = true }
        }
    }
}

/// El botón de la barra según cómo va la venta: continuar, avisar o lista de espera.
struct AccionCompra: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let evento: Evento
    let boletos: Int
    let sinBoletos: String
    let esperar: () -> Void

    var body: some View {
        let completa = letra.isAccessibilitySize
        let flujo = modelo.flujo
        if evento.agotado {
            BotonPrimario(texto: "Avísame si se liberan", completo: completa, accion: esperar)
        } else if modelo.carga.seVende {
            if boletos == 0 {
                BotonPrimario(texto: sinBoletos, habilitado: false, completo: completa) {}
            } else if evento.pideCodigo, modelo.codigoParaApartar(evento) == nil {
                BotonPrimario(texto: "Escribe tu código", habilitado: false, completo: completa) {}
            } else {
                BotonPrimario(texto: "Continuar", cargando: flujo.apartando, completo: completa) { continuarCompra(modelo, flujo) }
            }
        } else if evento.puedeComprar || evento.pideCodigo {
            Text("La venta en línea no está disponible").font(Tipo.fila()).foregroundStyle(p.apagado).multilineTextAlignment(.trailing)
        } else if modelo.avisoActivo {
            BotonTonal(texto: "Te avisaremos", icono: "bell.fill", completo: completa) { flujo.dejarAviso = true }
                .accessibilityLabel("Te avisaremos cuando abra la venta, \(Avisos.fechaCorta(modelo.aperturaVenta))")
                .accessibilityHint("Toca para dejar de recibir el aviso")
        } else {
            BotonPrimario(texto: "Avísame", completo: completa) { avisarApertura(modelo, flujo) }
                .accessibilityHint("Te mandamos una notificación cuando abra la venta")
        }
    }
}

/// La venta aún no abre: la fecha real de apertura que manda la API; el texto de la build solo si no viene.
struct AvisoApertura: View {
    @Environment(Modelo.self) private var modelo
    let evento: Evento
    let agendar: () -> Void

    var body: some View {
        let pr = modelo.presentacionCompra
        VStack(alignment: .leading, spacing: 0) {
            FranjaInfo(icono: "clock",
                       titulo: evento.apertura.map(Formato.aperturaVenta) ?? pr.aperturaTexto ?? "La venta aún no abre",
                       detalle: pr.ventaCerradaTexto)
            // En la misma columna que el texto de la franja.
            BotonEnlace(texto: "Agregar al calendario", accion: agendar).padding(.leading, Medida.l + 24 + Medida.m)
        }
    }
}
