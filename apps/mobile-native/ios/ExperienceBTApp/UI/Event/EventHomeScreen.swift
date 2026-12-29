import SwiftUI

/// El evento en iPhone, en una sola pantalla: su foto con los días que faltan,
/// cuánto lleva vendido, qué tan lleno va, sus favoritos y sus módulos.
///
/// La foto, los botones y los módulos salen de lo que ya está en el teléfono; las
/// cifras llegan de la red y no detienen nada.
struct EventHomeScreen: View {

    let event: EventCard
    let groups: [ModuleGroup]
    let usuario: String?
    let sinLeer: Int
    let onOpenModule: (String) -> Void
    let onExit: () -> Void

    @StateObject private var viewModel = EventOverviewViewModel()
    @Environment(\.colorScheme) private var tema
    @Environment(\.barra) private var barra
    @State private var editando = false
    @State private var guardados: [String]?

    /// La foto ya subió: los botones necesitan un fondo para no tapar lo de abajo.
    @State private var sinFoto = false

    private var state: OverviewUiState { viewModel.state }
    private var modulos: [ModuleDef] { groups.flatMap(\.modules) }
    /// El resumen es esta pantalla, y a roles y dominio se llega desde Equipo y Configuración.
    private var ofrecidos: [ModuleDef] { modulos.filter { $0.key != "overview" && $0.dentroDe == nil } }

    private var favoritos: [String] {
        func validos(_ claves: [String]) -> [String] { claves.filter { clave in ofrecidos.contains { $0.key == clave } } }
        let deEntrada = Array(validos(["pos", "scan", "orders", "reports", "zones", "schedule"]).prefix(2))
        let suyos = guardados.map { validos($0) } ?? []
        return suyos.isEmpty ? deEntrada : suyos
    }

    private func hay(_ key: String) -> Bool { modulos.contains { $0.key == key } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                PortadaEvento(evento: event, hito: HitoEvento(event), arriba: 130, alto: 360)
                    .accessibilityAddTraits(.isHeader)
                    .background {
                        GeometryReader { geo in
                            Color.clear.onChange(of: geo.frame(in: .global).minY < -56) { _, subio in sinFoto = subio }
                        }
                    }
                VStack(alignment: .leading, spacing: 18) {
                    VStack(spacing: 10) {
                        Group {
                            cifras
                            aforo
                        }
                        .padding(.horizontal, EbtDimens.gutter)
                        MosaicoFavoritos(claves: favoritos, alta: nil) { clave in
                            if let modulo = ofrecidos.first(where: { $0.key == clave }) { ficha(modulo) }
                        }
                    }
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
        .safeAreaInset(edge: .bottom, spacing: 0) { if let barra { barra } }
        .overlay(alignment: .top) { botones }
        .background(EbtColors.ink.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        // En claro, la hora iría en negro sobre la foto.
        .statusBarHidden(tema == .light && !sinFoto)
        .task(id: usuario) { guardados = Favoritos.leer(usuario, "evento") }
        .sheet(isPresented: $editando) {
            HojaFavoritos(modulos: ofrecidos, elegidos: favoritos) { claves in
                Favoritos.guardar(claves, usuario, "evento")
                guardados = claves
                editando = false
            } onCerrar: {
                editando = false
            }
        }
        .task(id: event.id) { await viewModel.bind(eventId: event.id, organizationId: event.organization.id, veVentas: event.can("order:read")) }
    }

    private func recargar() async {
        await viewModel.load(eventId: event.id, organizationId: event.organization.id, veVentas: event.can("order:read"), initial: false)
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
            // Sin ventas, lo que falta lo dice la ficha del aforo.
            if hayVentas || lugares == nil { VentaDelEvento(event: event, hub: hub, serie: state.serie) }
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

    private var lugares: Int? { state.hub?.inventory.flatMap { JsonMaps.int($0, "total") }.flatMap { $0 > 0 ? $0 : nil } }

    private var hayVentas: Bool {
        guard let hub = state.hub else { return false }
        return (JsonMaps.int(hub.inventory ?? [:], "sold") ?? 0) > 0 || (hub.channels ?? []).contains { channelRevenue($0) > 0 || channelOrders($0) > 0 }
    }

    @ViewBuilder
    private var aforo: some View {
        if let lugares, let inventario = state.hub?.inventory {
            let vendidos = JsonMaps.int(inventario, "sold") ?? 0
            let ocupacion = (JsonMaps.num(inventario, "occupancyPercent") ?? 0) / 100
            let quedan = JsonMaps.int(inventario, "available").map { "Quedan \(EbtFormat.int($0)) de \(EbtFormat.int(lugares))" }
            let apartados = JsonMaps.int(inventario, "held").flatMap { $0 > 0 ? "\(EbtFormat.int($0)) apartados" : nil }
            Ficha(
                vendidos > 0 ? "\(EbtFormat.int(vendidos)) vendidos" : "\(EbtFormat.int(lugares)) lugares",
                vendidos > 0 ? [quedan, apartados].compactMap { $0 }.joined(separator: ", ") : VentaDelEvento.sinVentas(event),
                fondo: .negro, grande: true, veces: 0.86, onAbrir: nil
            ) {
                AnilloFicha(ratio: ocupacion, texto: EbtFormat.percent(ocupacion))
            }
        }
    }

    private func ficha(_ modulo: ModuleDef) -> some View {
        // Un solo color de marca a la vista: si ya hay tarjeta de venta, vender va en claro.
        let fondo: FondoFicha = modulo.key == "scan" ? .escaner : modulo.key == "pos" && !hayVentas ? .marca : .claro
        return Ficha(modulo.label, modulo.key == "mensajes" && sinLeer > 0 ? "\(sinLeer) sin leer" : modulo.blurb, fondo: fondo, icono: modulo.icon, onAbrir: { onOpenModule(modulo.key) })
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
        // La rueda de arriba ya abre la configuración.
        let demas = ofrecidos.filter { !favoritos.contains($0.key) && $0.key != "settings" }
        if !demas.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                TituloConAccion(texto: "Administrar", accion: "Editar") { editando = true }
                RejillaModulos(modulos: demas, globos: ["mensajes": sinLeer], onAbrir: onOpenModule)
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
