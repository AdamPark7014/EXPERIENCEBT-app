import SwiftUI

// Piezas de Comprar (paso Zona, paso Lugares y paso Pagar). Todas llevan el prefijo `Comprar` para no repetir nombres
// con las piezas compartidas: un tipo repetido rompe el módulo entero.

/// Lo que la escena 3D necesita para dibujarse: la de las zonas y la de «Así se ve desde…».
struct ComprarEscena {
    let crudo: Data
    let ofertas: [Oferta]
    let nombre: String?
    let cartel: String?
}

/// Botón redondo sobre la escena. Sobre el 3D (siempre oscuro) lleva vidrio negro y tinta blanca; sobre el plano usa
/// los colores de la app.
struct ComprarBotonRedondo: View {
    @Environment(\.paleta) private var p
    let simbolo: String
    let etiqueta: String
    var sobrePlano = false
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            Image(systemName: simbolo).font(.system(size: 16, weight: .semibold))
                .foregroundStyle(sobrePlano ? p.texto : Color.white)
                .frame(width: 40, height: 40)
                .background(Circle().fill(sobrePlano ? p.superficie : Color.black.opacity(0.5)))
                .overlay(Circle().strokeBorder(sobrePlano ? p.linea : Color.white.opacity(0.18), lineWidth: 0.5))
                .frame(width: Medida.toque, height: Medida.toque)
                .contentShape(Circle())
        }
        .buttonStyle(Presionable())
        .accessibilityLabel(etiqueta)
    }
}

/// Mosaico de una zona: su ícono 3D (butaca o boleto) y un punto con el color que lleva en el recinto, para ligar la
/// tarjeta con lo que se ve en el mapa.
struct ComprarMosaicoZona: View {
    @Environment(\.paleta) private var p
    let color: String
    let sentada: Bool
    let agotada: Bool
    var lado: CGFloat = 52

    var body: some View {
        ZStack(alignment: .topTrailing) {
            RoundedRectangle(cornerRadius: 14, style: .continuous).fill(p.superficie2)
                .frame(width: lado, height: lado)
                .overlay {
                    Icono3D(modulo: sentada ? "asiento" : "boletos", lado: lado * 0.62).opacity(agotada ? 0.4 : 1)
                }
            Circle().fill(agotada ? p.apagado.opacity(0.4) : Color(hexTexto: color))
                .frame(width: 18, height: 18)
                .overlay(Circle().strokeBorder(p.superficie, lineWidth: 2))
                .offset(x: 4, y: -4)
        }
        .frame(width: lado, height: lado)
        .accessibilityHidden(true)
    }
}

/// Tarjeta de una zona: mosaico, nombre, una línea real, cupo si quedan pocos y precio. La elegida se marca con el
/// acento del cliente y abre ahí mismo la cantidad y, si hay butacas, los lugares.
struct ComprarTarjetaZona: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let zona: ZonaVenta
    let linea: String
    let elegida: Bool
    let cantidad: Int
    let tope: Int
    let butacas: [Butaca]
    let tocar: () -> Void
    let cambiar: (Int) -> Void
    let elegirLugares: (() -> Void)?
    let mejoresLugares: (() -> Void)?

    private var quedanPocos: Int? { zona.quedan.flatMap { !zona.agotada && $0 <= 50 ? $0 : nil } }

    var body: some View {
        let forma = RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous)
        VStack(alignment: .leading, spacing: 0) {
            cabeza
            if elegida, !zona.agotada { detalle }
        }
        .background(forma.fill(p.superficie))
        .overlay(forma.strokeBorder(elegida ? p.acento : p.linea, lineWidth: elegida ? 2.5 : 0.5))
        .opacity(zona.agotada ? 0.7 : 1)
    }

    private var cabeza: some View {
        Button(action: tocar) {
            let pila = letra.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.s))
                : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.m))
            pila {
                ComprarMosaicoZona(color: zona.color, sentada: zona.sentada, agotada: zona.agotada)
                VStack(alignment: .leading, spacing: 2) {
                    Text(zona.nombre).font(Tipo.renglon()).foregroundStyle(zona.agotada ? p.apagado : p.texto)
                        .multilineTextAlignment(.leading)
                    Text(linea).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2)
                        .multilineTextAlignment(.leading)
                    if zona.agotada {
                        Text("Agotado").font(Tipo.nota()).foregroundStyle(p.apagado)
                    } else if let q = quedanPocos {
                        Text(q == 1 ? "Queda 1" : "Quedan \(q)").font(Tipo.nota()).foregroundStyle(p.aviso)
                    }
                }
                if !letra.isAccessibilitySize { Spacer(minLength: Medida.s) }
                VStack(alignment: letra.isAccessibilitySize ? .leading : .trailing, spacing: 0) {
                    Text(Formato.pesos(zona.precio)).font(Tipo.dato(17, relativeTo: .headline))
                        .foregroundStyle(zona.agotada ? p.apagado : p.texto)
                    Text("por boleto").font(Tipo.nota()).foregroundStyle(p.apagado)
                }
            }
            .padding(Medida.m)
            .frame(maxWidth: .infinity, minHeight: 76, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .disabled(zona.agotada)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(lectura)
        .accessibilityAddTraits(elegida ? [.isButton, .isSelected] : .isButton)
    }

    private var detalle: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            Rectangle().fill(p.linea).frame(height: 0.5).accessibilityHidden(true)
            HStack(spacing: 0) {
                Text("Boletos").font(Tipo.cuerpo()).foregroundStyle(p.texto)
                Spacer(minLength: Medida.s)
                paso("minus", "Quitar un boleto de \(zona.nombre)", cantidad > 0) { cambiar(cantidad - 1) }
                Text("\(cantidad)").font(Tipo.seccion()).foregroundStyle(p.texto).frame(minWidth: 44)
                    .contentTransition(.numericText())
                    .accessibilityLabel(cantidad == 1 ? "1 boleto" : "\(cantidad) boletos")
                paso("plus", "Agregar un boleto de \(zona.nombre)", cantidad < tope) { cambiar(cantidad + 1) }
            }
            if zona.sentada {
                Text(butacas.isEmpty ? "Elige tus lugares en el plano o te damos los mejores juntos." : butacas.map(\.nombre).joined(separator: "   "))
                    .font(Tipo.secundario()).foregroundStyle(butacas.isEmpty ? p.apagado : p.texto)
                    .fixedSize(horizontal: false, vertical: true)
                if butacas.isEmpty, let mejoresLugares {
                    BotonTexto(texto: "Asignarme los mejores lugares", icono: "sparkles", accion: mejoresLugares)
                } else if let elegirLugares {
                    BotonTexto(texto: "Cambiar lugares", icono: "chair", accion: elegirLugares)
                }
            }
        }
        .padding(.horizontal, Medida.m).padding(.bottom, Medida.m)
    }

    private func paso(_ sistema: String, _ etiqueta: String, _ activo: Bool, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: sistema).font(.system(size: 17, weight: .semibold))
                .foregroundStyle(activo ? p.texto : p.apagado.opacity(0.5))
                .frame(width: Medida.toque, height: Medida.toque)
                .background(Circle().fill(p.superficie2))
                .contentShape(Circle())
        }
        .buttonStyle(Presionable())
        .disabled(!activo)
        .accessibilityLabel(etiqueta)
    }

    private var lectura: String {
        var t = "\(zona.nombre), \(Formato.pesos(zona.precio)) por boleto"
        if zona.agotada { t += ", agotado" } else if let q = quedanPocos { t += ", quedan \(q)" }
        return t
    }
}

/// «Así se ve desde Fila A · 12»: la escena 3D sentada en la butaca más reciente. El espacio se reserva siempre (con
/// o sin lugar elegido) para que el plano de arriba no cambie de tamaño al tocar. La escena se monta al primer lugar.
struct ComprarVistaDesde: View {
    @Environment(\.paleta) private var p
    let escena: ComprarEscena
    let zona: ZonaVenta
    let asiento: Butaca?
    let alto: CGFloat
    @State private var control = ControlRecinto()
    @State private var montada = false

    var body: some View {
        ZStack {
            Color(hex: 0x0B0B0C)
            if montada {
                Recinto3D(mapa: escena.crudo, ofertas: escena.ofertas, acento: p.marca?.acento ?? "#E6007E",
                          nombre: escena.nombre, cartel: escena.cartel, control: control) { _ in }
                if control.estado == .cargando {
                    VStack(spacing: Medida.s) {
                        ProgressView().tint(.white)
                        Text("Preparando la vista").font(Tipo.nota()).foregroundStyle(.white)
                    }
                }
                if control.estado == .falla {
                    Text("La vista 3D no está disponible en este equipo.").font(Tipo.secundario()).foregroundStyle(.white)
                        .multilineTextAlignment(.center).padding(Medida.l)
                }
            }
            if asiento == nil {
                ZStack {
                    Color(hex: 0x0B0B0C)
                    VStack(spacing: Medida.s) {
                        Icono3D(modulo: "asiento", lado: 34)
                        Text("Elige un lugar para ver cómo se ve desde ahí")
                            .font(Tipo.secundario()).foregroundStyle(Color.white.opacity(0.85)).multilineTextAlignment(.center)
                    }
                    .padding(Medida.l)
                }
            }
        }
        .frame(maxWidth: .infinity).frame(height: alto)
        .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
        .overlay(alignment: .topLeading) {
            if let asiento { PastillaVidrio(texto: "Así se ve desde \(asiento.nombre)").padding(Medida.s) }
        }
        .onAppear { montada = asiento != nil }
        .onChange(of: asiento?.id) { _, nuevo in
            if nuevo != nil { montada = true }
            mirar()
        }
        .onChange(of: control.estado) { _, _ in mirar() }
        .accessibilityHidden(true)
    }

    private func mirar() {
        guard control.estado == .listo, let asiento else { return }
        control.ver(zona.ofertaId, asiento: asiento.mapaId)
    }
}

/// Cuenta regresiva del apartado en la cabecera de Pagar. Solo existe con un apartado real; a 2 minutos o menos pasa
/// al color de aviso.
struct ComprarRelojChip: View {
    @Environment(\.paleta) private var p
    let vence: Date

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let faltan: Int = max(0, Int(vence.timeIntervalSince(ctx.date).rounded(.down)))
            let poco: Bool = faltan <= 120
            HStack(spacing: 6) {
                Image(systemName: poco ? "exclamationmark.circle.fill" : "clock")
                    .foregroundStyle(poco ? p.aviso : p.texto)
                    .accessibilityHidden(true)
                Text(Formato.minutosSegundos(faltan))
                    .font(Tipo.dato(14, relativeTo: .footnote)).foregroundStyle(poco ? p.aviso : p.texto)
                    .monospacedDigit()
            }
            .padding(.horizontal, Medida.m).frame(minHeight: 36)
            .background(Capsule().fill(p.superficie2))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(BarraApartado.lectura(faltan))
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

/// Resumen del evento al pagar: foto, nombre, fecha y sede, y lo que se compra. Solo datos que el evento trae.
struct ComprarResumenEvento: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let evento: Evento
    let boletos: String

    private var fecha: String? { evento.startsAt.map { Formato.rangoFechas($0, evento.endsAt) } }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: Medida.m) {
                if let ref = evento.imagenRef(host: modelo.hostCompra) {
                    ImagenCliente(ref: ref)
                        .frame(width: 72, height: 72)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .accessibilityHidden(true)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(evento.title).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(3)
                        .accessibilityAddTraits(.isHeader)
                    if let fecha { Text(fecha).font(Tipo.secundario()).foregroundStyle(p.apagado) }
                    if let sede = evento.venue?.name, !sede.isEmpty {
                        Text(sede).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2)
                    }
                }
                Spacer(minLength: 0)
            }
            DivisorFila(sangria: 0).padding(.vertical, Medida.m)
            HStack(alignment: .firstTextBaseline) {
                Text("Boletos").font(Tipo.secundario()).foregroundStyle(p.apagado)
                Spacer(minLength: Medida.s)
                Text(boletos).font(Tipo.fila()).foregroundStyle(p.texto).multilineTextAlignment(.trailing)
            }
            .accessibilityElement(children: .combine)
        }
        .padding(Medida.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .tarjeta()
    }
}

/// Único método de pago que existe hoy: la página de cobro segura del evento. Sin Apple Pay ni tarjeta guardada.
struct ComprarMetodoPago: View {
    @Environment(\.paleta) private var p

    var body: some View {
        let forma = RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous)
        HStack(spacing: Medida.m) {
            Icono3D(modulo: "pago", lado: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text("Pagar con tarjeta").font(Tipo.renglon()).foregroundStyle(p.texto)
                Text("Con tarjeta, en la página de cobro segura del evento.").font(Tipo.secundario()).foregroundStyle(p.apagado)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: Medida.s)
            Image(systemName: "checkmark.circle.fill").font(.system(size: 22)).foregroundStyle(p.acento)
                .accessibilityHidden(true)
        }
        .padding(Medida.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(forma.fill(p.superficie))
        .overlay(forma.strokeBorder(p.acento, lineWidth: 2))
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isSelected)
    }
}
