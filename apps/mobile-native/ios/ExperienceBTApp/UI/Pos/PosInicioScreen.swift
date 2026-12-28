import SwiftUI

/// La entrada del taquillero con el turno abierto: vender, su caja, entregar boletos y la impresora.
/// Espejo de `PosInicioScreen.kt`.
struct PosInicioScreen: View {

    @ObservedObject var shift: PosShiftViewModel
    let evento: EventCard?
    let sinLeer: Int
    let ir: (String) -> Void
    let onBuscar: (String) -> Void
    let onSalir: () -> Void

    @State private var folio = ""

    private var state: PosShiftUiState { shift.state }

    var body: some View {
        let nombre = state.terminal.map(\.name).flatMap { $0.isEmpty ? nil : $0 } ?? "Taquilla"
        let desde = EbtFormat.time(state.shift?.startedAt ?? state.summary?.startedAt)
        PantallaConFoto(titulo: nombre, onRefresh: { await shift.refreshSummary() }) {
            PortadaModulos(titulo: nombre, evento: evento, linea: desde.map { "Turno abierto desde las \($0)" } ?? state.eventTitle, onAtras: onSalir) {
                BuscadorVidrio(texto: $folio, ayuda: "Folio, nombre o correo") {
                    let texto = folio.trimmingCharacters(in: .whitespacesAndNewlines)
                    if !texto.isEmpty { onBuscar(texto) }
                }
            }
        } contenido: {
            PosAviso(state: state) { Task { await shift.retrySync() } }
                .padding(.bottom, 10)
            VStack(spacing: 10) {
                Ficha("Vender", "Efectivo o tarjeta, en tres toques", fondo: .marca, grande: true, veces: 1.25, onAbrir: { ir(PosTabs.sell) }) {
                    EbtIcono3D("mod-comprar", size: 136)
                        .rotationEffect(.degrees(-6))
                        .offset(x: 6)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
                }
                HStack(spacing: 10) {
                    Ficha(state.summary.map { EbtFormat.moneyCorto($0.expectedCash) } ?? "Caja", caja, fondo: .negro, grande: state.summary != nil, onAbrir: { ir(PosTabs.cash) })
                    Ficha("Boletos", "Buscar, entregar y reimprimir", icono: "mod-accesos", onAbrir: { ir(PosTabs.tickets) })
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            VStack(spacing: 2) {
                FilaModulo(icono: "mod-recibo", titulo: "Impresora", linea: state.printerConnected ? "Conectada y lista" : "Sin conectar. Toca para elegirla") { ir(PosTabs.more) }
                FilaModulo(icono: "mod-chat", titulo: "Mensajes", linea: sinLeer > 0 ? "Tienes mensajes nuevos" : "Habla con tu encargado", globo: sinLeer) { ir(PosTabs.mensajes) }
            }
            .padding(.top, 12)
        }
    }

    private var caja: String {
        guard let ventas = state.summary?.transactions else { return "Efectivo y corte" }
        switch ventas {
        case 0: return "En caja. Aún sin ventas"
        case 1: return "En caja. 1 venta en este turno"
        default: return "En caja. \(EbtFormat.int(ventas)) ventas en este turno"
        }
    }
}
