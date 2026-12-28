package mx.experiencebt.mobile.core.pos

import android.content.Context
import mx.experiencebt.mobile.core.model.PrinterProfile
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.print.PaperWidth
import mx.experiencebt.mobile.core.print.PrinterDevice

/**
 * Lo que la taquilla recuerda de este dispositivo entre arranques: la terminal
 * dada de alta, el turno abierto y la impresora emparejada.
 *
 * Va en preferencias planas y no cifradas a proposito: aqui no hay secretos
 * (los identificadores no sirven sin el token, que vive cifrado en
 * `SessionStore`), y el cajero que reinicia la tablet a media funcion tiene que
 * volver a vender en dos toques, no reconfigurar la terminal.
 */
class PosSessionStore private constructor(context: Context) {

    private val prefs = context.applicationContext.getSharedPreferences("ebt_pos", Context.MODE_PRIVATE)

    // ------------------------------------------------------------- terminal

    fun terminal(): PosTerminalInfo? {
        val id = prefs.getString(K_TERMINAL_ID, null)?.takeIf { it.isNotBlank() } ?: return null
        return PosTerminalInfo(
            id = id,
            name = prefs.getString(K_TERMINAL_NAME, "").orEmpty(),
            location = prefs.getString(K_TERMINAL_LOCATION, "").orEmpty(),
        )
    }

    fun saveTerminal(terminal: PosTerminalInfo) {
        prefs.edit()
            .putString(K_TERMINAL_ID, terminal.id)
            .putString(K_TERMINAL_NAME, terminal.name)
            .putString(K_TERMINAL_LOCATION, terminal.location)
            .apply()
    }

    fun clearTerminal() {
        prefs.edit()
            .remove(K_TERMINAL_ID)
            .remove(K_TERMINAL_NAME)
            .remove(K_TERMINAL_LOCATION)
            .apply()
        clearShift()
    }

    // ------------------------------------------------------------- turno

    fun shift(): PosShiftInfo? {
        val id = prefs.getString(K_SHIFT_ID, null)?.takeIf { it.isNotBlank() } ?: return null
        return PosShiftInfo(
            id = id,
            openingCash = prefs.getString(K_SHIFT_OPENING, null)?.toDoubleOrNull() ?: 0.0,
            startedAt = prefs.getString(K_SHIFT_STARTED, null),
            cashierId = prefs.getString(K_SHIFT_CASHIER, "").orEmpty(),
        )
    }

    fun saveShift(shift: PosShiftInfo) {
        prefs.edit()
            .putString(K_SHIFT_ID, shift.id)
            .putString(K_SHIFT_OPENING, shift.openingCash.toString())
            .putString(K_SHIFT_STARTED, shift.startedAt)
            .putString(K_SHIFT_CASHIER, shift.cashierId)
            .apply()
    }

    fun clearShift() {
        prefs.edit()
            .remove(K_SHIFT_ID)
            .remove(K_SHIFT_OPENING)
            .remove(K_SHIFT_STARTED)
            .remove(K_SHIFT_CASHIER)
            .apply()
    }

    // ------------------------------------------------------------- impresora

    fun printer(): PrinterDevice? {
        val address = prefs.getString(K_PRINTER_ADDRESS, null)?.takeIf { it.isNotBlank() } ?: return null
        return PrinterDevice(
            address = address,
            name = prefs.getString(K_PRINTER_NAME, "").orEmpty().ifBlank { "Impresora" },
            paired = true,
            profile = prefs.getString(K_PRINTER_PROFILE, null)
                ?.let { json -> runCatching { profileAdapter.fromJson(json) }.getOrNull() },
            serverId = prefs.getString(K_PRINTER_SERVER_ID, null),
        )
    }

    fun savePrinter(device: PrinterDevice?) {
        if (device == null) {
            prefs.edit().remove(K_PRINTER_ADDRESS).remove(K_PRINTER_NAME)
                .remove(K_PRINTER_PROFILE).remove(K_PRINTER_SERVER_ID).apply()
        } else {
            prefs.edit()
                .putString(K_PRINTER_ADDRESS, device.address)
                .putString(K_PRINTER_NAME, device.name)
                .putString(K_PRINTER_PROFILE, device.profile?.let(profileAdapter::toJson))
                .putString(K_PRINTER_SERVER_ID, device.serverId)
                .apply()
        }
    }

    fun paper(): PaperWidth = PaperWidth.of(prefs.getInt(K_PAPER, 58))

    fun savePaper(paper: PaperWidth) {
        prefs.edit().putInt(K_PAPER, paper.millimeters).apply()
    }

    companion object {
        private val profileAdapter = ApiClient.moshi.adapter(PrinterProfile::class.java)

        private const val K_TERMINAL_ID = "terminal_id"
        private const val K_TERMINAL_NAME = "terminal_name"
        private const val K_TERMINAL_LOCATION = "terminal_location"
        private const val K_SHIFT_ID = "shift_id"
        private const val K_SHIFT_OPENING = "shift_opening_cash"
        private const val K_SHIFT_STARTED = "shift_started_at"
        private const val K_SHIFT_CASHIER = "shift_cashier_id"
        private const val K_PRINTER_ADDRESS = "printer_address"
        private const val K_PRINTER_NAME = "printer_name"
        private const val K_PRINTER_PROFILE = "printer_profile"
        private const val K_PRINTER_SERVER_ID = "printer_server_id"
        private const val K_PAPER = "printer_paper_mm"

        @Volatile private var instance: PosSessionStore? = null

        fun get(context: Context): PosSessionStore =
            instance ?: synchronized(this) {
                instance ?: PosSessionStore(context).also { instance = it }
            }
    }
}
