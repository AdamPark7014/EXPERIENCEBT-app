import SwiftUI

// El reembolso, igual en la consola y dentro de un evento. La regla es de Adam: se devuelve todo menos el cargo por
// servicio, y todo si el evento se cancela o se cobro sin entregar boleto. La cuenta la hace la API (`refundOptions`);
// aqui solo se ensena. Espejo de `Reembolso.kt`.

private let loPidio = "CUSTOMER_REQUEST"
private let sinBoleto = "TICKET_NOT_RECEIVED"
private let cancelado = "EVENT_CANCELLED"

/// Lo que la API guarda como motivo, en palabras. Lo que alguien escribio a mano se queda como esta.
func motivoReembolso(_ motivo: String?) -> String? {
    let limpio = (motivo ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    switch limpio.uppercased() {
    case "": return nil
    case loPidio: return "Lo pidió el comprador"
    case sinBoleto: return "Se cobró sin entregar boletos"
    case cancelado: return "Evento cancelado"
    default: return limpio
    }
}

/// Lo que se devolveria de una orden. Sin `monto`, la API todavia no dice cuanto y no se promete nada.
struct OpcionesReembolso: Equatable, Sendable {
    let disponible: Bool
    let pendiente: Bool
    let monto: Double?
    let cargo: Double
    let montoConCargo: Double?
    let motivoFijo: String?

    init(_ orden: JsonObject) {
        let pedido = JsonMaps.list(orden, "refunds").contains { ["PENDING", "PROCESSING"].contains(JsonMaps.str($0, "status").uppercased()) }
        guard orden["refundOptions"] != nil else {
            let cobrada = ["COMPLETED", "PARTIALLY_REFUNDED"].contains(JsonMaps.str(orden, "status").uppercased())
            disponible = cobrada && !pedido
            pendiente = pedido
            monto = nil
            cargo = 0
            montoConCargo = nil
            motivoFijo = nil
            return
        }
        let opciones = JsonMaps.object(orden, "refundOptions")
        let normal = JsonMaps.num(opciones, "amount")
        let conCargo = JsonMaps.num(opciones, "amountWithFee")
        let enCamino = pedido || JsonMaps.bool(opciones, "pending") == true
        disponible = !enCamino && max(normal ?? 0, conCargo ?? 0) > 0
        pendiente = enCamino
        monto = normal
        cargo = JsonMaps.num(opciones, "keptFee") ?? 0
        montoConCargo = conCargo
        motivoFijo = JsonMaps.optionalStr(opciones, "forcedReason")
    }

    /// Por que no hay boton. `nil` si no hay nada que explicar.
    var aviso: String? {
        pendiente ? "Ya hay un reembolso en camino. El estado cambia cuando el banco responde." : nil
    }
}

/// Cuanto se devuelve y por que. El monto cambia con el motivo antes de confirmar.
struct HojaReembolso: View {
    let opciones: OpcionesReembolso
    let publicId: String
    let moneda: String?
    let cargando: Bool
    let error: String?
    let onCerrar: () -> Void
    let onConfirmar: (JsonObject) -> Void

    @State private var motivo = loPidio
    @State private var texto = ""

    private var conMonto: Bool { opciones.monto != nil }
    private var elegido: String { opciones.motivoFijo ?? motivo }
    private var conCargo: Bool { elegido != loPidio }
    private var monto: Double? { opciones.motivoFijo == nil && conCargo ? opciones.montoConCargo : opciones.monto }
    private var cuanto: String? { monto.map { EbtFormat.money($0, currency: moneda) } }
    private var limpio: String { texto.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var explicacion: String {
        if elegido == cancelado { return "Todo, también el cargo: el evento se canceló" }
        if conCargo { return "Todo, también el cargo: no hubo boletos" }
        if opciones.cargo > 0 { return "El cargo por servicio de \(EbtFormat.money(opciones.cargo, currency: moneda)) no se devuelve" }
        return "Esta compra no tuvo cargo por servicio"
    }

    /// Una API que no manda `refundOptions` tampoco conoce `reasonCode`: solo recibe el texto.
    private var pedido: JsonObject {
        guard conMonto else { return ["reason": .string(limpio)] }
        var cuerpo: JsonObject = ["reasonCode": .string(elegido)]
        if !limpio.isEmpty { cuerpo["notes"] = .string(limpio) }
        return cuerpo
    }

    var body: some View {
        EbtHoja(
            titulo: "Reembolsar",
            subtitulo: "Folio \(EbtFormat.folio(publicId))",
            accion: cuanto.map { "Devolver \($0)" } ?? "Pedir reembolso",
            activa: conMonto ? (monto ?? 0) > 0 : (3...120).contains(limpio.count),
            cargando: cargando,
            error: error,
            onAccion: { onConfirmar(pedido) },
            onCerrar: onCerrar
        ) {
            if let cuanto {
                EbtCifraPrincipal(label: "Se devuelve", value: cuanto, detalle: explicacion, oscura: true)
            }
            if conMonto, opciones.motivoFijo == nil {
                VStack(spacing: 0) {
                    opcion("Lo pidió el comprador", "Todo menos el cargo por servicio", loPidio)
                    opcion("Se cobró sin entregar boletos", "Todo, también el cargo", sinBoleto)
                }
            }
            EbtTextField(
                conMonto ? "Nota (opcional)" : "Motivo",
                text: Binding(get: { texto }, set: { texto = String($0.prefix(conMonto ? 500 : 120)) }),
                hint: "Queda en la auditoría a tu nombre.",
                isEnabled: !cargando,
                submitLabel: .done
            )
        }
        .presentationDetents([.large])
        .interactiveDismissDisabled(cargando)
    }

    private func opcion(_ nombre: String, _ detalle: String, _ valor: String) -> some View {
        let puesto = motivo == valor
        return Button { motivo = valor } label: {
            HStack(spacing: 12) {
                Image(systemName: puesto ? "largecircle.fill.circle" : "circle")
                    .font(.system(size: 22))
                    .foregroundStyle(puesto ? EbtColors.paper : EbtColors.muted)
                VStack(alignment: .leading, spacing: 1) {
                    Text(nombre).font(.headline).foregroundStyle(EbtColors.paper)
                    Text(detalle).font(.footnote).foregroundStyle(EbtColors.muted)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .frame(minHeight: 60)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(cargando)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(puesto ? [.isButton, .isSelected] : .isButton)
    }
}

/// Dinero de alguien que ya pago y espera a una persona. Va antes que cualquier otro pendiente.
struct PorDevolver: Identifiable, Equatable, Sendable {
    let id: String
    let titulo: String
    let linea: String
    var urgente = true
    var orden: String?
    var evento: String?

    /// `GET admin/platform/money-waiting`: cobros sin boleto, eventos cancelados sin devolver y reembolsos por hacer en el banco.
    static func lista(_ cuerpo: JsonObject) -> [PorDevolver] {
        var lista: [PorDevolver] = JsonMaps.list(cuerpo, "unfulfilled").map { fila in
            let orden = JsonMaps.str(fila, "orderId")
            let cobrado = EbtFormat.money(JsonMaps.num(fila, "amount"), currency: "MXN")
            return PorDevolver(id: "cobro-\(orden)", titulo: JsonMaps.str(fila, "eventTitle"), linea: "Se cobraron \(cobrado) sin entregar boletos", orden: orden)
        }
        lista += JsonMaps.list(cuerpo, "cancelled").map { fila in
            let evento = JsonMaps.str(fila, "eventId")
            let cuantas = JsonMaps.int(fila, "orders") ?? 0
            let faltan = cuantas == 1 ? "falta devolver 1 compra" : "faltan devolver \(EbtFormat.int(cuantas)) compras"
            return PorDevolver(id: "cancelado-\(evento)", titulo: JsonMaps.str(fila, "eventTitle"), linea: "Evento cancelado: \(faltan)", evento: evento)
        }
        let banco = JsonMaps.object(cuerpo, "atBank")
        if let cuantos = JsonMaps.int(banco, "orders"), cuantos > 0 {
            let titulo = cuantos == 1 ? "1 reembolso por hacer en el banco" : "\(EbtFormat.int(cuantos)) reembolsos por hacer en el banco"
            lista.append(PorDevolver(id: "banco", titulo: titulo, linea: EbtFormat.money(JsonMaps.num(banco, "amount"), currency: "MXN"), urgente: false))
        }
        return lista
    }
}
