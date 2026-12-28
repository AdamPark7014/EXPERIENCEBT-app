import SwiftUI

/// Un recinto del catálogo (`admin/platform/venue-catalog`).
struct VenueRow: Identifiable, Hashable, Sendable {
    let id: String
    let name: String
    let place: String
    let capacity: Int

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, let name = o["name"] as? String else { return nil }
        self.id = id
        self.name = name
        capacity = (o["totalCapacity"] as? NSNumber)?.intValue ?? 0
        // «Cholula, Puebla»; sin repetir y sin los «Sin ciudad» que venían de origen.
        var partes: [String] = []
        for clave in ["city", "state"] {
            let t = (o[clave] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !t.isEmpty, !["sin ciudad", "sin estado"].contains(t.lowercased()) else { continue }
            let bien = t.prefix(1).uppercased() + t.dropFirst()
            if !partes.contains(bien) { partes.append(bien) }
        }
        place = partes.joined(separator: ", ")
    }

    func matches(_ query: String) -> Bool {
        let texto = Self.plano(name + " " + place)
        return Self.plano(query).split(separator: " ").allSatisfy { texto.contains($0) }
    }

    private static func plano(_ s: String) -> String {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es_MX"))
    }
}

struct VenueZone: Identifiable, Hashable, Sendable {
    let id: String
    let name: String
    let kind: String
    let capacity: Int
    let color: String

    var detalle: String? {
        switch kind {
        case "standing": return "De pie"
        case "tables": return "Mesas"
        default: return nil
        }
    }
}

struct VenueDetail: Sendable {
    let venue: VenueRow
    let zones: [VenueZone]
    let plano: PlanoRecinto
    /// Lo que recibe la escena; nil si este recinto todavía no tiene 3D.
    let escena: EscenaRecinto?

    init?(_ data: Data) {
        guard let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let venue = (o["venue"] as? [String: Any]).flatMap(VenueRow.init) else { return nil }
        self.venue = venue
        zones = (o["zones"] as? [[String: Any]] ?? []).compactMap { z in
            guard let slug = z["slug"] as? String, let name = z["name"] as? String else { return nil }
            return VenueZone(
                id: slug, name: name, kind: z["kind"] as? String ?? "",
                capacity: (z["capacity"] as? NSNumber)?.intValue ?? 0, color: z["color"] as? String ?? ""
            )
        }
        plano = PlanoRecinto(o["mapData"] as? [String: Any] ?? [:])
        escena = ((o["vista3D"] as? [String: Any])?["mapData"] as? [String: Any]).flatMap { EscenaRecinto(mapa: $0, nombre: venue.name) }
    }
}

final class PlatformVenuesViewModel: ObservableObject {

    @Published private(set) var venues: [VenueRow] = []
    @Published private(set) var loading = true
    @Published private(set) var error: Error?

    private var started = false

    @MainActor
    func load(force: Bool = false) async {
        if started && !force { return }
        started = true
        if venues.isEmpty { venues = Memoria.shared.leer("recintos") ?? [] }
        loading = venues.isEmpty
        error = nil
        do {
            venues = try await PlatformRepository().venues()
            Memoria.shared.guardar(venues, en: "recintos")
        } catch {
            self.error = error
        }
        loading = false
    }
}

/// Recintos del catálogo: los que se eligen al crear un evento.
struct PlatformVenuesScreen: View {

    let onOpenVenue: (VenueRow) -> Void

    @StateObject private var viewModel = PlatformVenuesViewModel()
    @ObservedObject private var auth = AuthRepository.shared
    @State private var query = ""

    /// La cara de un recinto es la del evento que lo ocupa; el catálogo no trae foto.
    private var fotos: [String: String] {
        var caras: [String: String] = [:]
        for evento in auth.bootstrap?.events ?? [] {
            if let recinto = evento.venue?.name, let foto = evento.image { caras[recinto] = foto }
        }
        return caras
    }

    private var filtered: [VenueRow] { viewModel.venues.filter { $0.matches(query) } }

    var body: some View {
        content.task { await viewModel.load() }
    }

    @ViewBuilder
    private var content: some View {
        if viewModel.venues.isEmpty {
            if viewModel.loading {
                EbtLoading("Cargando recintos…")
            } else if let error = viewModel.error {
                VenueFailure(error: error) { Task { await viewModel.load(force: true) } }
            } else {
                EbtEmpty("Aún no hay recintos", body: "Aparecerán aquí cuando se carguen.")
            }
        } else {
            list
        }
    }

    private var list: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                EbtBuscador("Buscar por nombre o ciudad", text: $query)
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.vertical, EbtDimens.gapSmall)
                EbtEyebrow(filtered.count == 1 ? "1 recinto" : "\(filtered.count) recintos")
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.vertical, EbtDimens.gapSmall)
                if filtered.isEmpty {
                    EbtEmpty(
                        "Ningún recinto coincide",
                        body: "Prueba con otra palabra o con la ciudad.",
                        actionLabel: "Limpiar",
                        onAction: { query = "" }
                    )
                } else {
                    ForEach(filtered) { venue in
                        RenglonHito(
                            foto: fotos[venue.name],
                            titulo: venue.name,
                            linea: venue.place,
                            cifra: EbtFormat.int(venue.capacity),
                            pie: "lugares"
                        ) { onOpenVenue(venue) }
                    }
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(force: true) }
    }
}

private struct VenueFailure: View {
    let error: Error
    let retry: () -> Void

    var body: some View {
        if error.isForbidden {
            EbtForbidden("los recintos")
        } else if error.isOffline {
            EbtOffline(onRetry: retry)
        } else {
            EbtError(error.toUserMessage(), onRetry: retry)
        }
    }
}

// MARK: - Detalle

final class VenueDetailViewModel: ObservableObject {

    @Published private(set) var detail: VenueDetail?
    @Published private(set) var error: Error?
    @Published private(set) var armando = false
    @Published private(set) var aviso: String?

    @MainActor
    func load(_ id: String) async {
        error = nil
        if detail == nil { detail = Memoria.shared.leer("recinto:\(id)") }
        do {
            let nuevo = try await PlatformRepository().venue(id)
            detail = nuevo
            Memoria.shared.guardar(nuevo, en: "recinto:\(id)")
        } catch {
            self.error = error
        }
    }

    /// Lo mismo que escribir «Hazme este mapa en 3D realista» en el panel.
    @MainActor
    func armar3D(_ id: String) async {
        guard !armando else { return }
        armando = true
        aviso = nil
        do {
            let nuevo = try await PlatformRepository().buildVenue3D(id)
            detail = nuevo
            if nuevo.escena == nil { aviso = "Este plano todavía no alcanza para armar el 3D." }
        } catch {
            aviso = error.toUserMessage()
        }
        armando = false
    }
}

/// Un recinto con su 3D dentro de la app: se gira, se acerca y se prueba la vista
/// desde cada zona. La escena queda fija arriba; si estuviera en el scroll, girar
/// el recinto movería la pantalla.
struct PlatformVenueDetailScreen: View {

    let venueId: String

    @Environment(\.ancho) private var ancho
    @StateObject private var viewModel = VenueDetailViewModel()
    @StateObject private var mando = MandoRecinto()
    @State private var en3D = true
    @State private var zona: String?

    var body: some View {
        content.task { if viewModel.detail == nil { await viewModel.load(venueId) } }
    }

    @ViewBuilder
    private var content: some View {
        if let detail = viewModel.detail {
            if ancho.doble {
                HStack(spacing: 0) {
                    visor(detail).frame(maxWidth: .infinity, maxHeight: .infinity)
                    datos(detail).frame(width: 360)
                }
            } else {
                GeometryReader { geo in
                    VStack(spacing: 0) {
                        visor(detail).frame(height: max(240, geo.size.height * 0.52))
                        datos(detail)
                    }
                }
            }
        } else if let error = viewModel.error {
            VenueFailure(error: error) { Task { await viewModel.load(venueId) } }
        } else {
            EbtLoading("Abriendo el recinto…")
        }
    }

    // MARK: Lo que se ve

    @ViewBuilder
    private func visor(_ detail: VenueDetail) -> some View {
        ZStack(alignment: .bottomTrailing) {
            if en3D, let escena = detail.escena, mando.estado != .falla {
                Recinto3DVista(escena: escena, mando: mando) { zona = $0 }
                    .accessibilityLabel("\(detail.venue.name) en 3D")
                if mando.estado == .cargando {
                    // Sin fondo: una capa opaca encima hace que WebKit deje de dibujar, y la escena avisa «listo» al dibujar.
                    EbtLoading("Armando el recinto en 3D…")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .allowsHitTesting(false)
                } else {
                    botones
                }
            } else {
                PlanoRecintoVista(plano: detail.plano)
                    .padding(EbtDimens.gutter)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .accessibilityLabel("Plano de \(detail.venue.name)")
            }
        }
        .background(EbtColors.surface)
        .clipped()
    }

    private var botones: some View {
        HStack(spacing: 8) {
            boton("rotate.left", "Girar a la izquierda") { mando.girar(-1) }
            boton("rotate.right", "Girar a la derecha") { mando.girar(1) }
            boton("plus.magnifyingglass", "Acercar") { mando.acercar(0.75) }
            boton("minus.magnifyingglass", "Alejar") { mando.acercar(1.33) }
        }
        .padding(12)
    }

    private func boton(_ icono: String, _ texto: String, _ accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: icono)
                .font(.body.weight(.semibold))
                .foregroundStyle(.white)
                .frame(width: 44, height: 44)
                .background(.black.opacity(0.62), in: Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(texto)
    }

    // MARK: Los datos

    private func datos(_ detail: VenueDetail) -> some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: EbtDimens.gap) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(detail.venue.capacity.formatted()) lugares")
                        .font(EbtTipo.cifra)
                        .foregroundStyle(EbtColors.paper)
                    if !detail.venue.place.isEmpty {
                        Text(detail.venue.place).font(.subheadline).foregroundStyle(EbtColors.muted)
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)

                if let escena = detail.escena {
                    if mando.estado == .falla {
                        nota("Este equipo no pudo abrir el 3D. Te mostramos el plano.")
                    } else {
                        vistas(escena)
                    }
                } else {
                    EbtCard {
                        EbtSectionHeader("Todavía no tiene 3D", subtitle: "Se arma solo a partir de su plano.")
                        EbtPrimaryButton("Armar en 3D", isLoading: viewModel.armando) {
                            Task { await viewModel.armar3D(venueId) }
                        }
                        .padding(.top, EbtDimens.gap)
                    }
                    .padding(.horizontal, EbtDimens.gutter)
                }
                if let aviso = viewModel.aviso { nota(aviso) }
                if !detail.zones.isEmpty { zonas(detail.zones) }
            }
            .padding(.vertical, EbtDimens.gutter)
        }
    }

    private func nota(_ texto: String) -> some View {
        Text(texto)
            .font(.subheadline)
            .foregroundStyle(EbtColors.muted)
            .padding(.horizontal, EbtDimens.gutter)
    }

    /// Plano, recinto completo o la vista desde una zona.
    private func vistas(_ escena: EscenaRecinto) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                EbtFilterChip("Todo el recinto", isSelected: en3D && zona == nil) { mirar(nil) }
                ForEach(escena.zonas) { z in
                    EbtFilterChip(z.nombre, isSelected: en3D && zona == z.id) { mirar(z.id) }
                }
                EbtFilterChip("Plano", isSelected: !en3D) { en3D = false }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private func mirar(_ id: String?) {
        zona = id
        if en3D { mando.ver(id) } else { mando.estado = .cargando; zona = nil; en3D = true }
    }

    private func zonas(_ lista: [VenueZone]) -> some View {
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            EbtSectionHeader("Zonas").padding(.horizontal, EbtDimens.gutter)
            EbtCard(padding: 0) {
                VStack(spacing: 0) {
                    ForEach(lista) { z in
                        if z.id != lista.first?.id { EbtDivider().padding(.leading, 40) }
                        HStack(spacing: 12) {
                            Circle().fill(PlanoRecinto.color(z.color)).frame(width: 12, height: 12)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(z.name).font(.subheadline.weight(.medium)).foregroundStyle(EbtColors.paper)
                                if let detalle = z.detalle {
                                    Text(detalle).font(.footnote).foregroundStyle(EbtColors.muted)
                                }
                            }
                            Spacer(minLength: 8)
                            Text(z.capacity.formatted())
                                .font(.subheadline.weight(.semibold).monospacedDigit())
                                .foregroundStyle(EbtColors.paper)
                        }
                        .padding(.horizontal, 16)
                        .frame(minHeight: 48)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }
}
