package mx.experiencebt.mobile.core.session

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** Los modulos que cada persona puso primero, en este telefono. `ambito` separa la consola de los eventos. */
class Favoritos private constructor(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("ebt_favoritos", Context.MODE_PRIVATE)
    private val flujos = mutableMapOf<String, MutableStateFlow<List<String>?>>()

    private fun flujo(clave: String) = flujos.getOrPut(clave) { MutableStateFlow(prefs.getString(clave, null)?.split(',')?.filter { it.isNotBlank() }) }

    /** `null`: todavia no elige. */
    fun de(usuario: String?, ambito: String): StateFlow<List<String>?> = flujo("$ambito:${usuario.orEmpty()}")

    fun guardar(usuario: String?, ambito: String, claves: List<String>) {
        val clave = "$ambito:${usuario.orEmpty()}"
        prefs.edit().putString(clave, claves.joinToString(",")).apply()
        flujo(clave).value = claves
    }

    companion object {
        @Volatile private var unico: Favoritos? = null
        fun get(context: Context): Favoritos = unico ?: synchronized(this) { unico ?: Favoritos(context).also { unico = it } }
    }
}
