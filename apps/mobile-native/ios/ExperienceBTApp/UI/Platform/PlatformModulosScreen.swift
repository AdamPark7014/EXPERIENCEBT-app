import SwiftUI

/// Todo lo que ExperienceBT administra: buscar, los favoritos con sus datos y los demás módulos.
/// Espejo de `PlatformModulosScreen.kt`.
struct PlatformModulosScreen: View {

    @ObservedObject var viewModel: PlatformHomeViewModel
    let onOpen: (String) -> Void
    let onOpenEvent: (String) -> Void
    let onOpenClient: (String) -> Void
    let onNewEvent: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared

    @State private var buscado = ""
    @State private var editando = false
    @State private var guardados: [String]?

    private static let deEntrada = ["events", "accounting", "orders"]
    private static let modulos = ModuleCatalog.platformGroups.flatMap(\.modules).filter { $0.key != "home" }
    private static let nuevoEvento = ModuleDef("nuevo-evento", "Nuevo evento", "mod-calendario", "")

    private var state: PlatformHomeUiState { viewModel.state }
    private var usuario: String? { auth.bootstrap?.user.id }
    private var eventos: [EventCard] { auth.bootstrap?.events ?? [] }
    private var hitos: [HitoEvento] { HitoEvento.proximos(eventos, organizationId: scope.selected) }

    private var favoritos: [String] {
        let validos = (guardados ?? Self.deEntrada).filter { clave in Self.modulos.contains { $0.key == clave } }
        return validos.isEmpty ? Self.deEntrada : validos
    }

    var body: some View {
        let hitos = hitos
        PantallaConFoto(titulo: "Módulos", onRefresh: { await viewModel.refresh() }) {
            PortadaModulos(titulo: "Módulos", evento: hitos.first?.evento) {
                BuscadorVidrio(texto: $buscado, ayuda: "Módulo, evento, cliente o folio", onBuscar: enVentas)
            }
        } contenido: {
            if aguja.isEmpty { entrada(hitos) } else { resultados }
        }
        .task(id: scope.selected) { await viewModel.load(organizationId: scope.selected) }
        .task(id: usuario) { guardados = Favoritos.leer(usuario, "plataforma") }
        .sheet(isPresented: $editando) {
            HojaFavoritos(modulos: Self.modulos, elegidos: favoritos) { claves in
                Favoritos.guardar(claves, usuario, "plataforma")
                guardados = claves
                editando = false
            } onCerrar: {
                editando = false
            }
        }
    }

    // MARK: Entrada

    @ViewBuilder
    private func entrada(_ hitos: [HitoEvento]) -> some View {
        let claves = favoritos
        TituloConAccion(texto: "Favoritos", accion: "Editar") { editando = true }
            .padding(.bottom, 4)
        MosaicoFavoritos(claves: claves, alta: hitos.isEmpty ? nil : "events") { clave in
            if clave == "events", !hitos.isEmpty {
                FichaProximos(hitos: hitos, onAbrir: onOpenEvent)
            } else if let modulo = Self.modulos.first(where: { $0.key == clave }) {
                ficha(modulo)
            }
        }
        TituloConAccion(texto: "Todos")
            .padding(.top, 24)
            .padding(.bottom, 12)
        // Los favoritos ya están arriba; los eventos sí se repiten: su ficha abre uno, no la lista.
        RejillaModulos(modulos: Self.modulos.filter { !claves.contains($0.key) || $0.key == "events" } + [Self.nuevoEvento]) { clave in
            if clave == Self.nuevoEvento.key { onNewEvent() } else { onOpen(clave) }
        }
    }

    @ViewBuilder
    private func ficha(_ modulo: ModuleDef) -> some View {
        if modulo.key == "accounting", let mes = state.executive?.revenue {
            Ficha(modulo.label, "\(EbtFormat.moneyCorto(mes)) en \(EbtFormat.mes())", fondo: .marca, onAbrir: { onOpen(modulo.key) }) {
                if state.dias.count > 1 { BarrasFicha(valores: state.dias.suffix(14).map(\.valor)) }
            }
        } else if modulo.key == "orders", let compras = state.compras, compras.total > 0 {
            Ficha(modulo.label, "\(EbtFormat.int(compras.cuenta(.pagada))) de \(EbtFormat.int(compras.total)) se pagaron", fondo: .negro, onAbrir: { onOpen(modulo.key) }) {
                BarraCompras(resumen: compras, alto: 10)
                    .padding(.horizontal, 15)
                    .padding(.top, 20)
                    .frame(maxHeight: .infinity, alignment: .top)
            }
        } else {
            Ficha(modulo.label, modulo.blurb, icono: modulo.icon, onAbrir: { onOpen(modulo.key) })
        }
    }

    // MARK: Búsqueda

    private var aguja: String { Self.plano(buscado.trimmingCharacters(in: .whitespacesAndNewlines)) }

    private static func plano(_ texto: String) -> String {
        texto.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es_MX"))
    }

    private func enVentas() {
        let texto = buscado.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !texto.isEmpty else { return }
        scope.ventaBuscada = texto
        buscado = ""
        onOpen("orders")
    }

    @ViewBuilder
    private var resultados: some View {
        let q = aguja
        let deModulos = Self.modulos.filter { Self.plano("\($0.label) \($0.blurb)").contains(q) }
        let deEventos = Array(eventos.filter { Self.plano("\($0.title) \($0.venue?.name ?? "") \($0.organization.name)").contains(q) }.prefix(12))
        let deClientes = Array(scope.orgs.filter { Self.plano($0.name).contains(q) }.prefix(8))
        VStack(alignment: .leading, spacing: 14) {
            if !deModulos.isEmpty { RejillaModulos(modulos: deModulos, onAbrir: onOpen) }
            if !deEventos.isEmpty {
                VStack(alignment: .leading, spacing: 0) {
                    TituloConAccion(texto: "Eventos")
                    ForEach(deEventos) { evento in
                        EbtRow(
                            title: evento.title,
                            subtitle: [EbtFormat.eventDate(evento.startsAt, en: evento.timezone), evento.organization.name].joinedNonEmpty(),
                            foto: evento.image ?? "",
                            action: { onOpenEvent(evento.id) }
                        ) { EmptyView() }
                    }
                }
            }
            if !deClientes.isEmpty {
                VStack(alignment: .leading, spacing: 0) {
                    TituloConAccion(texto: "Clientes")
                    ForEach(deClientes) { cliente in
                        EbtRow(title: cliente.name, avatar: cliente.name, action: { onOpenClient(cliente.id) }) { EmptyView() }
                    }
                }
            }
            if deModulos.isEmpty && deEventos.isEmpty && deClientes.isEmpty {
                EbtEmpty("Nada con ese nombre", body: "Puede ser un folio, un comprador o un correo.", actionLabel: "Buscar en Ventas", onAction: enVentas)
            } else {
                EbtRow(title: "Buscar «\(buscado)» en Ventas", subtitle: "Folio, comprador o correo", icon: "mod-ventas", action: enVentas) { EmptyView() }
            }
        }
    }
}
