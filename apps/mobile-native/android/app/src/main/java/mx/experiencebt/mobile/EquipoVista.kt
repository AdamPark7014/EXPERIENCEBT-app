package mx.experiencebt.mobile

import android.content.Context
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.App
import mx.experiencebt.mobile.ui.components.ConAncho
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtOffline
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.platform.PlatformScope
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTheme

/** Permiso de la API que presta la app de boletos. */
class EquipoAcceso(val token: String, val venceEn: Long)

/**
 * Lo que la app de boletos le presta a estos modulos cuando viven dentro de ella.
 *
 * Un solo dueno del refresh: si las dos partes renovaran con el mismo, la API lo
 * leeria como reuso y revocaria TODAS las sesiones de la persona. En la app del
 * equipo suelta todo esto es null y manda `AuthRepository`.
 */
internal object EquipoPuente {
    @Volatile var renovar: (suspend () -> EquipoAcceso?)? = null
    @Volatile var salir: (() -> Unit)? = null

    /** Cartelera y compras personales. Solo existe dentro de la app de boletos. */
    @Volatile var verPublico: (() -> Unit)? = null

    val prestado: Boolean get() = renovar != null
}

/** Lo que la app de boletos hace al cerrar su sesion. */
object EquipoSesion {
    /** Olvida el permiso prestado y lo que se vio con el. */
    fun olvidar(context: Context) {
        AuthRepository.get(context).dropSession()
        PlatformScope.reset()
    }
}

/**
 * Los modulos del puesto dentro de la app de boletos: plataforma, consola del
 * evento, taquilla y acceso, segun `SurfaceResolver`.
 */
@Composable
fun EquipoVista(
    correo: String,
    rol: String,
    oscuro: Boolean,
    renovar: suspend () -> EquipoAcceso?,
    verPublico: () -> Unit,
    salir: () -> Unit,
) {
    val context = LocalContext.current.applicationContext
    // Los colores se leen al dibujar: hay que fijarlos antes que cualquier pantalla.
    remember(oscuro) { EbtColors.oscuro = oscuro }
    var listo by rememberSaveable(correo, rol) { mutableStateOf(false) }
    var fallo by remember { mutableStateOf(false) }
    var intento by remember { mutableIntStateOf(0) }

    // Antes de que la primera pantalla pida algo, tambien si Android recreo la actividad.
    val auth = remember(correo, rol) {
        EquipoPuente.renovar = renovar
        EquipoPuente.salir = salir
        EquipoPuente.verPublico = verPublico
        NetworkMonitor.install(context)
        OfflineQueue.install(context)
        AuthRepository.get(context)
    }

    LaunchedEffect(correo, rol, intento) {
        fallo = false
        val previa = auth.session()
        // Otra persona entro en este telefono: nada de lo anterior sirve.
        if (previa != null && (!previa.email.equals(correo, ignoreCase = true) || previa.role != rol)) EquipoSesion.olvidar(context)
        renovar()?.let { auth.prestar(it, correo, rol) }
        // Sin senal se abre con lo ultimo que se guardo: la puerta y la caja siguen.
        if (auth.bootstrap.value == null) auth.refreshBootstrapQuietly()
        if (auth.isLoggedIn() && auth.bootstrap.value != null) listo = true else { listo = false; fallo = true }
    }

    key(oscuro) {
        EbtTheme {
            ConAncho {
                Surface(Modifier.fillMaxSize(), color = EbtColors.Ink) {
                    when {
                        listo -> App()
                        fallo -> Column(Modifier.fillMaxSize().systemBarsPadding().padding(EbtDimens.Gutter)) {
                            EbtOffline(onRetry = { intento++ }, modifier = Modifier.weight(1f))
                            EbtVerPublico()
                        }
                        else -> EbtLoading("Preparando tu espacio…")
                    }
                }
            }
        }
    }
}

/** «Ver como comprador» en los menus de cuenta. No ocupa nada en la app del equipo suelta. */
@Composable
internal fun EbtVerPublico(modifier: Modifier = Modifier) {
    val abrir = EquipoPuente.verPublico ?: return
    EbtSecondaryButton("Ver como comprador", onClick = abrir, modifier = modifier.fillMaxWidth())
}

/** Lo mismo, como icono junto a «Cerrar sesion». */
@Composable
internal fun EbtVerPublicoIcono() {
    val abrir = EquipoPuente.verPublico ?: return
    IconButton(onClick = abrir) { Icon(Icons.Outlined.ConfirmationNumber, contentDescription = "Ver como comprador", tint = EbtColors.Muted) }
}
