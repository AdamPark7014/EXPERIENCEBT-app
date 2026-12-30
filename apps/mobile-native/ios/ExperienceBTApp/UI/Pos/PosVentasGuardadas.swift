import SwiftUI

/// El dinero que esta caja ya cobró y todavía no cuadra con el sistema: lo que espera la red, lo que el servidor no
/// aceptó y lo que ya entró pero no tiene sus boletos en papel. Espejo de `PosVentasGuardadas.kt`.
struct HojaVentasGuardadas: View {

    @ObservedObject var shift: PosShiftViewModel
    let onCerrar: () -> Void

    @State private var quitando: String?
    @State private var imprimiendo: String?
    @State private var aviso: (id: String, texto: String)?

    private var state: PosShiftUiState { shift.state }
    private var porEnviar: Bool { state.pending > 0 }

    var body: some View {
        EbtHoja(
            titulo: "Ventas guardadas", accion: porEnviar ? "Enviar ahora" : "Listo",
            activa: !porEnviar || state.online, cargando: state.syncing,
            onAccion: accion, onCerrar: onCerrar
        ) {
            if !porEnviar && state.registradas.isEmpty { texto("No queda ninguna venta por resolver.") }
            ForEach(state.pendingSales.filter(\.rejected)) { rechazada($0) }
            ForEach(state.registradas) { registrada($0) }
            ForEach(state.pendingSales.filter { !$0.rejected }) { venta in
                EbtCard {
                    titulo("Por enviar", EbtColors.warning)
                    texto(descripcion(venta))
                }
            }
        }
    }

    private func accion() {
        if porEnviar {
            Task { await shift.retrySync() }
        } else {
            shift.quitarRegistradas(Set(state.registradas.map(\.orderId)))
            onCerrar()
        }
    }

    private func registrada(_ venta: PosVentaRegistrada) -> some View {
        EbtCard {
            titulo("Ya quedó registrada", EbtColors.success)
            texto([venta.label, "Folio \(EbtFormat.folio(venta.folio))"].compactMap { $0 }.joined(separator: " · "))
            if let aviso, aviso.id == venta.id { texto(aviso.texto, EbtColors.danger) }
            EbtSecondaryButton(imprimiendo == venta.id ? "Imprimiendo…" : "Imprimir boletos", isEnabled: imprimiendo == nil) {
                Task { await imprimir(venta) }
            }
            .padding(.top, EbtDimens.gapSmall)
        }
    }

    @MainActor
    private func imprimir(_ venta: PosVentaRegistrada) async {
        imprimiendo = venta.id
        let error = await shift.printOrder(orderId: venta.orderId)
        imprimiendo = nil
        aviso = error.map { (venta.id, $0) }
        if error == nil { shift.quitarRegistradas([venta.orderId]) }
    }

    private func rechazada(_ venta: PosPendingSale) -> some View {
        let monto = venta.total.flatMap { $0 > 0 ? EbtFormat.moneyCorto($0) : nil }
        return EbtCard {
            titulo("El sistema no la registró", EbtColors.danger)
            texto(descripcion(venta))
            if let error = venta.lastError { texto(error, EbtColors.danger) }
            if quitando == venta.id {
                // Quitarla borra el único rastro de ese cobro: primero el dinero, luego la lista.
                texto(monto.map { "Quítala solo si ya devolviste \($0) al cliente." } ?? "Se quita y no se emite ningún boleto.")
                HStack(spacing: EbtDimens.gapSmall) {
                    EbtSecondaryButton("Conservar") { quitando = nil }
                    EbtDangerButton(monto.map { "Ya devolví \($0)" } ?? "Quitar") { shift.descartarVenta(venta.id) }
                }
                .padding(.top, EbtDimens.gapSmall)
            } else {
                EbtSecondaryButton("Quitar de la lista") { quitando = venta.id }
                    .padding(.top, EbtDimens.gapSmall)
            }
        }
    }

    private func descripcion(_ venta: PosPendingSale) -> String {
        [
            venta.label,
            venta.total.flatMap { $0 > 0 ? EbtFormat.moneyCorto($0) : nil },
            EbtFormat.time(venta.createdAt),
            "Ref. \(venta.reference)"
        ]
        .compactMap { $0 }
        .joined(separator: " · ")
    }

    private func titulo(_ texto: String, _ color: Color) -> some View {
        Text(texto).font(.headline).foregroundStyle(color)
    }

    private func texto(_ texto: String, _ color: Color = EbtColors.muted) -> some View {
        Text(texto).font(.subheadline).foregroundStyle(color).fixedSize(horizontal: false, vertical: true)
    }
}
