import Foundation

/// Sentido del paso. La API los espera en mayúsculas y así viajan en
/// `ScanRequest.direction`. Espejo de `DIRECTION_ENTRY` / `DIRECTION_EXIT`.
enum AccessDirection {
    static let entry = "ENTRY"
    static let exit = "EXIT"

    static func normalized(_ raw: String?) -> String {
        (raw ?? "").uppercased() == exit ? exit : entry
    }
}

/// `QueuedOp.kind` de un escaneo que no se pudo enviar.
let queueKindScan = "scan"

extension ScanVerdict {

    /// Título grande del resultado.
    var title: String {
        switch self {
        case .admitted: return "Adelante"
        case .exited: return "Salida registrada"
        case .alreadyInside: return "Ya está dentro"
        case .notInside: return "No está dentro"
        case .zoneFull: return "Zona llena"
        case .zoneRequired: return "Falta elegir la zona"
        case .tooEarly: return "Aún no abren las puertas"
        case .invalid: return "QR inválido"
        case .notFound: return "No existe"
        case .alreadyLeft: return "Ya salió"
        case .denied: return "Boleto rechazado"
        case .offlineQueued: return "Guardado sin red"
        case .error: return "No se pudo validar"
        }
    }

    /// No es un rechazo: la persona pasa, sale o queda anotada.
    var pasa: Bool { self == .admitted || self == .exited || self == .offlineQueued }

    /// Cuánto se queda en pantalla si nadie más llega, en nanosegundos.
    var aLaVista: UInt64 {
        #if DEBUG
        // El recorrido de capturas tarda más que un veredicto en tomar la foto.
        if ProcessInfo.processInfo.environment["EBT_CAPTURAS"] != nil { return 6_000_000_000 }
        #endif
        switch self {
        case .admitted, .exited: return 700_000_000
        case .offlineQueued: return 1_500_000_000
        default: return 2_500_000_000
        }
    }

    var paraLaRegla: LecturaContinua.Resultado {
        if pasa { return .hecha }
        return self == .error ? .fallo : .rechazada
    }

    /// Etiqueta corta para las filas del historial.
    var chip: String {
        switch self {
        case .admitted: return "Admitido"
        case .exited: return "Salida"
        case .alreadyInside: return "Ya dentro"
        case .notInside: return "No está dentro"
        case .zoneFull: return "Zona llena"
        case .zoneRequired: return "Falta zona"
        case .tooEarly: return "Aún no abre"
        case .invalid: return "Inválido"
        case .notFound: return "No existe"
        case .alreadyLeft: return "Ya salió"
        case .denied: return "Rechazado"
        case .offlineQueued: return "En cola"
        case .error: return "Error"
        }
    }

    /// Verde solo cuando el servidor confirmó la entrada; una salida va en azul. Lo encolado va en ámbar a
    /// propósito: nadie sabe todavía si ese boleto entra, y pintarlo de verde es
    /// mentirle al de la puerta.
    var tone: EbtTone {
        switch self {
        case .admitted: return .success
        case .exited: return .info
        // El boleto es bueno: solo llegó antes de tiempo.
        case .offlineQueued, .tooEarly: return .warning
        default: return .danger
        }
    }
}

func accessDirectionLabel(_ direction: String) -> String {
    direction == AccessDirection.exit ? "Salida" : "Entrada"
}

/// Aviso de red de la puerta; `nil` si todo está bien.
func accessSyncBar(_ status: SyncStatus) -> (text: String, tone: EbtTone)? {
    switch status.state {
    case .offline:
        return (status.pending > 0 ? "Sin conexión · \(status.pending) por enviar" : "Sin conexión · las lecturas se guardan", .warning)
    case .syncing:
        return (status.pending > 0 ? "Enviando \(status.pending) lecturas guardadas…" : "Enviando lo guardado…", .info)
    case .synced:
        return nil
    case .online:
        return status.pending > 0 ? ("\(status.pending) por enviar · toca para reenviar", .warning) : nil
    }
}
