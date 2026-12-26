package mx.experiencebt.mobile.core.scan

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.first
import java.io.IOException

private val Context.accessScanStore: DataStore<Preferences> by preferencesDataStore(name = "ebt_access_scan")

/**
 * Ajustes de la puerta. Zona y estacion se recuerdan POR EVENTO: el mismo
 * telefono trabaja hoy la puerta A de un evento y manana la B de otro, y volver
 * a elegir a mano en cada turno es donde se cuelan los errores.
 */
data class ScanSettings(
    val zoneId: String? = null,
    /** Ya se eligio en este evento, aunque haya sido «Todo el recinto»: no se vuelve a preguntar. */
    val zonaElegida: Boolean = false,
    val station: String = "",
    val direction: String = DIRECTION_ENTRY,
    val torch: Boolean = false,
    val sound: Boolean = true,
)

class ScanPrefs(context: Context) {

    private val app: Context = context.applicationContext

    /** `defaultStation` es `EventCard.station` del bootstrap: lo que el evento ya tenia asignado. */
    suspend fun load(eventId: String, defaultStation: String): ScanSettings {
        val prefs = app.accessScanStore.data
            .catch { error -> if (error is IOException) emit(emptyPreferences()) else throw error }
            .first()
        return ScanSettings(
            zoneId = prefs[zoneKey(eventId)]?.takeIf { it.isNotBlank() && it != TODO_EL_RECINTO },
            zonaElegida = !prefs[zoneKey(eventId)].isNullOrBlank(),
            station = prefs[stationKey(eventId)]?.takeIf { it.isNotBlank() } ?: defaultStation,
            direction = if (prefs[DIRECTION] == DIRECTION_EXIT) DIRECTION_EXIT else DIRECTION_ENTRY,
            torch = prefs[TORCH] ?: false,
            sound = prefs[SOUND] ?: true,
        )
    }

    suspend fun setZone(eventId: String, zoneId: String?) {
        app.accessScanStore.edit { prefs -> prefs[zoneKey(eventId)] = zoneId?.takeIf { it.isNotBlank() } ?: TODO_EL_RECINTO }
    }

    suspend fun setStation(eventId: String, station: String) {
        app.accessScanStore.edit { prefs ->
            val clean = station.trim().take(120)
            if (clean.isEmpty()) prefs.remove(stationKey(eventId)) else prefs[stationKey(eventId)] = clean
        }
    }

    suspend fun setDirection(direction: String) {
        app.accessScanStore.edit { prefs ->
            prefs[DIRECTION] = if (direction == DIRECTION_EXIT) DIRECTION_EXIT else DIRECTION_ENTRY
        }
    }

    suspend fun setTorch(enabled: Boolean) {
        app.accessScanStore.edit { prefs -> prefs[TORCH] = enabled }
    }

    suspend fun setSound(enabled: Boolean) {
        app.accessScanStore.edit { prefs -> prefs[SOUND] = enabled }
    }

    private fun zoneKey(eventId: String) = stringPreferencesKey("zone_$eventId")
    private fun stationKey(eventId: String) = stringPreferencesKey("station_$eventId")

    private companion object {
        const val TODO_EL_RECINTO = "*"
        val DIRECTION = stringPreferencesKey("direction")
        val TORCH = booleanPreferencesKey("torch")
        val SOUND = booleanPreferencesKey("sound")
    }
}
