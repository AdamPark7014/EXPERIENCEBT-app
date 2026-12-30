import SwiftUI

// Ayudar a quien compró: mandarle otra vez sus boletos, corregirle el correo o cancelar lo que quedó sin pagar.
// Igual en la consola y dentro de un evento, con las mismas reglas que el panel. Espejo de `OrdenSoporte.kt`.

struct OrdenSoporte: Equatable, Sendable {
    let id: String
    let nombre: String?
    let correo: String?
    let telefono: String?
    /// Pagada: tiene boletos que mandar.
    let conBoletos: Bool
    /// Ya entró al evento: sus boletos no se vuelven a mandar sin insistir.
    let yaEntro: Bool
    let cancelable: Bool

    init(_ m: JsonObject) {
        let estado = JsonMaps.str(m, "status").uppercased()
        id = JsonMaps.str(m, "id")
        nombre = JsonMaps.optionalStr(m, "buyerName")
        telefono = JsonMaps.optionalStr(m, "buyerPhone")
        // La taquilla guarda un correo interno cuando el comprador no da el suyo: no le dice nada a nadie.
        correo = JsonMaps.optionalStr(m, "buyerEmail").flatMap { $0.hasSuffix("@pos.boletera.local") ? nil : $0 }
        conBoletos = ["COMPLETED", "PARTIALLY_REFUNDED"].contains(estado)
        yaEntro = JsonMaps.bool(m, "emailDeliveryBlocked") == true
        // Con `refundOptions` sí se cobró: cancelarla la sacaría del dinero por devolver.
        cancelable = ["PENDING", "FAILED"].contains(estado) && JsonMaps.object(m, "refundOptions").isEmpty
    }
}

private enum Ayuda: String, Identifiable {
    case reenviar, corregir, cancelar
    var id: String { rawValue }
}

struct TarjetaComprador: View {

    let orden: OrdenSoporte
    let organizationId: String?
    let puede: Bool
    let onCambio: () async -> Void

    @State private var hoja: Ayuda?
    @State private var hecho: String?

    var body: some View {
        EbtCard {
            EbtSectionHeader("Comprador") {
                if puede { EbtTextButton(orden.correo == nil ? "Agregar correo" : "Corregir correo") { hoja = .corregir } }
            }
            PlatformField("Nombre", orden.nombre ?? "Sin nombre")
            PlatformField("Correo", orden.correo ?? "No lo dejó")
            PlatformField("Teléfono", orden.telefono)
            if orden.yaEntro {
                Text("Ya entró al evento: sus boletos no se reenvían solos.").font(.footnote).foregroundStyle(EbtColors.muted).padding(.top, 6)
            }
            if puede, orden.correo != nil, orden.conBoletos {
                EbtSecondaryButton("Reenviar boletos") { hoja = .reenviar }.padding(.top, EbtDimens.gap)
            }
            if puede, orden.cancelable {
                EbtDangerButton("Cancelar compra") { hoja = .cancelar }.padding(.top, EbtDimens.gap)
            }
            if let hecho { Text(hecho).font(.subheadline).foregroundStyle(EbtColors.success).padding(.top, EbtDimens.gapSmall) }
        }
        .sheet(item: $hoja) { cual in
            HojaAyuda(cual: cual, orden: orden, organizationId: organizationId, onCerrar: { hoja = nil }) { texto in
                hoja = nil
                hecho = texto
                Task { await onCambio() }
            }
        }
    }
}

private struct HojaAyuda: View {

    let cual: Ayuda
    let orden: OrdenSoporte
    let organizationId: String?
    let onCerrar: () -> Void
    let onHecho: (String) -> Void

    @State private var correo: String
    @State private var mandar: Bool
    @State private var trabajando = false
    @State private var error: String?

    init(cual: Ayuda, orden: OrdenSoporte, organizationId: String?, onCerrar: @escaping () -> Void, onHecho: @escaping (String) -> Void) {
        self.cual = cual
        self.orden = orden
        self.organizationId = organizationId
        self.onCerrar = onCerrar
        self.onHecho = onHecho
        _correo = State(initialValue: orden.correo ?? "")
        // A quien ya entró no se le mandan de paso: eso se pide aparte.
        _mandar = State(initialValue: orden.conBoletos && !orden.yaEntro)
    }

    private var nuevo: String { correo.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
    private var valido: Bool { AltaTexto.correoValido(nuevo) }
    private var destino: String { orden.correo ?? "" }

    private var titulo: String {
        switch cual {
        case .reenviar: return "Reenviar boletos"
        case .corregir: return orden.correo == nil ? "Agregar correo" : "Corregir correo"
        case .cancelar: return "Cancelar compra"
        }
    }

    private var accion: String {
        switch cual {
        case .reenviar: return orden.yaEntro ? "Reenviar de todos modos" : "Reenviar"
        case .corregir: return mandar ? "Guardar y enviar boletos" : "Guardar"
        case .cancelar: return "Sí, cancelar compra"
        }
    }

    var body: some View {
        EbtHoja(
            titulo: titulo, accion: accion, activa: cual != .corregir || (valido && nuevo != destino.lowercased()),
            cargando: trabajando, peligro: cual == .cancelar, error: error,
            onAccion: { Task { await correr() } }, onCerrar: onCerrar
        ) {
            switch cual {
            case .reenviar:
                texto(orden.yaEntro
                    ? "Esta persona ya entró al evento. Se mandan otra vez a \(destino) y queda en la auditoría."
                    : "Se mandan otra vez a \(destino). Si no es su correo, corrígelo primero.")
            case .corregir:
                EbtTextField(
                    "Correo del comprador", text: $correo, error: correo.isEmpty || valido ? nil : "Revisa el correo",
                    isEnabled: !trabajando, keyboard: .emailAddress, contentType: .emailAddress, submitLabel: .done
                )
                if orden.conBoletos, !orden.yaEntro {
                    Toggle("Enviarle ahí sus boletos", isOn: $mandar).tint(EbtColors.success).foregroundStyle(EbtColors.paper).disabled(trabajando)
                }
            case .cancelar:
                texto("Quedó sin pagar. Úsalo si la persona ya no la va a terminar; no se puede deshacer.")
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func texto(_ t: String) -> some View {
        Text(t).font(.body).foregroundStyle(EbtColors.muted)
    }

    @MainActor
    private func correr() async {
        guard !trabajando else { return }
        trabajando = true
        error = nil
        defer { trabajando = false }
        let repo = PlatformRepository()
        do {
            switch cual {
            case .reenviar:
                try await repo.reenviarBoletos(orderId: orden.id, organizationId: organizationId, forzar: orden.yaEntro)
                onHecho("Boletos enviados a \(destino).")
            case .corregir:
                try await repo.corregirCorreo(orderId: orden.id, organizationId: organizationId, correo: nuevo, reenviar: mandar)
                onHecho(mandar ? "Correo guardado y boletos enviados a \(nuevo)." : "Correo guardado: \(nuevo).")
            case .cancelar:
                try await repo.cancelarOrden(orderId: orden.id, organizationId: organizationId)
                onHecho("Compra cancelada.")
            }
        } catch {
            self.error = error.toUserMessage()
        }
    }
}
