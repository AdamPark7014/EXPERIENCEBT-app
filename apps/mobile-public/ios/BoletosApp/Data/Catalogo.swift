import Foundation

/// Lo único fijo de la app: el host de la Feria (cliente 1) y su copia empaquetada.
///
/// Desde la ronda 9 la app se pinta con la `ConfigCliente` de cada host (`Data/Cliente/`). El texto editorial que
/// aquí vivía (atracciones, vivencias, preguntas, beneficios) pasó a `Resources/Clientes/{host}.json`, la copia que
/// trae cada build para abrir igual sin red y en el primer arranque.
enum Catalogo {
    static let hostFeria = "feriapuebla.experiencebt.com.mx"

    /// La Feria tal como viene en la build (sin red).
    static var feria: ConfigCliente { RepositorioCliente.empaquetada(hostFeria) }
}
