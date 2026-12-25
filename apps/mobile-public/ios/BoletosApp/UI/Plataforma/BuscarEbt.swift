import SwiftUI

/// Toda la cartelera: por nombre, lugar o ciudad, y con filtros de categoría y de lo guardado.
struct Buscar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    @State private var busca = ""
    /// `nil` mientras busca.
    @State private var hallados: [Evento]?
    @State private var fallo = false

    private var texto: String { busca.trimmingCharacters(in: .whitespaces) }
    private func guardado(_ e: Evento) -> Bool { modelo.esFavorito(host: modelo.hostDe(e), slug: e.slug) }

    private var lista: [Evento]? {
        guard let base = texto.isEmpty ? modelo.cartelera.eventos : hallados else { return nil }
        guard let f = modelo.filtroBuscar else { return base }
        return f == Modelo.guardados ? base.filter(guardado) : base.filter { $0.category?.uppercased() == f }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                TituloPantalla("Buscar").padding(.horizontal, Medida.margen)
                CampoBuscar(texto: $busca).frame(maxWidth: 640).padding(.horizontal, Medida.margen).padding(.top, Medida.m)
                filtros.padding(.vertical, Medida.l)
                resultado.padding(.horizontal, Medida.margen)
            }
            .padding(.bottom, Medida.xl)
        }
        .scrollDismissesKeyboard(.immediately)
        .background(p.fondo)
        .refreshable { await modelo.recargar() }
        #if DEBUG
        .onAppear { if let b = UserDefaults.standard.string(forKey: "busca") { busca = b } }
        #endif
        // Espera a que deje de escribir; al teclear otra letra la búsqueda anterior se cancela.
        .task(id: texto) {
            hallados = nil
            fallo = false
            guard !texto.isEmpty else { return }
            try? await Task.sleep(for: .milliseconds(300))
            guard !Task.isCancelled else { return }
            do {
                let r = try await modelo.buscarEventos(texto)
                if !Task.isCancelled { hallados = r }
            } catch {
                if !Task.isCancelled { fallo = true }
            }
        }
    }

    @ViewBuilder private var filtros: some View {
        let claves = modelo.categorias.map(\.key)
        let hayGuardados = modelo.cartelera.eventos.contains(where: guardado)
        if claves.count >= 2 || hayGuardados || modelo.filtroBuscar != nil {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Medida.s) {
                    chip("Todo", nil)
                    if hayGuardados || modelo.filtroBuscar == Modelo.guardados { chip("Guardados", Modelo.guardados) }
                    ForEach(claves, id: \.self) { chip(ChipsCategoria.nombre($0), $0) }
                }
            }
            .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
            .sensoryFeedback(.selection, trigger: modelo.filtroBuscar)
        }
    }

    private func chip(_ titulo: String, _ filtro: String?) -> some View {
        let activa = modelo.filtroBuscar == filtro
        return Button { modelo.filtroBuscar = filtro } label: {
            Text(titulo).font(activa ? Tipo.renglon() : Tipo.fila())
                .foregroundStyle(activa ? p.superficie : p.texto)
                .padding(.horizontal, Medida.l).frame(minHeight: 44)
                .background(Capsule().fill(activa ? p.texto : p.superficie))
                .contentShape(Capsule())
        }
        .buttonStyle(Presionable())
        .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
    }

    private var cargando: Bool { if case .cargando = modelo.cartelera { return true }; return false }
    private var sinCartelera: Bool { if case .error = modelo.cartelera { return true }; return false }

    @ViewBuilder private var resultado: some View {
        if fallo || (texto.isEmpty && sinCartelera) {
            FranjaInfo(icono: "wifi.slash", titulo: "No pudimos buscar", detalle: "Revisa tu conexión y escribe de nuevo.")
        } else if let lista, !(lista.isEmpty && cargando) {
            if lista.isEmpty, texto.isEmpty, modelo.hayMasEventos, modelo.filtroBuscar != Modelo.guardados {
                // El filtro no halló nada en lo ya bajado, pero la cartelera sigue.
                EsqueletoCartelera().task(id: modelo.cartelera.eventos.count) { await modelo.cargarMasEventos() }
            } else if lista.isEmpty {
                VStack(alignment: .leading, spacing: Medida.xs) {
                    Text(vacio.0).font(Tipo.seccion()).foregroundStyle(p.texto)
                    Text(vacio.1).font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                }
                .fixedSize(horizontal: false, vertical: true)
            } else {
                // Sin texto se hojea con fotos; con texto, una lista que se compara de corrido.
                ListaCartelera(eventos: lista, conFotos: texto.isEmpty && lista.count > 1 && letra < .xxxLarge)
                // La página siguiente se pide al llegar al final.
                if texto.isEmpty, modelo.hayMasEventos {
                    ProgressView().frame(maxWidth: .infinity).padding(Medida.l)
                        .task(id: modelo.cartelera.eventos.count) { await modelo.cargarMasEventos() }
                }
            }
        } else {
            EsqueletoCartelera()
        }
    }

    private var vacio: (String, String) {
        if !texto.isEmpty {
            return ("Nada con «\(texto)»", modelo.filtroBuscar == nil ? "Prueba con el nombre del evento, el lugar o la ciudad."
                                                                        : "Quita el filtro para buscar en toda la cartelera.")
        }
        if modelo.filtroBuscar == Modelo.guardados {
            return ("No has guardado eventos", "Toca el corazón de un evento y lo encuentras aquí. Si aún no abre su venta, te avisamos.")
        }
        if modelo.filtroBuscar != nil { return ("Sin eventos en esta categoría", "Toca «Todo» para ver la cartelera completa.") }
        return ("Aún no hay eventos a la venta", "Los que se publiquen aparecerán aquí.")
    }
}
