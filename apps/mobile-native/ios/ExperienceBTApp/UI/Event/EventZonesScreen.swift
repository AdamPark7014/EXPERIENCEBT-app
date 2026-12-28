import SwiftUI

struct ZonesUiState: Equatable, Sendable {
    var load = LoadState()
    var venueId: String?
    var zones: [JsonObject] = []
    /// Cuánta gente hay dentro; nil si la cuenta no puede verlo.
    var live: AforoSnapshot?
    var working = false
    var actionError: String?
}

/// Zonas de acceso del recinto y aforo en vivo.
///
/// Las zonas cuelgan del RECINTO, no del evento: `venues/{venueId}/access-zones`.
/// Listarlas exige `ticket:scan` y crearlas o editarlas `access:manage`, así que
/// un administrador que no escanea verá 403 al listar y la pantalla lo dice.
final class EventZonesViewModel: ObservableObject {

    @Published private(set) var state = ZonesUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(eventId: String, organizationId: String, venueId: String?, wantsLive: Bool) async {
        guard bound != eventId else { return }
        bound = eventId
        if let previo: ZonesUiState = Memoria.shared.leer("zonas:\(eventId)") { state = previo }
        await load(eventId: eventId, organizationId: organizationId, venueId: venueId, wantsLive: wantsLive, initial: true)
    }

    @MainActor
    func load(
        eventId: String,
        organizationId: String,
        venueId: String?,
        wantsLive: Bool,
        initial: Bool
    ) async {
        state.load = LoadState(loading: initial && state.zones.isEmpty, refreshing: !initial)
        do {
            // El recinto viene del bootstrap cuando está; si no, del hub.
            var resolved = venueId?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            if resolved.isEmpty {
                let hubEvent = try await repository.hub(eventId: eventId).event ?? [:]
                resolved = JsonMaps.str(hubEvent, "venueId")
                if resolved.isEmpty {
                    resolved = JsonMaps.str(JsonMaps.object(hubEvent, "venue"), "id")
                }
            }
            guard !resolved.isEmpty else {
                state.load = LoadState(loading: false, error: "Este evento no tiene recinto asociado.")
                return
            }
            let zones = try await repository.zones(venueId: resolved)
            // Sin permiso o sin red para el conteo, las zonas se ven igual.
            var live: AforoSnapshot?
            if wantsLive { live = try? await repository.accessLive(organizationId: organizationId, eventId: eventId) }
            state.load = .idle
            state.venueId = resolved
            state.zones = zones
            // El aforo cambia por minuto: se recuerdan las zonas, no cuánta gente hay.
            Memoria.shared.guardar(ZonesUiState(venueId: resolved, zones: zones), en: "zonas:\(eventId)")
            // Antes de abrir puertas el servidor manda ceros: ahí importa el cupo, no el aforo.
            state.live = (live?.entriesToday ?? live?.insideNow ?? 0) > 0 ? live : nil
        } catch {
            state.load = LoadState(error)
        }
    }

    /// - Returns: `true` si la zona quedó creada.
    @MainActor
    func createZone(
        name: String,
        capacity: Int?,
        eventId: String,
        organizationId: String,
        wantsLive: Bool
    ) async -> Bool {
        guard let venue = state.venueId else { return false }
        state.working = true
        state.actionError = nil
        do {
            try await repository.createZone(venueId: venue, name: name, capacity: capacity)
            state.working = false
            await load(eventId: eventId, organizationId: organizationId, venueId: venue, wantsLive: wantsLive, initial: false)
            return true
        } catch {
            state.working = false
            state.actionError = error.toUserMessage()
            return false
        }
    }

    /// - Returns: `true` si la zona quedó actualizada.
    @MainActor
    func updateZone(
        zoneId: String,
        name: String?,
        capacity: Int?,
        eventId: String,
        organizationId: String,
        wantsLive: Bool
    ) async -> Bool {
        guard let venue = state.venueId else { return false }
        state.working = true
        state.actionError = nil
        do {
            try await repository.updateZone(venueId: venue, zoneId: zoneId, name: name, capacity: capacity)
            state.working = false
            await load(eventId: eventId, organizationId: organizationId, venueId: venue, wantsLive: wantsLive, initial: false)
            return true
        } catch {
            state.working = false
            state.actionError = error.toUserMessage()
            return false
        }
    }

    func clearActionError() {
        state.actionError = nil
    }
}

/// Zona que se está editando. Se envuelve para poder presentarla con
/// `sheet(item:)`, que necesita identidad.
struct ZoneEditTarget: Identifiable, Equatable {
    let id: String
    let name: String
    let capacity: Int?
}

struct EventZonesScreen: View {

    let event: EventCard

    @StateObject private var viewModel = EventZonesViewModel()
    @State private var creating = false
    @State private var editing: ZoneEditTarget?

    private var state: ZonesUiState { viewModel.state }
    private var organizationId: String { event.organization.id }
    private var canManage: Bool { event.can("access:manage") }
    private var wantsLive: Bool { event.can("analytics:read") }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: !state.zones.isEmpty,
            what: "las zonas de acceso de este recinto",
            onRetry: { Task { await reload() } }
        ) {
            content
        }
        .task(id: event.id) {
            await viewModel.bind(
                eventId: event.id,
                organizationId: organizationId,
                venueId: event.venue?.id,
                wantsLive: wantsLive
            )
        }
        .sheet(isPresented: $creating) {
            ZoneSheet(
                title: "Crear zona",
                initialName: "",
                initialCapacity: nil,
                working: state.working,
                error: state.actionError,
                onDismiss: {
                    creating = false
                    viewModel.clearActionError()
                },
                onConfirm: { name, capacity in
                    Task {
                        let ok = await viewModel.createZone(
                            name: name,
                            capacity: capacity,
                            eventId: event.id,
                            organizationId: organizationId,
                            wantsLive: wantsLive
                        )
                        if ok { creating = false }
                    }
                }
            )
        }
        .sheet(item: $editing) { target in
            ZoneSheet(
                title: "Editar zona",
                initialName: target.name,
                initialCapacity: target.capacity,
                working: state.working,
                error: state.actionError,
                onDismiss: {
                    editing = nil
                    viewModel.clearActionError()
                },
                onConfirm: { name, capacity in
                    Task {
                        let ok = await viewModel.updateZone(
                            zoneId: target.id,
                            name: name,
                            capacity: capacity,
                            eventId: event.id,
                            organizationId: organizationId,
                            wantsLive: wantsLive
                        )
                        if ok { editing = nil }
                    }
                }
            )
        }
    }

    private func reload() async {
        await viewModel.load(
            eventId: event.id,
            organizationId: organizationId,
            venueId: event.venue?.id,
            wantsLive: wantsLive,
            initial: false
        )
    }

    private var content: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                liveSection

                EbtSectionHeader("Zonas del recinto", subtitle: [event.venue?.name, canManage ? "Toca una para cambiarla" : nil].joinedNonEmpty())
                    .padding(.horizontal, EbtDimens.gutter)

                if state.zones.isEmpty {
                    EbtEmpty(
                        "Sin zonas de acceso",
                        body: canManage
                            ? "Este recinto no tiene zonas. Créalas para separar puertas y llevar aforo por área."
                            : "Este recinto no tiene zonas de acceso configuradas.",
                        actionLabel: canManage ? "Crear zona" : nil,
                        onAction: canManage ? { creating = true } : nil
                    )
                } else {
                    ForEach(Array(state.zones.enumerated()), id: \.offset) { _, zone in
                        zoneCard(zone)
                    }
                }

                actionsSection

                ConsoleNote("Las zonas pertenecen al recinto: lo que cambies aquí afecta a todos los eventos que se celebren en él.")
                    .padding(.horizontal, EbtDimens.gutter)
            }
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
    }

    @ViewBuilder
    private var liveSection: some View {
        if let live = state.live, let dentro = live.insideNow {
            EbtCifraPrincipal(
                label: "Dentro ahora",
                value: EbtFormat.int(dentro),
                oscura: true,
                datos: [
                    live.entriesToday.map { EbtDato("Entradas hoy", EbtFormat.int($0)) },
                    live.exitsToday.map { EbtDato("Salidas hoy", EbtFormat.int($0)) }
                ]
            )
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private func zoneCard(_ zone: JsonObject) -> some View {
        let capacity = JsonMaps.int(zone, "capacity")
        let scans = JsonMaps.int(JsonMaps.object(zone, "_count"), "scans")
        let gates = JsonMaps.stringList(zone, "gateLabels")
        let name = JsonMaps.str(zone, "name")

        let id = JsonMaps.str(zone, "id")
        let puertas = gates.isEmpty ? nil : (gates.count == 1 ? "Puerta " : "Puertas ") + gates.joined(separator: ", ")

        return Button {
            guard !state.working else { return }
            editing = ZoneEditTarget(id: id, name: name, capacity: capacity)
        } label: {
            ZonaFila(
                nombre: name.isEmpty ? "Zona sin nombre" : name,
                cupo: capacity,
                dentro: state.live?.zones.first { $0.zoneId == id }?.inside,
                pie: [puertas, scans.map { "\(EbtFormat.int($0)) escaneos" }].joinedNonEmpty()
            )
            .padding(.horizontal, EbtDimens.gutter)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .allowsHitTesting(canManage)
        .celda()
    }

    @ViewBuilder
    private var actionsSection: some View {
        if canManage {
            EbtPrimaryButton("Crear zona", isEnabled: !state.working) { creating = true }
                .padding(.horizontal, EbtDimens.gutter)
        } else {
            ConsoleNote("Tu cuenta puede ver las zonas, no cambiarlas.")
                .padding(.horizontal, EbtDimens.gutter)
        }
    }
}

/// Una zona: qué tan llena va si ya hay gente dentro; si no, su cupo.
private struct ZonaFila: View {
    let nombre: String
    let cupo: Int?
    let dentro: Int?
    let pie: String?

    var body: some View {
        if let cupo, cupo > 0, let dentro {
            let ratio = Double(dentro) / Double(cupo)
            EbtBarra(
                nombre: nombre,
                valor: EbtFormat.percent(ratio),
                ratio: ratio,
                detalle: ["\(EbtFormat.int(dentro)) de \(EbtFormat.int(cupo)) lugares", pie].joinedNonEmpty(),
                color: tonoDeAforo(ratio).fg
            )
        } else {
            HStack(spacing: EbtDimens.gap) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(nombre).font(.subheadline.weight(.semibold)).foregroundStyle(EbtColors.paper)
                    if let pie, !pie.isEmpty { Text(pie).font(.footnote).foregroundStyle(EbtColors.muted) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Text(cupo.map { "\(EbtFormat.int($0)) lugares" } ?? "Sin cupo fijo")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(EbtColors.paper)
            }
            .padding(.vertical, 10)
        }
    }
}

private struct ZoneSheet: View {

    let title: String
    let initialName: String
    let initialCapacity: Int?
    let working: Bool
    let error: String?
    let onDismiss: () -> Void
    let onConfirm: (String, Int?) -> Void

    @State private var name: String
    @State private var capacityText: String

    init(
        title: String,
        initialName: String,
        initialCapacity: Int?,
        working: Bool,
        error: String?,
        onDismiss: @escaping () -> Void,
        onConfirm: @escaping (String, Int?) -> Void
    ) {
        self.title = title
        self.initialName = initialName
        self.initialCapacity = initialCapacity
        self.working = working
        self.error = error
        self.onDismiss = onDismiss
        self.onConfirm = onConfirm
        _name = State(initialValue: initialName)
        _capacityText = State(initialValue: initialCapacity.map(String.init) ?? "")
    }

    private var trimmedName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var nameOk: Bool { !trimmedName.isEmpty && trimmedName.count <= 120 }
    private var capacity: Int? { Int(capacityText.trimmingCharacters(in: .whitespacesAndNewlines)) }
    private var capacityOk: Bool {
        capacityText.isEmpty || (capacity.map { $0 >= 0 && $0 <= 500_000 } ?? false)
    }

    var body: some View {
        EbtHoja(
            titulo: title,
            accion: "Guardar",
            activa: nameOk && capacityOk,
            cargando: working,
            onAccion: { onConfirm(trimmedName, capacity) },
            onCerrar: onDismiss
        ) {
            EbtTextField(
                "Nombre de la zona",
                text: Binding(get: { name }, set: { name = String($0.prefix(120)) }),
                error: (!name.isEmpty && !nameOk) ? "Entre 1 y 120 caracteres" : nil,
                isEnabled: !working
            )
            EbtTextField(
                "Capacidad",
                text: Binding(
                    get: { capacityText },
                    set: { capacityText = String($0.filter(\.isNumber).prefix(6)) }
                ),
                error: capacityOk ? nil : "Hasta 500,000",
                hint: "Déjalo vacío si la zona no tiene cupo fijo",
                isEnabled: !working,
                keyboard: .numberPad
            )
            if let error {
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.danger)
            }
        }
    }
}
