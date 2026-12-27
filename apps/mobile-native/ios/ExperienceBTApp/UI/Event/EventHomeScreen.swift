import SwiftUI

/// El evento en iPhone, en una sola pantalla: su foto, cuánto lleva vendido, qué
/// tan lleno va, vender o escanear, y todo lo demás en filas.
///
/// La foto, los botones y las filas salen de lo que ya está en el teléfono; las
/// cifras llegan de la red y no detienen nada.
struct EventHomeScreen: View {

    let event: EventCard
    let groups: [ModuleGroup]
    let onOpenModule: (String) -> Void
    let onExit: () -> Void

    @StateObject private var viewModel = EventOverviewViewModel()
    @Environment(\.colorScheme) private var tema

    /// La foto ya subió: los botones necesitan un fondo para no tapar las filas.
    @State private var sinFoto = false

    private var state: OverviewUiState { viewModel.state }
    private var modulos: [ModuleDef] { groups.flatMap(\.modules) }
    /// Los que ya están en la pantalla con otro botón.
    private func enFila(_ modulo: ModuleDef) -> Bool { !["overview", "pos", "scan", "settings"].contains(modulo.key) }

    private func hay(_ key: String) -> Bool { modulos.contains { $0.key == key } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                portada
                VStack(alignment: .leading, spacing: 18) {
                    cifras
                    acciones
                    aforo
                }
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.top, 18)
                .padding(.bottom, 10)
                modulosEnFilas
                extras
            }
            .padding(.bottom, 32)
        }
        .ignoresSafeArea(edges: .top)
        .refreshable { await recargar() }
        .overlay(alignment: .top) { botones }
        .background(EbtColors.ink.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        // En claro, la hora iría en negro sobre la foto.
        .statusBarHidden(tema == .light && !sinFoto)
        .task(id: event.id) { await viewModel.bind(eventId: event.id, organizationId: event.organization.id) }
    }

    private func recargar() async {
        await viewModel.load(eventId: event.id, organizationId: event.organization.id, initial: false)
    }

    // MARK: Foto

    private var portada: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(event.title)
                .font(EbtTipo.pantalla)
                .accessibilityAddTraits(.isHeader)
            if let linea = [EbtFormat.eventDate(event.startsAt), EbtFormat.eventStatusLabel(event)].joinedNonEmpty() {
                Text(linea).font(.subheadline.weight(.medium))
            }
        }
        .foregroundStyle(.white)
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.top, 130)
        .padding(.bottom, 18)
        .frame(maxWidth: .infinity, minHeight: 300, alignment: .bottomLeading)
        .background {
            GeometryReader { geo in
                Color.clear.onChange(of: geo.frame(in: .global).maxY < 130) { _, subio in sinFoto = subio }
            }
        }
        .background {
            ZStack {
                EbtFotoEvento(url: event.image, nombre: event.title, letra: 96)
                LinearGradient(
                    stops: [
                        .init(color: .black.opacity(0.28), location: 0),
                        .init(color: .black.opacity(0.12), location: 0.3),
                        .init(color: .black.opacity(0.58), location: 0.65),
                        .init(color: .black.opacity(0.85), location: 1)
                    ],
                    startPoint: .top, endPoint: .bottom
                )
            }
        }
    }

    private var botones: some View {
        HStack(spacing: 4) {
            redondo("chevron.left", "Volver", onExit)
            if sinFoto {
                Text(event.title)
                    .font(EbtTipo.modulo)
                    .foregroundStyle(EbtColors.paper)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            Spacer(minLength: 4)
            if hay("settings") { redondo("gearshape", "Configuración") { onOpenModule("settings") } }
        }
        .padding(.horizontal, sinFoto ? 6 : 12)
        .padding(.vertical, 6)
        .background {
            if sinFoto { EbtColors.ink.ignoresSafeArea(edges: .top) }
        }
        .overlay(alignment: .bottom) {
            if sinFoto { EbtDivider() }
        }
    }

    private func redondo(_ icono: String, _ etiqueta: String, _ accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: icono)
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(sinFoto ? EbtColors.paper : Color.white)
                .frame(width: 44, height: 44)
                .background(sinFoto ? Color.clear : Color.black.opacity(0.6), in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(etiqueta)
    }

    // MARK: Cifras

    @ViewBuilder
    private var cifras: some View {
        if let hub = state.hub {
            let canales = hub.channels ?? []
            let venta = canales.reduce(0.0) { $0 + channelRevenue($1) }
            let ordenes = canales.reduce(0) { $0 + channelOrders($1) }
            let boletos = JsonMaps.int(hub.inventory ?? [:], "sold")
            VStack(alignment: .leading, spacing: 10) {
                EbtCifraPrincipal(
                    label: "Venta del evento",
                    value: EbtFormat.moneyCorto(venta, currency: moneda),
                    detalle: [boletos.map { "\(EbtFormat.int($0)) boletos" }, "\(EbtFormat.int(ordenes)) órdenes"].joinedNonEmpty()
                )
                EbtLinea(puntos: state.serie)
            }
        } else if state.load.loading {
            EbtCifraPrincipal(label: "Venta del evento", value: "$000,000", detalle: "0,000 boletos · 000 órdenes")
                .redacted(reason: .placeholder)
                .accessibilityLabel("Cargando la venta del evento")
        } else if !state.load.forbidden {
            HStack {
                Text(state.load.offline ? "Sin conexión: no se pudo leer la venta." : "No se pudo leer la venta.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                Spacer(minLength: EbtDimens.gapSmall)
                EbtTextButton("Reintentar") { Task { await recargar() } }
            }
        }
    }

    private var moneda: String {
        let cruda = JsonMaps.str(state.hub?.event ?? [:], "currency")
        return cruda.isEmpty ? "MXN" : cruda
    }

    @ViewBuilder
    private var acciones: some View {
        if hay("pos") || hay("scan") {
            HStack(spacing: 10) {
                if hay("pos") { EbtPrimaryButton("Vender") { onOpenModule("pos") } }
                if hay("scan") { EbtSecondaryButton("Escanear") { onOpenModule("scan") } }
            }
        }
    }

    @ViewBuilder
    private var aforo: some View {
        if let inventario = state.hub?.inventory {
            EbtTarjetaAforo(titulo: "Aforo", linea: nil, inventario: inventario)
        }
    }

    // MARK: Lo demás

    @ViewBuilder
    private var modulosEnFilas: some View {
        if modulos.isEmpty {
            EbtEmpty(
                "Sin módulos disponibles",
                body: "Tu cuenta puede ver este evento, pero no tiene permisos para nada más. Pídele acceso a quien lo administra."
            )
        }
        ForEach(groups) { grupo in
            let suyos = grupo.modules.filter(enFila)
            if !suyos.isEmpty {
                EbtEyebrow(grupo.label)
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.top, 20)
                    .padding(.bottom, 2)
                ForEach(suyos) { modulo in
                    EbtRow(title: modulo.label, icon: modulo.icon, action: { onOpenModule(modulo.key) })
                    EbtRowDivider()
                }
            }
        }
    }

    @ViewBuilder
    private var extras: some View {
        let puerta = [
            state.live?.entriesToday.map { Kpi(label: "Entradas", value: EbtFormat.int($0)) },
            state.live?.exitsToday.map { Kpi(label: "Salidas", value: EbtFormat.int($0)) }
        ].compactMap { $0 }
        let mes = executiveKpis(state.executive, currency: moneda)
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            if !puerta.isEmpty {
                EbtSectionHeader("En la puerta hoy")
                KpiGrid(items: puerta)
            }
            if !mes.isEmpty {
                EbtSectionHeader("Este mes").padding(.top, puerta.isEmpty ? 0 : EbtDimens.gap)
                KpiGrid(items: mes)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.top, 24)
    }
}
