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

    /// Título grande del resultado a pantalla completa.
    var title: String {
        switch self {
        case .admitted: return "ADMITIDO"
        case .exited: return "SALIDA REGISTRADA"
        case .alreadyInside: return "YA ESTÁ DENTRO"
        case .notInside: return "NO ESTÁ DENTRO"
        case .zoneFull: return "ZONA LLENA"
        case .zoneRequired: return "FALTA ZONA"
        case .invalid: return "QR INVÁLIDO"
        case .notFound: return "NO EXISTE"
        case .offlineQueued: return "EN COLA"
        case .error: return "NO SE PUDO VALIDAR"
        }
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
        case .invalid: return "Inválido"
        case .notFound: return "No existe"
        case .offlineQueued: return "En cola"
        case .error: return "Error"
        }
    }

    /// Verde solo cuando el servidor confirmó. Lo encolado va en ámbar a
    /// propósito: nadie sabe todavía si ese boleto entra, y pintarlo de verde es
    /// mentirle al de la puerta.
    var tone: EbtTone {
        switch self {
        case .admitted, .exited: return .success
        case .offlineQueued: return .warning
        default: return .danger
        }
    }
}

func accessDirectionLabel(_ direction: String) -> String {
    direction == AccessDirection.exit ? "Salida" : "Entrada"
}

/// Texto y color de la barra de estado que la puerta ve siempre.
func accessSyncBar(_ status: SyncStatus) -> (text: String, tone: EbtTone) {
    switch status.state {
    case .offline:
        return (status.pending > 0 ? "Sin conexión · \(status.pending) por enviar" : "Sin conexión", .warning)
    case .syncing:
        return (status.pending > 0 ? "Sincronizando… \(status.pending) pendientes" : "Sincronizando…", .info)
    case .synced:
        return ("Al día", .success)
    case .online:
        return status.pending > 0
            ? ("En línea · \(status.pending) por enviar · toca para reenviar", .warning)
            : ("En línea", .success)
    }
}
