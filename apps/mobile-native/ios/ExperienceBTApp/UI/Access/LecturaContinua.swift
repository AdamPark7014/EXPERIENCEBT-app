import Foundation

/// Un código leído, con la puerta tal como estaba en ese momento: cambiar de
/// zona o de sentido después no cambia a dónde cuenta lo ya leído.
struct Lectura: Equatable, Sendable {
    let codigo: String
    let zona: String?
    let estacion: String
    let sentido: String
    let leidoEn: Date

    /// Boleto al que pertenece. El QR de la app cambia de contenido cada 15 s,
    /// pero trae siempre el mismo `t`; un código impreso se identifica solo.
    let boleto: String

    init(codigo: String, zona: String?, estacion: String, sentido: String, leidoEn: Date) {
        self.codigo = codigo
        self.zona = zona
        self.estacion = estacion
        self.sentido = sentido
        self.leidoEn = leidoEn
        self.boleto = Self.boleto(de: codigo)
    }

    static func boleto(de codigo: String) -> String {
        guard codigo.hasPrefix("{"),
              let objeto = try? JSONSerialization.jsonObject(with: Data(codigo.utf8)) as? [String: Any],
              let id = objeto["t"] as? String, !id.isEmpty else { return codigo }
        return "t:" + id
    }
}

/// La regla de la puerta: qué lectura se manda, cuál espera y cuál se ignora.
///
/// - Un código distinto se acepta siempre, haya o no un veredicto en pantalla.
/// - Viaja una sola petición a la vez. Lo que se lea mientras tanto espera su
///   turno en orden, así ningún veredicto se atribuye a otra persona.
/// - El mismo boleto no se manda otra vez mientras siga frente a la cámara, ni
///   en los 2 segundos siguientes.
/// - Si no pasó, solo se filtra ese mismo contenido: un QR vencido que el
///   teléfono ya renovó se vuelve a intentar enseguida.
///
/// No sabe de cámaras, red ni pantallas: recibe la hora y contesta.
struct LecturaContinua: Sendable {

    enum Decision: Equatable, Sendable {
        /// Se manda ya.
        case enviar(Lectura)
        /// Quedó formada detrás de la que viaja.
        case espera
        /// El mismo boleto otra vez; se cuenta una sola vez por ráfaga.
        case repetida
        case ignorar
    }

    enum Resultado: Sendable {
        /// Pasó, o quedó guardada para enviarse: no se vuelve a mandar.
        case hecha
        /// El servidor la rechazó.
        case rechazada
        /// No hubo respuesta útil: se puede reintentar sin quitar el boleto.
        case fallo
    }

    static let ventana: TimeInterval = 2
    static let lugares = 3

    private struct Vista: Sendable {
        var codigo: String
        var ultima: Date
        var resultado: Resultado?
        var contada = false
    }

    private(set) var enCurso: Lectura?
    private(set) var formadas: [Lectura] = []
    private var vistas: [String: Vista] = [:]

    /// Una lectura de la cámara.
    mutating func leer(_ lectura: Lectura) -> Decision {
        let ahora = lectura.leidoEn
        if var vista = vistas[lectura.boleto], filtra(vista, lectura) {
            // Un fallo se puede reintentar a los 2 s aunque no se mueva el boleto.
            if vista.resultado != .fallo { vista.ultima = ahora }
            // Mientras viaja o espera es la misma lectura, no una repetida.
            let cuenta = vista.resultado != nil && vista.resultado != .fallo && !vista.contada
            if cuenta { vista.contada = true }
            vistas[lectura.boleto] = vista
            return cuenta ? .repetida : .ignorar
        }
        // Sin lugar no se marca como vista: la cámara la vuelve a leer enseguida.
        guard formadas.count < Self.lugares else { return .ignorar }
        return aceptar(lectura)
    }

    /// Un código tecleado: el operador lo pidió, no pasa por el filtro.
    mutating func teclear(_ lectura: Lectura) -> Decision {
        if enCurso?.boleto == lectura.boleto || formadas.contains(where: { $0.boleto == lectura.boleto }) { return .ignorar }
        return aceptar(lectura)
    }

    /// Llegó la respuesta de la que viajaba.
    mutating func terminar(_ resultado: Resultado, ahora: Date) {
        guard let lectura = enCurso else { return }
        enCurso = nil
        vistas[lectura.boleto] = Vista(codigo: lectura.codigo, ultima: ahora, resultado: resultado)
    }

    /// La que sigue, si ya nadie viaja.
    mutating func siguiente() -> Lectura? {
        guard enCurso == nil, !formadas.isEmpty else { return nil }
        let lectura = formadas.removeFirst()
        enCurso = lectura
        return lectura
    }

    /// Cambió la zona o el sentido: el mismo boleto ya es otra operación.
    mutating func olvidarVistas() {
        let vivas = Set(([enCurso].compactMap { $0 } + formadas).map(\.boleto))
        vistas = vistas.filter { vivas.contains($0.key) }
    }

    /// La cuenta perdió el permiso: nada de lo formado se manda.
    mutating func vaciar() {
        enCurso = nil
        formadas = []
        vistas = [:]
    }

    private func filtra(_ vista: Vista, _ lectura: Lectura) -> Bool {
        guard let resultado = vista.resultado else { return true }
        guard lectura.leidoEn.timeIntervalSince(vista.ultima) < Self.ventana else { return false }
        return resultado == .hecha || vista.codigo == lectura.codigo
    }

    private mutating func aceptar(_ lectura: Lectura) -> Decision {
        let ahora = lectura.leidoEn
        vistas = vistas.filter { $0.value.resultado == nil || ahora.timeIntervalSince($0.value.ultima) < Self.ventana }
        vistas[lectura.boleto] = Vista(codigo: lectura.codigo, ultima: ahora, resultado: nil)
        if enCurso == nil, formadas.isEmpty {
            enCurso = lectura
            return .enviar(lectura)
        }
        formadas.append(lectura)
        return .espera
    }
}
