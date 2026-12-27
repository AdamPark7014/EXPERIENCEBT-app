import SwiftUI

/// El evento en iPhone, en una sola pantalla: su foto con los días que faltan,
/// cuánto lleva vendido, vender o escanear, qué tan lleno va y sus módulos.
///
/// La foto, los botones y los módulos salen de lo que ya está en el teléfono; las
/// cifras llegan de la red y no detienen nada.
struct EventHomeScreen: View {

    let event: EventCard
    let groups: [ModuleGroup]
    let onOpenModule: (String) -> Void
    let onExit: () -> Void

    @StateObject private var viewModel = EventOverviewViewModel()
    @Environment(\.colorScheme) private var tema
    @Environment(\.dynamicTypeSize) private var letra

    /// La foto ya subió: los botones necesitan un fondo para no tapar lo de abajo.
    @State private var sinFoto = false

    private var state: OverviewUiState { viewModel.state }
    private var modulos: [ModuleDef] { groups.flatMap(\.modules) }
    /// Los que ya están en la pantalla con otro botón.
    private func enRejilla(_ modulo: ModuleDef) -> Bool { !["overview", "pos", "scan", "settings"].contains(modulo.key) }

    private func hay(_ key: String) -> Bool { modulos.contains { $0.key == key } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                PortadaEvento(evento: event, hito: HitoEvento(event), arriba: 130, alto: 380)
                    .accessibilityAddTraits(.isHeader)
                    .background {
                        GeometryReader { geo in
                            Color.clear.onChange(of: geo.frame(in: .global).maxY < 130) { _, subio in sinFoto = subio }
                        }
                    }
                VStack(alignment: .leading, spacing: 18) {
                    Group {
                        cifras
                        acciones
                        aforo
                    }
                    .padding(.horizontal, EbtDimens.gutter)
                    lanzadores
                    extras
                }
                .padding(.top, 20)
                .padding(.bottom, 32)
                .frame(maxWidth: .infinity, alignment: .leading)
                // La hoja blanca se monta sobre la foto.
                .background(EbtColors.ink, in: UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous))
                .padding(.top, -24)
            }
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

    // MARK: Botones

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
            // «Vender» ya lleva el degradado: la tarjeta va en negro.
            VentaDelEvento(event: event, hub: hub, serie: state.serie, oscura: hay("pos"))
        } else if state.load.loading {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(EbtColors.surfaceHigh)
                .frame(height: 146)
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
    private var lanzadores: some View {
        if modulos.isEmpty {
            EbtEmpty(
                "Sin módulos disponibles",
                body: "Tu cuenta puede ver este evento, pero no tiene permisos para nada más. Pídele acceso a quien lo administra."
            )
        }
        ForEach(groups) { grupo in
            let suyos = grupo.modules.filter { enRejilla($0) }
            if !suyos.isEmpty {
                VStack(alignment: .leading, spacing: EbtDimens.gap) {
                    Text(grupo.label).font(EbtTipo.modulo).foregroundStyle(EbtColors.paper).padding(.horizontal, EbtDimens.gutter)
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4, alignment: .top), count: letra.isAccessibilitySize ? 2 : 4), spacing: 14) {
                        ForEach(suyos) { modulo in
                            EbtLanzador(nombre: modulo.label, icono: modulo.icon) { onOpenModule(modulo.key) }
                        }
                    }
                    .padding(.horizontal, EbtDimens.gapSmall)
                }
            }
        }
    }

    @ViewBuilder
    private var extras: some View {
        let puerta = [
            state.live?.entriesToday.flatMap { $0 > 0 ? Kpi(label: "Entradas", value: EbtFormat.int($0)) : nil },
            state.live?.exitsToday.flatMap { $0 > 0 ? Kpi(label: "Salidas", value: EbtFormat.int($0)) : nil }
        ].compactMap { $0 }
        let mes = (state.executive?.revenue ?? 0) > 0 ? executiveKpis(state.executive, currency: monedaDe(state.hub)) : []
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
    }
}
