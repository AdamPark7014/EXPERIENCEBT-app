import SwiftUI

/// Los boletos del evento, ahí mismo: nombre, precio con cargos y − n +. Agotado: «Avísame». Con mapa, tocar una zona abre
/// sus lugares.
struct FilasBoletos: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let evento: Evento
    /// La venta está abierta: se puede sumar.
    let abierta: Bool
    /// Con mapa: abre los lugares de esa zona.
    var alLugares: ((String) -> Void)?
    /// «Avísame» de una zona agotada (lista de espera).
    var alAvisar: (() -> Void)?

    var body: some View {
        let flujo = modelo.flujo
        let ordenadas = evento.ofertas.filter(\.disponible) + evento.ofertas.filter { !$0.disponible }
        let total = flujo.boletos
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(ordenadas.enumerated()), id: \.element.id) { i, o in
                if i > 0 { Raya() }
                let n = flujo.seleccion[o.id] ?? 0
                FilaBoleto(oferta: o, precio: modelo.textoPrecio(o), cantidad: n,
                           maximo: min(o.maximo, o.remainingQuantity ?? Int.max, n + evento.maximoPorCompra - total), abierta: abierta,
                           cambiar: { nueva in withAnimation(Movimiento.corto(quieto)) { flujo.seleccion[o.id] = nueva } },
                           alLugares: alLugares.map { abrir in { abrir(o.id) } }, alAvisar: alAvisar)
            }
            if abierta, alLugares == nil, total >= evento.maximoPorCompra {
                Text("Máximo \(evento.maximoPorCompra) boletos por compra.").font(Tipo.nota()).foregroundStyle(p.apagado).padding(.top, Medida.s)
            }
        }
        .sensoryFeedback(.impact(weight: .light), trigger: total)
    }
}

private struct FilaBoleto: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let oferta: Oferta
    let precio: String
    let cantidad: Int
    let maximo: Int
    let abierta: Bool
    let cambiar: (Int) -> Void
    let alLugares: (() -> Void)?
    let alAvisar: (() -> Void)?

    /// «$1,004 con cargos · quedan 40»: el cupo solo si quedan pocos.
    private var detalle: String {
        guard oferta.disponible else { return "Agotado" }
        guard let q = oferta.remainingQuantity, q <= 50 else { return precio }
        return precio + (q == 1 ? " · queda 1" : " · quedan \(q)")
    }

    var body: some View {
        if let alLugares, oferta.disponible {
            Button(action: alLugares) {
                HStack(spacing: Medida.m) {
                    textos
                    Spacer(minLength: Medida.s)
                    FlechaFila()
                }
                .padding(.vertical, Medida.m).frame(minHeight: 68).contentShape(Rectangle())
            }
            .buttonStyle(PresionFila())
            .accessibilityElement(children: .combine)
            .accessibilityHint("Abre los lugares de esta zona")
        } else {
            let pila = letra.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.s))
                : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.m))
            pila {
                textos.accessibilityElement(children: .combine)
                if !letra.isAccessibilitySize { Spacer(minLength: Medida.s) }
                if !oferta.disponible {
                    if let alAvisar { BotonEnlace(texto: "Avísame", accion: alAvisar).accessibilityLabel("Avísame si se liberan boletos de \(oferta.name)") }
                } else if abierta {
                    PasoCantidad(cantidad: cantidad, maximo: maximo, que: oferta.name, cambiar: cambiar)
                }
            }
            .padding(.vertical, Medida.m)
            .frame(maxWidth: .infinity, minHeight: 68, alignment: .leading)
        }
    }

    private var textos: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(oferta.name).font(Tipo.renglon()).foregroundStyle(oferta.disponible ? p.texto : p.apagado)
                .multilineTextAlignment(.leading)
            Text(detalle).font(Tipo.secundario()).monospacedDigit().foregroundStyle(p.apagado).multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
            if oferta.disponible, let d = oferta.description, !d.isEmpty {
                Text(d).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2).multilineTextAlignment(.leading)
            }
        }
    }
}

/// − n +. En cero solo se ve el +.
struct PasoCantidad: View {
    @Environment(\.paleta) private var p
    let cantidad: Int
    let maximo: Int
    let que: String
    var minimo = 0
    let cambiar: (Int) -> Void

    var body: some View {
        HStack(spacing: Medida.xs) {
            if cantidad > 0 {
                paso("minus", activo: cantidad > minimo, fuerte: false, etiqueta: "Quitar un boleto de \(que)") { cambiar(cantidad - 1) }
                Text("\(cantidad)").font(Tipo.dato(18, relativeTo: .headline)).foregroundStyle(p.texto)
                    .frame(minWidth: 30)
                    .contentTransition(.numericText())
                    .accessibilityLabel(cantidad == 1 ? "1 boleto de \(que)" : "\(cantidad) boletos de \(que)")
            }
            paso("plus", activo: cantidad < maximo, fuerte: true, etiqueta: "Agregar un boleto de \(que)") { cambiar(cantidad + 1) }
        }
        .fixedSize()
    }

    private func paso(_ sistema: String, activo: Bool, fuerte: Bool, etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: sistema).font(.system(size: 16, weight: .semibold))
                .foregroundStyle(!activo ? p.apagado.opacity(0.6) : fuerte ? p.fondo : p.texto)
                .frame(width: 44, height: 44)
                .background(Circle().fill(activo && fuerte ? p.texto : p.superficie2))
                .frame(width: Medida.toque, height: Medida.toque)
                .contentShape(Circle())
        }
        .buttonStyle(Presionable())
        .disabled(!activo)
        .accessibilityLabel(etiqueta)
    }
}

/// Enlace azul con objetivo táctil completo («Ver todo», «Cómo llegar», «Avísame»).
struct BotonEnlace: View {
    @Environment(\.paleta) private var p
    let texto: String
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            Text(texto).font(Tipo.enlace()).foregroundStyle(p.enlace)
                .lineLimit(1)
                .frame(minWidth: 44, minHeight: Medida.toque, alignment: .trailing).contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .fixedSize()
    }
}

/// Foto a sangre: botón redondo oscuro de 44.
struct BotonSobreFoto: View {
    let simbolo: String
    let etiqueta: String
    /// La página ya bajó y el botón queda sobre el fondo.
    var sobreFondo = false
    let accion: () -> Void

    var body: some View {
        Button(action: accion) { CirculoSobreFoto(simbolo: simbolo, sobreFondo: sobreFondo) }
            .buttonStyle(Presionable())
            .accessibilityLabel(etiqueta)
    }
}

struct CirculoSobreFoto: View {
    @Environment(\.paleta) private var p
    let simbolo: String
    var sobreFondo = false

    var body: some View {
        Image(systemName: simbolo).font(.system(size: 17, weight: .semibold)).foregroundStyle(sobreFondo ? p.texto : .white)
            .frame(width: 44, height: 44)
            .background(Circle().fill(sobreFondo ? p.superficie2 : Color.black.opacity(0.55)))
            .contentShape(Circle())
    }
}
