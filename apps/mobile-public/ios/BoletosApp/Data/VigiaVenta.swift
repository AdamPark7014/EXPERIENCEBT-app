import Foundation

/// La hora del servidor, aunque el telefono tenga mal la suya: cada respuesta trae su `Date` y desde ahi se cuenta con
/// el cronometro del sistema, que no cambia si alguien mueve el reloj. Espejo de `VigiaVenta.kt`.
enum RelojServidor {
    private static let candado = NSLock()
    nonisolated(unsafe) private static var marca: (servidor: Date, cronometro: ContinuousClock.Instant)?

    private static let formato: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "GMT")
        f.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"
        return f
    }()

    static func anotar(_ respuesta: HTTPURLResponse) {
        guard let texto = respuesta.value(forHTTPHeaderField: "Date") else { return }
        guard let fecha = formato.date(from: texto) else { return }
        candado.withLock { marca = (fecha, .now) }
    }

    /// Un vencimiento que dio la API, dicho en la hora de este teléfono: las cuentas regresivas usan su reloj.
    static func enTelefono(_ limite: Date?) -> Date? { limite.map { Date.now.addingTimeInterval($0.timeIntervalSince(ahora)) } }

    static var ahora: Date {
        candado.withLock {
            guard let marca else { return .now }
            let paso = marca.cronometro.duration(to: .now).components
            return marca.servidor.addingTimeInterval(Double(paso.seconds) + Double(paso.attoseconds) / 1e18)
        }
    }
}

/// Cuando volver a preguntar por la venta de un evento, para que la pantalla abierta cambie sola al dar la hora.
enum VigiaVenta {
    /// Segundos entre preguntas si ya dio la hora y la venta sigue cerrada: unos diez minutos en total.
    private static let reintentos: [Double] = [2, 3, 5, 8, 10, 15, 20] + Array(repeating: 30, count: 18)

    static func reintento(_ n: Int) -> Double? { reintentos.indices.contains(n) ? reintentos[n] : nil }

    /// El siguiente cambio que aun no pasa: la hora que da la API, la cuenta regresiva del promotor o la apertura.
    static func proximo(_ e: Evento, ahora: Date) -> Date? {
        [e.sale?.nextChangeAt, e.sale?.countdownTo, e.salesStartAt].compactMap { $0 }.filter { $0 > ahora }.min()
    }

    /// La copia que se ve es de antes de la hora: hay que preguntar ya.
    static func atrasada(_ e: Evento, ahora: Date) -> Bool { e.sale?.nextChangeAt.map { $0 <= ahora } ?? false }

    static func falta(_ cambio: Date?) -> Double? { cambio.map { max(0, $0.timeIntervalSince(RelojServidor.ahora)) } }
}

extension Modelo {
    /// Al llegar la hora de la venta vuelve a pedir el evento, sin que nadie recargue: «La venta abre el…» pasa a poder
    /// comprar, y si la fila esta encendida «Pagar» forma. La hora es la del servidor. `ya` pregunta sin esperar.
    func vigilarVenta(ya: Bool = false) {
        vigia?.cancel()
        vigia = nil
        guard !demoCliente, let inicial = carga.evento else { return }
        let host = hostCompra
        vigia = Task { [weak self] in
            var cambio = VigiaVenta.proximo(inicial, ahora: RelojServidor.ahora)
            var dioLaHora = VigiaVenta.atrasada(inicial, ahora: RelojServidor.ahora)
            var espera = 0.0
            if !dioLaHora, !(ya && !inicial.puedeComprar) {
                guard let falta = VigiaVenta.falta(cambio) else { return }
                espera = falta
            }
            var intento = 0
            while true {
                // Cada telefono pregunta en un momento distinto: a la hora de abrir hay miles esperando.
                do { try await Task.sleep(for: .seconds(espera + .random(in: 0.2...2))) } catch { return }
                if let cambio, cambio <= RelojServidor.ahora { dioLaHora = true }
                let nuevo = try? await Api(host: host).cargarEvento(inicial.slug)
                guard !Task.isCancelled, let self, self.carga.evento?.id == inicial.id, self.hostCompra == host else { return }
                if let nuevo {
                    let pago = await self.pagoOPedirlo(nuevo, host: host)
                    guard !Task.isCancelled, self.carga.evento?.id == inicial.id, self.hostCompra == host else { return }
                    self.eventoVistoEn = .now
                    self.carga = .listo(nuevo, pago)
                    await self.revisarAvisos(nuevo)
                    cambio = VigiaVenta.proximo(nuevo, ahora: RelojServidor.ahora)
                    // Ya abrió, o el promotor movió la apertura: no hay por qué insistir.
                    if self.carga.seVende || (cambio != nil && !nuevo.puedeComprar) { dioLaHora = false }
                }
                // Dio la hora y sigue cerrada, o no hubo respuesta: se insiste un rato.
                if dioLaHora || nuevo == nil {
                    guard let otra = VigiaVenta.reintento(intento) else { return }
                    intento += 1
                    espera = otra
                } else {
                    intento = 0
                    guard let falta = VigiaVenta.falta(cambio) else { return }
                    espera = falta
                }
            }
        }
    }

    /// Las tarjetas de la cartelera dicen «Abre el…»: al pasar la hora de cualquiera, se vuelve a pedir la lista.
    func vigilarCartelera() {
        vigiaCartelera?.cancel()
        vigiaCartelera = nil
        let lista = cartelera.eventos
        guard !demoCliente, plataforma || lista.count > 1 else { return }
        guard let falta = VigiaVenta.falta(lista.filter { !$0.puedeComprar }.compactMap { $0.sale?.nextChangeAt }.min()) else { return }
        vigiaCartelera = Task { [weak self] in
            do { try await Task.sleep(for: .seconds(falta + .random(in: 0.5...5))) } catch { return }
            // En otra tarea: al terminar, la lista nueva vuelve a armar esta espera y la cancela.
            Task { [weak self] in await self?.cargarCartelera() }
        }
    }
}
