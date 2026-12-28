import Foundation

/// Lo que la taquilla recuerda de este dispositivo entre arranques: la terminal
/// dada de alta, el turno abierto y la impresora emparejada. Espejo de
/// `PosSessionStore.kt`.
///
/// Va en preferencias planas y no en el llavero a propósito: aquí no hay
/// secretos —los identificadores no sirven sin el token, que sí vive cifrado en
/// `SessionStore`—, y el cajero que reinicia la tablet a media función tiene que
/// volver a vender en dos toques, no reconfigurar la terminal.
enum PosSessionStore {

    private static let prefix = "ebt_pos."
    private static let terminalId = prefix + "terminal_id"
    private static let terminalName = prefix + "terminal_name"
    private static let terminalLocation = prefix + "terminal_location"
    private static let shiftId = prefix + "shift_id"
    private static let shiftOpening = prefix + "shift_opening_cash"
    private static let shiftStarted = prefix + "shift_started_at"
    private static let shiftCashier = prefix + "shift_cashier_id"
    private static let printerAddress = prefix + "printer_address"
    private static let printerProfile = prefix + "printer_profile"
    private static let printerServerId = prefix + "printer_server_id"
    private static let printerName = prefix + "printer_name"
    private static let paperKey = prefix + "printer_paper_mm"

    private static var defaults: UserDefaults { .standard }

    // MARK: Terminal

    static func terminal() -> PosTerminalInfo? {
        guard let id = nonBlank(defaults.string(forKey: terminalId)) else { return nil }
        return PosTerminalInfo(
            id: id,
            name: defaults.string(forKey: terminalName) ?? "",
            location: defaults.string(forKey: terminalLocation) ?? ""
        )
    }

    static func saveTerminal(_ terminal: PosTerminalInfo) {
        defaults.set(terminal.id, forKey: terminalId)
        defaults.set(terminal.name, forKey: terminalName)
        defaults.set(terminal.location, forKey: terminalLocation)
    }

    static func clearTerminal() {
        defaults.removeObject(forKey: terminalId)
        defaults.removeObject(forKey: terminalName)
        defaults.removeObject(forKey: terminalLocation)
        clearShift()
    }

    // MARK: Turno

    static func shift() -> PosShiftInfo? {
        guard let id = nonBlank(defaults.string(forKey: shiftId)) else { return nil }
        return PosShiftInfo(
            id: id,
            openingCash: Double(defaults.string(forKey: shiftOpening) ?? "") ?? 0,
            startedAt: nonBlank(defaults.string(forKey: shiftStarted)),
            cashierId: defaults.string(forKey: shiftCashier) ?? ""
        )
    }

    static func saveShift(_ shift: PosShiftInfo) {
        defaults.set(shift.id, forKey: shiftId)
        defaults.set(String(shift.openingCash), forKey: shiftOpening)
        if let started = shift.startedAt {
            defaults.set(started, forKey: shiftStarted)
        } else {
            defaults.removeObject(forKey: shiftStarted)
        }
        defaults.set(shift.cashierId, forKey: shiftCashier)
    }

    static func clearShift() {
        defaults.removeObject(forKey: shiftId)
        defaults.removeObject(forKey: shiftOpening)
        defaults.removeObject(forKey: shiftStarted)
        defaults.removeObject(forKey: shiftCashier)
    }

    // MARK: Impresora

    static func printer() -> PrinterDevice? {
        guard let address = nonBlank(defaults.string(forKey: printerAddress)) else { return nil }
        let name = nonBlank(defaults.string(forKey: printerName)) ?? "Impresora"
        let profile = defaults.data(forKey: printerProfile).flatMap { try? JSONDecoder().decode(PrinterProfile.self, from: $0) }
        return PrinterDevice(
            address: address,
            name: name,
            saved: true,
            profile: profile,
            serverId: defaults.string(forKey: printerServerId)
        )
    }

    static func savePrinter(_ device: PrinterDevice?) {
        guard let device else {
            defaults.removeObject(forKey: printerAddress)
            defaults.removeObject(forKey: printerName)
            defaults.removeObject(forKey: printerProfile)
            defaults.removeObject(forKey: printerServerId)
            return
        }
        defaults.set(device.address, forKey: printerAddress)
        defaults.set(device.name, forKey: printerName)
        defaults.set(device.profile.flatMap { try? JSONEncoder().encode($0) }, forKey: printerProfile)
        defaults.set(device.serverId, forKey: printerServerId)
    }

    static func paper() -> PaperWidth {
        let stored = defaults.object(forKey: paperKey) as? Int
        return PaperWidth.of(stored ?? 58)
    }

    static func savePaper(_ paper: PaperWidth) {
        defaults.set(paper.millimeters, forKey: paperKey)
    }

    private static func nonBlank(_ value: String?) -> String? {
        let clean = value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return clean.isEmpty ? nil : clean
    }
}
