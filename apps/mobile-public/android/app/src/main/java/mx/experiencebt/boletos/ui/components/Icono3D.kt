package mx.experiencebt.boletos.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Accessible
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.outlined.Attractions
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.CardGiftcard
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.ChildCare
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.DirectionsBus
import androidx.compose.material.icons.outlined.DirectionsCar
import androidx.compose.material.icons.outlined.Eco
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.EventSeat
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.LocalBar
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.outlined.LocalParking
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.MusicNote
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material.icons.outlined.Pets
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.Restore
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.outlined.TheaterComedy
import androidx.compose.material.icons.outlined.ViewInAr
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.ui.theme.LocalPaleta

/** Íconos 3D de los módulos: una sola familia, con versión clara y oscura. Se hacen con `.ai/maquetas/fuente/iconos.py`. */
enum class Modulo(val claro: Int, val oscuro: Int) {
    Asiento(R.drawable.mod_asiento_claro, R.drawable.mod_asiento_oscuro),
    Trofeo(R.drawable.mod_trofeo_claro, R.drawable.mod_trofeo_oscuro),
    Avisos(R.drawable.mod_avisos_claro, R.drawable.mod_avisos_oscuro),
    Regalo(R.drawable.mod_regalo_claro, R.drawable.mod_regalo_oscuro),
    Pago(R.drawable.mod_pago_claro, R.drawable.mod_pago_oscuro),
    Calendario(R.drawable.mod_calendario_claro, R.drawable.mod_calendario_oscuro),
    Recuperar(R.drawable.mod_recuperar_claro, R.drawable.mod_recuperar_oscuro),
    Reloj(R.drawable.mod_reloj_claro, R.drawable.mod_reloj_oscuro),
    Camion(R.drawable.mod_camion_claro, R.drawable.mod_camion_oscuro),
    Estaciona(R.drawable.mod_estaciona_claro, R.drawable.mod_estaciona_oscuro),
    Carro(R.drawable.mod_carro_claro, R.drawable.mod_carro_oscuro),
    Boletos(R.drawable.mod_boletos_claro, R.drawable.mod_boletos_oscuro),
    Comprar(R.drawable.mod_comprar_claro, R.drawable.mod_comprar_oscuro),
    Recibo(R.drawable.mod_recibo_claro, R.drawable.mod_recibo_oscuro),
    Enviar(R.drawable.mod_enviar_claro, R.drawable.mod_enviar_oscuro),
    Compartir(R.drawable.mod_compartir_claro, R.drawable.mod_compartir_oscuro),
    Escudo(R.drawable.mod_escudo_claro, R.drawable.mod_escudo_oscuro),
    Preguntas(R.drawable.mod_preguntas_claro, R.drawable.mod_preguntas_oscuro),
    Chat(R.drawable.mod_chat_claro, R.drawable.mod_chat_oscuro),
    Ninos(R.drawable.mod_ninos_claro, R.drawable.mod_ninos_oscuro),
    Equipo(R.drawable.mod_equipo_claro, R.drawable.mod_equipo_oscuro),
    Accesible(R.drawable.mod_accesible_claro, R.drawable.mod_accesible_oscuro),
    Llegar(R.drawable.mod_llegar_claro, R.drawable.mod_llegar_oscuro),
    Cuenta(R.drawable.mod_cuenta_claro, R.drawable.mod_cuenta_oscuro),
    Musica(R.drawable.mod_musica_claro, R.drawable.mod_musica_oscuro),
    Eventos(R.drawable.mod_eventos_claro, R.drawable.mod_eventos_oscuro),
    Mascara(R.drawable.mod_mascara_claro, R.drawable.mod_mascara_oscuro),
    Estrella(R.drawable.mod_estrella_claro, R.drawable.mod_estrella_oscuro),
    Asistente(R.drawable.mod_asistente_claro, R.drawable.mod_asistente_oscuro),
    Rueda(R.drawable.mod_rueda_claro, R.drawable.mod_rueda_oscuro),
    Fuego(R.drawable.mod_fuego_claro, R.drawable.mod_fuego_oscuro),
    Comida(R.drawable.mod_comida_claro, R.drawable.mod_comida_oscuro),
    Bebida(R.drawable.mod_bebida_claro, R.drawable.mod_bebida_oscuro),
    Camara(R.drawable.mod_camara_claro, R.drawable.mod_camara_oscuro),
    Corazon(R.drawable.mod_corazon_claro, R.drawable.mod_corazon_oscuro),
    Mascota(R.drawable.mod_mascota_claro, R.drawable.mod_mascota_oscuro),
    Hoja(R.drawable.mod_hoja_claro, R.drawable.mod_hoja_oscuro),
    Taquilla(R.drawable.mod_taquilla_claro, R.drawable.mod_taquilla_oscuro),
    Mapa3d(R.drawable.mod_mapa3d_claro, R.drawable.mod_mapa3d_oscuro),
    Inicio(R.drawable.mod_inicio_claro, R.drawable.mod_inicio_oscuro),
    Info(R.drawable.mod_info_claro, R.drawable.mod_info_oscuro),
}

/** El mismo módulo en ícono de línea, para filas, barras y formularios. */
val Modulo.linea: ImageVector
    get() = when (this) {
        Modulo.Asiento -> Icons.Outlined.EventSeat
        Modulo.Trofeo -> Icons.Outlined.EmojiEvents
        Modulo.Avisos -> Icons.Outlined.NotificationsNone
        Modulo.Regalo -> Icons.Outlined.CardGiftcard
        Modulo.Pago -> Icons.Outlined.CreditCard
        Modulo.Calendario -> Icons.Outlined.CalendarMonth
        Modulo.Recuperar -> Icons.Outlined.Restore
        Modulo.Reloj -> Icons.Outlined.Schedule
        Modulo.Camion -> Icons.Outlined.DirectionsBus
        Modulo.Estaciona -> Icons.Outlined.LocalParking
        Modulo.Carro -> Icons.Outlined.DirectionsCar
        Modulo.Boletos -> Icons.Outlined.QrCode2
        Modulo.Comprar -> Icons.Outlined.ConfirmationNumber
        Modulo.Recibo -> Icons.AutoMirrored.Outlined.ReceiptLong
        Modulo.Enviar -> Icons.AutoMirrored.Outlined.Send
        Modulo.Compartir -> Icons.Outlined.Share
        Modulo.Escudo -> Icons.Outlined.Shield
        Modulo.Preguntas -> Icons.AutoMirrored.Outlined.HelpOutline
        Modulo.Chat -> Icons.Outlined.ChatBubbleOutline
        Modulo.Ninos -> Icons.Outlined.ChildCare
        Modulo.Equipo -> Icons.Outlined.Groups
        Modulo.Accesible -> Icons.AutoMirrored.Outlined.Accessible
        Modulo.Llegar -> Icons.Outlined.Place
        Modulo.Cuenta -> Icons.Outlined.PersonOutline
        Modulo.Musica -> Icons.Outlined.MusicNote
        Modulo.Eventos -> Icons.Outlined.Mic
        Modulo.Mascara -> Icons.Outlined.TheaterComedy
        Modulo.Estrella -> Icons.Outlined.StarOutline
        Modulo.Asistente -> Icons.Outlined.AutoAwesome
        Modulo.Rueda -> Icons.Outlined.Attractions
        Modulo.Fuego -> Icons.Outlined.LocalFireDepartment
        Modulo.Comida -> Icons.Outlined.Restaurant
        Modulo.Bebida -> Icons.Outlined.LocalBar
        Modulo.Camara -> Icons.Outlined.PhotoCamera
        Modulo.Corazon -> Icons.Outlined.FavoriteBorder
        Modulo.Mascota -> Icons.Outlined.Pets
        Modulo.Hoja -> Icons.Outlined.Eco
        Modulo.Taquilla -> Icons.Outlined.Storefront
        Modulo.Mapa3d -> Icons.Outlined.ViewInAr
        Modulo.Inicio -> Icons.Outlined.Home
        Modulo.Info -> Icons.Outlined.Info
    }

@Composable
fun Icono3D(modulo: Modulo, modifier: Modifier = Modifier, lado: Dp = 36.dp) {
    Image(painterResource(if (LocalPaleta.current.oscuro) modulo.oscuro else modulo.claro), null, modifier.size(lado))
}
