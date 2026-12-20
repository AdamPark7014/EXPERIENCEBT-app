import Foundation

/// «Para ti» (ronda 9 §3.5): la cartelera cargada ordenada por lo que el comprador ya mostró que le gusta, sin IA ni
/// red. Mismo criterio que `Cartelera.paraTi` de Android: de los eventos guardados y de los de su cartera (llaves
/// `host|slug`) se toman su categoría y su organizador; un evento suma 2 por categoría y 3 por organizador que
/// coincidan (el organizador solo cuenta si la cartelera tiene más de uno). Fuera lo ya guardado o comprado y lo que
/// ya pasó o se canceló. Con menos de `minimo` eventos con señal no hay sección.
enum ParaTi {
    static func ordenar(
        _ eventos: [Evento],
        host: String,
        guardados: Set<String>,
        comprados: Set<String>,
        limite: Int = 8,
        minimo: Int = 2
    ) -> [Evento] {
        func llave(_ e: Evento) -> String { Favoritos.clave(host: host, slug: e.slug) }
        func organizador(_ e: Evento) -> String { (e.organization?.name ?? host).lowercased() }
        let conocidos = guardados.union(comprados)
        let semillas = eventos.filter { conocidos.contains(llave($0)) }
        guard !semillas.isEmpty else { return [] }
        let categorias = Set(semillas.compactMap { $0.category?.uppercased() })
        let organizadores = Set(semillas.map(organizador))
        let variosOrganizadores = Set(eventos.map(organizador)).count > 1
        let fuera: Set<String> = ["PAST", "CANCELLED"]

        var puntuados: [(indice: Int, evento: Evento, puntos: Int)] = []
        for (i, e) in eventos.enumerated() {
            guard !conocidos.contains(llave(e)) else { continue }
            guard !fuera.contains((e.sale?.state ?? "").uppercased()), (e.status ?? "").uppercased() != "CANCELLED" else { continue }
            var puntos = 0
            if let c = e.category?.uppercased(), categorias.contains(c) { puntos += 2 }
            if variosOrganizadores, organizadores.contains(organizador(e)) { puntos += 3 }
            if puntos > 0 { puntuados.append((i, e, puntos)) }
        }
        guard puntuados.count >= minimo else { return [] }
        // Empate: lo que se puede comprar ya, luego lo más próximo; el orden de la API decide al final.
        puntuados.sort { a, b in
            if a.puntos != b.puntos { return a.puntos > b.puntos }
            if a.evento.puedeComprar != b.evento.puedeComprar { return a.evento.puedeComprar }
            let fa = a.evento.startsAt ?? .distantFuture, fb = b.evento.startsAt ?? .distantFuture
            if fa != fb { return fa < fb }
            return a.indice < b.indice
        }
        return puntuados.prefix(limite).map(\.evento)
    }
}
