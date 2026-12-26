import Foundation

/// Ajustes de la puerta. Espejo de `ScanSettings` de Android.
struct ScanSettings: Equatable, Sendable {
    var zoneId: String?
    /// Hay algo guardado para este evento, aunque sea «Todo el recinto».
    var zonaElegida: Bool
    var station: String
    var direction: String
    var torch: Bool
    var sound: Bool

    init(
        zoneId: String? = nil,
        zonaElegida: Bool = false,
        station: String = "",
        direction: String = AccessDirection.entry,
        torch: Bool = false,
        sound: Bool = true
    ) {
        self.zoneId = zoneId
        self.zonaElegida = zonaElegida
        self.station = station
        self.direction = direction
        self.torch = torch
        self.sound = sound
    }
}

/// Zona y estación se recuerdan POR EVENTO: el mismo teléfono trabaja hoy la
/// puerta A de un evento y mañana la B de otro, y volver a elegir a mano en cada
/// turno es donde se cuelan los errores. Dirección, linterna y sonido son del
/// dispositivo, no del evento. Espejo de `ScanPrefs.kt`.
enum ScanPrefs {

    private static let prefix = "ebt_access_scan."
    private static let directionKey = prefix + "direction"
    private static let torchKey = prefix + "torch"
    private static let soundKey = prefix + "sound"
    private static let todas = "*"

    private static func zoneKey(_ eventId: String) -> String { prefix + "zone_" + eventId }
    private static func stationKey(_ eventId: String) -> String { prefix + "station_" + eventId }

    /// - Parameter defaultStation: `EventCard.station` del bootstrap, lo que el
    ///   evento ya tenía asignado a esta cuenta.
    static func load(eventId: String, defaultStation: String) -> ScanSettings {
        let defaults = UserDefaults.standard
        let storedStation = defaults.string(forKey: stationKey(eventId))?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let storedZone = defaults.string(forKey: zoneKey(eventId))?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return ScanSettings(
            zoneId: (storedZone?.isEmpty ?? true) || storedZone == todas ? nil : storedZone,
            zonaElegida: storedZone?.isEmpty == false,
            station: (storedStation?.isEmpty ?? true) ? defaultStation : (storedStation ?? ""),
            direction: defaults.string(forKey: directionKey) == AccessDirection.exit
                ? AccessDirection.exit
                : AccessDirection.entry,
            torch: defaults.bool(forKey: torchKey),
            // Sin valor guardado el sonido va encendido: en puerta es la señal
            // que se percibe sin mirar la pantalla.
            sound: defaults.object(forKey: soundKey) as? Bool ?? true
        )
    }

    static func setZone(eventId: String, zoneId: String?) {
        let clean = zoneId?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        UserDefaults.standard.set(clean.isEmpty ? todas : clean, forKey: zoneKey(eventId))
    }

    static func setStation(eventId: String, station: String) {
        let clean = String(station.trimmingCharacters(in: .whitespacesAndNewlines).prefix(120))
        if clean.isEmpty {
            UserDefaults.standard.removeObject(forKey: stationKey(eventId))
        } else {
            UserDefaults.standard.set(clean, forKey: stationKey(eventId))
        }
    }

    static func setDirection(_ direction: String) {
        UserDefaults.standard.set(AccessDirection.normalized(direction), forKey: directionKey)
    }

    static func setTorch(_ enabled: Bool) {
        UserDefaults.standard.set(enabled, forKey: torchKey)
    }

    static func setSound(_ enabled: Bool) {
        UserDefaults.standard.set(enabled, forKey: soundKey)
    }
}
