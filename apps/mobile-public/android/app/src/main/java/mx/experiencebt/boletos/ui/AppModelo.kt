package mx.experiencebt.boletos.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.Api
import mx.experiencebt.boletos.data.ApiError
import mx.experiencebt.boletos.data.Cartera
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.data.ConfigPago
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.EventoCatalogo
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.ui.theme.Apariencia

sealed interface Carga {
    data object Cargando : Carga
    data class Listo(val evento: Evento, val pago: ConfigPago?) : Carga {
        val ventaAbierta: Boolean get() = (pago?.ventaEnLinea == true) && evento.venta.puedeComprar
    }
    data class Error(val mensaje: String, val sinRed: Boolean) : Carga
}

sealed interface Compra {
    data object Quieta : Compra
    data object Apartando : Compra
    /** Página de cobro abierta en la pestaña del sistema; al volver se consulta el estado. */
    data class EnPago(val publicId: String, val token: String, val url: String) : Compra
    data class Revisando(val publicId: String) : Compra
    data class Pendiente(val publicId: String) : Compra
    data class Lista(val publicId: String) : Compra
    data class Fallo(val mensaje: String) : Compra
}

class AppModelo(app: Application) : AndroidViewModel(app) {
    val catalogo: EventoCatalogo = Catalogo.feria
    private val api = Api(catalogo)
    val cartera = Cartera(app)
    private val prefs = app.getSharedPreferences("ajustes", 0)

    private val _carga = MutableStateFlow<Carga>(Carga.Cargando)
    val carga: StateFlow<Carga> = _carga

    private val _compra = MutableStateFlow<Compra>(Compra.Quieta)
    val compra: StateFlow<Compra> = _compra

    private val _apariencia = MutableStateFlow(
        runCatching { Apariencia.valueOf(prefs.getString("apariencia", null) ?: "Claro") }.getOrDefault(Apariencia.Claro),
    )
    val apariencia: StateFlow<Apariencia> = _apariencia

    private val _aviso = MutableStateFlow<String?>(null)
    val aviso: StateFlow<String?> = _aviso

    private var trabajo: Job? = null

    init {
        if (BuildConfig.DEMO && !Demo.vacio && cartera.ordenes.value.isEmpty()) {
            cartera.guardar(
                OrdenGuardada(
                    host = catalogo.host, publicId = "EBT-7Q2K9M", token = "", titulo = "Feria de Puebla 2027",
                    estado = "COMPLETED", codigos = listOf("BLT-FP27-8H3KQ2", "BLT-FP27-4N7XW1"), guardadaEn = System.currentTimeMillis(),
                ),
            )
        }
        recargar()
    }

    fun recargar() {
        trabajo?.cancel()
        trabajo = viewModelScope.launch {
            if (_carga.value !is Carga.Listo) _carga.value = Carga.Cargando
            _carga.value = try {
                val evento = api.evento()
                val pago = runCatching { api.configPago() }.getOrNull()
                Carga.Listo(evento, pago)
            } catch (e: ApiError) {
                if (_carga.value is Carga.Listo) return@launch
                Carga.Error(e.message ?: "No pudimos cargar el evento.", e.sinRed)
            }
            refrescarBoletos()
        }
    }

    fun cambiarApariencia(a: Apariencia) {
        prefs.edit().putString("apariencia", a.name).apply()
        _apariencia.value = a
    }

    fun avisar(texto: String?) { _aviso.value = texto }

    /** Aparta, crea la orden y entrega la URL de cobro de la pasarela del evento (hoy CentumPay). */
    fun comprar(cantidad: Int, nombre: String, correo: String) {
        val listo = _carga.value as? Carga.Listo ?: return
        val oferta = listo.evento.ofertas.firstOrNull { it.disponible } ?: return
        if (_compra.value is Compra.Apartando) return
        _compra.value = Compra.Apartando
        viewModelScope.launch {
            val sesion = Api.nuevaLlave()
            var apartados: List<String> = emptyList()
            try {
                apartados = api.apartar(listo.evento.id, oferta.id, cantidad, sesion)
                val orden = api.crearOrden(listo.evento.id, oferta.id, apartados, nombre, correo, Api.nuevaLlave())
                cartera.guardar(
                    OrdenGuardada(catalogo.host, orden.publicId, orden.token, listo.evento.titulo, "PENDING_PAYMENT", emptyList(), System.currentTimeMillis()),
                )
                _compra.value = if (orden.urlPago != null) {
                    Compra.EnPago(orden.publicId, orden.token, orden.urlPago)
                } else {
                    Compra.Revisando(orden.publicId).also { revisar(orden.publicId) }
                }
            } catch (e: ApiError) {
                if (apartados.isNotEmpty()) api.liberar(apartados, sesion)
                _compra.value = Compra.Fallo(e.message ?: "No pudimos apartar tus accesos.")
            }
        }
    }

    /** Al volver del cobro: consulta el estado unas veces antes de darlo por pendiente. */
    fun revisar(publicId: String) {
        _compra.value = Compra.Revisando(publicId)
        viewModelScope.launch {
            repeat(6) { intento ->
                val estado = runCatching { api.estadoOrden(publicId) }.getOrNull()
                if (estado?.pagada == true) {
                    descargarCodigos(publicId)
                    _compra.value = Compra.Lista(publicId)
                    return@launch
                }
                if (estado?.cancelada == true) {
                    cartera.quitar(publicId)
                    _compra.value = Compra.Fallo("El pago no se completó. No se hizo ningún cargo; puedes intentarlo de nuevo.")
                    return@launch
                }
                delay(1500L + intento * 1000L)
            }
            _compra.value = Compra.Pendiente(publicId)
        }
    }

    fun terminarCompra() { _compra.value = Compra.Quieta }

    /** Agrega un boleto desde el enlace del correo. */
    fun agregarDesdeEnlace(texto: String): Boolean {
        val (host, id, token) = Cartera.leerEnlace(texto) ?: return false
        if (cartera.buscar(id) == null) {
            cartera.guardar(OrdenGuardada(host, id, token, catalogo.nombre + " " + catalogo.edicion, "PENDING", emptyList(), System.currentTimeMillis()))
        }
        viewModelScope.launch { descargarCodigos(id) }
        return true
    }

    private suspend fun descargarCodigos(publicId: String) {
        val guardada = cartera.buscar(publicId) ?: return
        if (guardada.token.isBlank()) return
        val estado = runCatching { api.estadoOrden(publicId) }.getOrNull() ?: return
        if (!estado.pagada) {
            cartera.guardar(guardada.copy(estado = estado.estado))
            return
        }
        runCatching { api.codigos(publicId, guardada.token) }
            .onSuccess { (titulo, cods) ->
                cartera.guardar(guardada.copy(estado = "COMPLETED", titulo = titulo.ifBlank { guardada.titulo }, codigos = cods.map { it.codigo }))
            }
            .onFailure { cartera.guardar(guardada.copy(estado = "COMPLETED")) }
    }

    /** Refresca los boletos sin QR todavía (pagos que se confirmaron después). */
    private suspend fun refrescarBoletos() {
        cartera.ordenes.value.filter { it.codigos.isEmpty() && it.token.isNotBlank() }.forEach { descargarCodigos(it.publicId) }
    }
}

/** Capturas del capataz (solo DEMO): `--ez vacio true` arranca sin el boleto de muestra. */
object Demo {
    @Volatile var vacio = false
}
