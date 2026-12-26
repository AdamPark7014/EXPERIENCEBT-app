import SwiftUI

/// Las cuatro pestañas de la taquilla.
enum PosTabs {
    static let sell = "venta"
    static let tickets = "boletos"
    static let cash = "caja"
    static let more = "mas"
}

/// Taquilla.
///
/// El taquillero no navega, opera. Las cuatro pestañas son estados de una misma
/// pantalla y comparten el `PosShiftViewModel`, porque el turno abierto
/// —cajero, fondo, ventas, cola sin sincronizar— tiene que ser el mismo objeto
/// en las cuatro. Con pilas anidadas cada pestaña montaría su propio estado y el
/// corte de caja saldría de uno distinto al de la venta.
///
/// Antes de vender hay dos puertas obligatorias y en este orden: dar de alta la
/// terminal (una vez por aparato) y abrir turno con fondo de caja. La API rechaza
/// un cobro sin `sessionId`, así que saltárselas solo produciría errores.
struct PosRootView: View {

    let eventId: String
    let onExit: () -> Void
    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @StateObject private var shift = PosShiftViewModel()

    @State private var tab = PosTabs.sell
    @State private var confirmLogout = false
    /// La venta en curso vive aquí y no en su pestaña: cambiar de pestaña a media
    /// venta no la pierde, y un cobro que va en camino siempre enseña su resultado.
    /// Sin observar: solo se repinta la pestaña de venta.
    @State private var venta = PosSellViewModel()

    init(eventId: String, onExit: @escaping () -> Void, onLogout: @escaping () -> Void) {
        self.eventId = eventId
        self.onExit = onExit
        self.onLogout = onLogout
    }

    private static let tabs = [
        EbtTab(route: PosTabs.sell, label: "Venta", icon: "banknote"),
        EbtTab(route: PosTabs.tickets, label: "Boletos", icon: "mod-boletos"),
        EbtTab(route: PosTabs.cash, label: "Caja", icon: "list.bullet.rectangle"),
        EbtTab(route: PosTabs.more, label: "Ajustes", icon: "mod-ajustes")
    ]

    private var state: PosShiftUiState { shift.state }

    private var title: String {
        if !state.hasTerminal { return "Alta de terminal" }
        if !state.hasShift { return "Abrir turno" }
        return Self.tabs.first { $0.route == tab }?.label ?? Surface.pos.title
    }

    var body: some View {
        EbtModuleScaffold(
            title: title,
            context: state.eventTitle.isEmpty ? Surface.pos.title : state.eventTitle,
            onBack: {
                // Con un cobro en camino no se sale: se perdería el folio.
                if venta.state.submitting { return }
                // Estando en una pestaña distinta de Venta, «atrás» vuelve a
                // Venta antes de salir: el gesto de retroceso no debe tirar al
                // cajero fuera del turno.
                if state.ready && tab != PosTabs.sell {
                    tab = PosTabs.sell
                } else {
                    onExit()
                }
            }
        ) {
            content
        }
        .actions {
            // Con el turno abierto, cerrar sesión vive en «Ajustes»: aquí se tocaba sin querer.
            if state.ready {
                if tab == PosTabs.sell { PosResumenDeTurno(state: state) { ir(a: PosTabs.cash) } }
            } else {
                Button {
                    confirmLogout = true
                } label: {
                    Image(systemName: "rectangle.portrait.and.arrow.right")
                        .foregroundStyle(EbtColors.muted)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Cerrar sesión")
            }
        }
        .topExtra {
            if state.ready {
                PosAviso(state: state) { Task { await shift.retrySync() } }
            }
        }
        .pestanas {
            if state.ready {
                EbtBottomBar(tabs: Self.tabs, selected: tab) { ir(a: $0) }
            }
        }
        .task(id: bindKey) {
            await shift.bind(eventId: eventId, bootstrap: auth.bootstrap)
        }
        .onChange(of: state.shift?.id) { _, _ in venta.newSale() }
        .alert("No se pudo completar", isPresented: actionErrorBinding) {
            Button("Entendido", role: .cancel) { shift.dismissActionError() }
        } message: {
            Text(state.actionError ?? "")
        }
        .alert("¿Cerrar sesión?", isPresented: $confirmLogout) {
            Button("Cerrar sesión", role: .destructive) { onLogout() }
            Button("Cancelar", role: .cancel) {}
        } message: {
            Text(state.hasShift
                 ? "Tienes un turno abierto. Se queda abierto y lo retomas al volver a entrar, pero el corte sigue pendiente."
                 : "Se cerrará tu sesión en este dispositivo. La terminal dada de alta se conserva.")
        }
    }

    /// Con un cobro en camino se espera su resultado: nadie cierra el turno ni
    /// atiende otra cosa sin saber si se cobró.
    private func ir(a destino: String) {
        if !venta.state.submitting { tab = destino }
    }

    /// Reenlaza cuando cambia el evento o cuando llega un bootstrap nuevo: los
    /// permisos de una cuenta pueden cambiar a mitad de la función.
    private var bindKey: String {
        "\(eventId)|\(auth.bootstrap?.user.id ?? "")|\(auth.bootstrap?.events.count ?? 0)"
    }

    /// Un error de acción (cobro rechazado, PIN incorrecto, corte fallido) no
    /// puede pasar desapercibido en una caja: se muestra hasta que lo cierran.
    private var actionErrorBinding: Binding<Bool> {
        Binding(
            get: { shift.state.actionError != nil },
            set: { showing in if !showing { shift.dismissActionError() } }
        )
    }

    @ViewBuilder
    private var content: some View {
        if state.loading {
            EbtScreen { EbtLoading("Preparando la taquilla…") }
        } else if state.forbidden {
            EbtScreen { EbtForbidden("la taquilla de este evento") }
        } else if let error = state.loadError {
            EbtScreen {
                EbtError(error) {
                    Task { await shift.bind(eventId: eventId, bootstrap: auth.bootstrap) }
                }
            }
        } else if !state.hasTerminal {
            EbtScreen {
                PosTerminalSetupScreen(state: state) { name, location in
                    Task { await shift.createTerminal(name: name, location: location) }
                }
            }
        } else if !state.hasShift {
            EbtScreen {
                PosOpenShiftScreen(
                    state: state,
                    onOpen: { amount in Task { await shift.openShift(openingCash: amount) } },
                    onChangeTerminal: { shift.forgetTerminal() },
                    onDismissReport: { shift.dismissZReport() }
                )
            }
        } else {
            EbtScreen { tabContent }
        }
    }

    @ViewBuilder
    private var tabContent: some View {
        switch tab {
        case PosTabs.tickets:
            PosTicketsScreen(shift: shift)
        case PosTabs.cash:
            PosCashScreen(shift: shift)
        case PosTabs.more:
            PosMoreScreen(shift: shift, onExit: onExit, onLogout: onLogout)
        default:
            PosSellScreen(shift: shift, viewModel: venta)
        }
    }
}
