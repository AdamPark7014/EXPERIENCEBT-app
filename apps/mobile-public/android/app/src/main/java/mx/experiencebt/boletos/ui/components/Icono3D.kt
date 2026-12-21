package mx.experiencebt.boletos.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.ui.theme.LocalPaleta

/** Íconos 3D de los módulos: una sola familia, con versión clara y oscura. Se hacen con `.ai/maquetas/fuente/iconos.py`. */
enum class Modulo(val claro: Int, val oscuro: Int, private val claves: String = "") {
    Asiento(R.drawable.mod_asiento_claro, R.drawable.mod_asiento_oscuro, "eventseat seat chair"),
    Trofeo(R.drawable.mod_trofeo_claro, R.drawable.mod_trofeo_oscuro, "emojievents trophy"),
    Avisos(R.drawable.mod_avisos_claro, R.drawable.mod_avisos_oscuro, "notification bell"),
    Regalo(R.drawable.mod_regalo_claro, R.drawable.mod_regalo_oscuro, "gift"),
    Pago(R.drawable.mod_pago_claro, R.drawable.mod_pago_oscuro, "creditcard payment currency card"),
    Calendario(R.drawable.mod_calendario_claro, R.drawable.mod_calendario_oscuro, "calendar event today"),
    Recuperar(R.drawable.mod_recuperar_claro, R.drawable.mod_recuperar_oscuro, "restore undo counterclockwise uturn"),
    Reloj(R.drawable.mod_reloj_claro, R.drawable.mod_reloj_oscuro, "schedule clock timer hourglass door history lightmode sun"),
    Camion(R.drawable.mod_camion_claro, R.drawable.mod_camion_oscuro, "bus train tram"),
    Estaciona(R.drawable.mod_estaciona_claro, R.drawable.mod_estaciona_oscuro, "parking"),
    Carro(R.drawable.mod_carro_claro, R.drawable.mod_carro_oscuro, "directionscar car"),
    Boletos(R.drawable.mod_boletos_claro, R.drawable.mod_boletos_oscuro, "qrcode"),
    Comprar(R.drawable.mod_comprar_claro, R.drawable.mod_comprar_oscuro, "confirmation ticket tag offer sell"),
    Recibo(R.drawable.mod_recibo_claro, R.drawable.mod_recibo_oscuro, "receipt doc description content paste copy number wallet"),
    Enviar(R.drawable.mod_enviar_claro, R.drawable.mod_enviar_oscuro, "send paperplane swap"),
    Compartir(R.drawable.mod_compartir_claro, R.drawable.mod_compartir_oscuro, "share"),
    Escudo(R.drawable.mod_escudo_claro, R.drawable.mod_escudo_oscuro, "shield lock verified privacy key seal security"),
    Preguntas(R.drawable.mod_preguntas_claro, R.drawable.mod_preguntas_oscuro, "help question"),
    Chat(R.drawable.mod_chat_claro, R.drawable.mod_chat_oscuro, "chat message mail envelope"),
    Ninos(R.drawable.mod_ninos_claro, R.drawable.mod_ninos_oscuro, "child kid balloon"),
    Equipo(R.drawable.mod_equipo_claro, R.drawable.mod_equipo_oscuro, "groups people family"),
    Accesible(R.drawable.mod_accesible_claro, R.drawable.mod_accesible_oscuro, "accessible wheelchair"),
    Llegar(R.drawable.mod_llegar_claro, R.drawable.mod_llegar_oscuro, "place map location directions near"),
    Cuenta(R.drawable.mod_cuenta_claro, R.drawable.mod_cuenta_oscuro, "person account"),
    Musica(R.drawable.mod_musica_claro, R.drawable.mod_musica_oscuro, "musicnote"),
    Eventos(R.drawable.mod_eventos_claro, R.drawable.mod_eventos_oscuro, "mic"),
    Mascara(R.drawable.mod_mascara_claro, R.drawable.mod_mascara_oscuro, "theater"),
    Estrella(R.drawable.mod_estrella_claro, R.drawable.mod_estrella_oscuro, "star"),
    Asistente(R.drawable.mod_asistente_claro, R.drawable.mod_asistente_oscuro, "sparkle auto celebration wand"),
    Rueda(R.drawable.mod_rueda_claro, R.drawable.mod_rueda_oscuro, "attraction ferris festival hexagongrid"),
    Fuego(R.drawable.mod_fuego_claro, R.drawable.mod_fuego_oscuro, "fire flame"),
    Comida(R.drawable.mod_comida_claro, R.drawable.mod_comida_oscuro, "restaurant soup food fork"),
    Bebida(R.drawable.mod_bebida_claro, R.drawable.mod_bebida_oscuro, "bar cup wineglass mug"),
    Camara(R.drawable.mod_camara_claro, R.drawable.mod_camara_oscuro, "camera photo"),
    Corazon(R.drawable.mod_corazon_claro, R.drawable.mod_corazon_oscuro, "favorite heart"),
    Mascota(R.drawable.mod_mascota_claro, R.drawable.mod_mascota_oscuro, "pets paw"),
    Hoja(R.drawable.mod_hoja_claro, R.drawable.mod_hoja_oscuro, "eco leaf"),
    Taquilla(R.drawable.mod_taquilla_claro, R.drawable.mod_taquilla_oscuro, "store shop bag"),
    Mapa3d(R.drawable.mod_mapa3d_claro, R.drawable.mod_mapa3d_oscuro, "viewinar cube"),
    Inicio(R.drawable.mod_inicio_claro, R.drawable.mod_inicio_oscuro, "explore home house"),
    Info(R.drawable.mod_info_claro, R.drawable.mod_info_oscuro),
    ;

    companion object {
        /** Módulo de un ícono del sistema según su nombre; el orden importa («eventseat» es asiento, no calendario). */
        fun de(icono: ImageVector): Modulo {
            val n = icono.name.substringAfterLast('.').lowercase()
            return entries.firstOrNull { m -> m.claves.isNotEmpty() && m.claves.split(' ').any { it in n } } ?: Info
        }
    }
}

@Composable
fun Icono3D(modulo: Modulo, modifier: Modifier = Modifier, lado: Dp = 36.dp) {
    Image(painterResource(if (LocalPaleta.current.oscuro) modulo.oscuro else modulo.claro), null, modifier.size(lado))
}
