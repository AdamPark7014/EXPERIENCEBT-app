package mx.experiencebt.mobile.core.scan

import mx.experiencebt.mobile.core.model.ScanVerdict
import org.junit.Assert.assertEquals
import org.junit.Test

/** Las frases son las de `apps/api/src/modules/access`: si allá cambian, aquí también. */
class VeredictoTest {

    private fun revisa(esperado: ScanVerdict, vararg frases: String) =
        frases.forEach { assertEquals(it, esperado, veredictoDe(it)) }

    @Test
    fun faltaLaZona() = revisa(
        ScanVerdict.ZONE_REQUIRED,
        "Elige la zona de esta puerta antes de leer boletos.",
        "La zona de esta puerta es de otro recinto. Elige la del evento.",
        "Selecciona una zona: este venue tiene aforo por zona",
    )

    @Test
    fun yaEstaDentro() = revisa(
        ScanVerdict.ALREADY_INSIDE,
        "Entrada denegada: el boleto ya está dentro. Registra su salida antes de dejarlo entrar otra vez.",
        "Entrada denegada: el boleto ya está dentro y este evento no permite reingreso.",
        "Entrada denegada: el boleto ya fue admitido por otra estación. Registra salida antes de reingresar.",
    )

    @Test
    fun yaSalioYNoReingresa() = revisa(
        ScanVerdict.ALREADY_LEFT,
        "Entrada denegada: este evento no permite reingreso y el boleto ya salió.",
    )

    @Test
    fun noEstaDentro() = revisa(
        ScanVerdict.NOT_INSIDE,
        "Salida denegada: el boleto no está dentro. No hay salida que registrar.",
        "Salida denegada: el boleto ya no figura como dentro (otra estación pudo haber registrado la salida).",
    )

    @Test
    fun rechazoClaroNoEsFalla() = revisa(
        ScanVerdict.DENIED,
        "Este boleto es de otro evento, no del que tienes asignado.",
        "Entrada denegada: el boleto no es válido para acceso.",
        "Este boleto se compró en línea: muestra el QR que cambia desde «Ver mis boletos», o recógelo impreso en taquilla.",
    )

    @Test
    fun elMotivoVaSinRepetirElRechazo() {
        assertEquals("El boleto no es válido para acceso.", sinPrefijo("Entrada denegada: el boleto no es válido para acceso."))
        assertEquals("Boleto no encontrado", sinPrefijo("Boleto no encontrado"))
    }

    @Test
    fun losDemas() {
        revisa(ScanVerdict.ZONE_FULL, "Zona llena (500/500) — espera salidas antes de entrar")
        revisa(ScanVerdict.INVALID, "QR inválido o expirado")
        revisa(ScanVerdict.NOT_FOUND, "Boleto no encontrado")
        revisa(ScanVerdict.ERROR, "", "Internal server error")
    }
}
