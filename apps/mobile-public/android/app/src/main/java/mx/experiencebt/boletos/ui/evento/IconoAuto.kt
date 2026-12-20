package mx.experiencebt.boletos.ui.evento

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Accessible
import androidx.compose.material.icons.outlined.Attractions
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.CardGiftcard
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.DirectionsBus
import androidx.compose.material.icons.outlined.DirectionsCar
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Eco
import androidx.compose.material.icons.outlined.EventSeat
import androidx.compose.material.icons.outlined.FamilyRestroom
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.LocalBar
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.outlined.LocalParking
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.MusicNote
import androidx.compose.material.icons.outlined.Pets
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.SoupKitchen
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.outlined.TheaterComedy
import androidx.compose.material.icons.outlined.ChildCare
import androidx.compose.ui.graphics.vector.ImageVector

/**
 * Los 30 `AUTO_ICONS` de la ficha en Material Symbols (ronda 9 §4.4), en línea y tinta como el resto del casco.
 * Uno desconocido ya llega como `star` desde la lectura de la ficha.
 */
object IconoAuto {
    fun de(nombre: String): ImageVector = when (nombre) {
        "mic" -> Icons.Outlined.Mic
        "music" -> Icons.Outlined.MusicNote
        "ticket" -> Icons.Outlined.ConfirmationNumber
        "seat" -> Icons.Outlined.EventSeat
        "qr" -> Icons.Outlined.QrCode2
        "clock" -> Icons.Outlined.Schedule
        "calendar" -> Icons.Outlined.CalendarMonth
        "pin" -> Icons.Outlined.Place
        "bus" -> Icons.Outlined.DirectionsBus
        "car" -> Icons.Outlined.DirectionsCar
        "parking" -> Icons.Outlined.LocalParking
        "shield" -> Icons.Outlined.Shield
        "food" -> Icons.Outlined.SoupKitchen
        "drink" -> Icons.Outlined.LocalBar
        "family" -> Icons.Outlined.FamilyRestroom
        "kids" -> Icons.Outlined.ChildCare
        "ferris" -> Icons.Outlined.Attractions
        "flame" -> Icons.Outlined.LocalFireDepartment
        "camera" -> Icons.Outlined.CameraAlt
        "gift" -> Icons.Outlined.CardGiftcard
        "heart" -> Icons.Outlined.FavoriteBorder
        "sparkle" -> Icons.Outlined.AutoAwesome
        "trophy" -> Icons.Outlined.EmojiEvents
        "mask" -> Icons.Outlined.TheaterComedy
        "accessible" -> Icons.Outlined.Accessible
        "info" -> Icons.Outlined.Info
        "pet" -> Icons.Outlined.Pets
        "leaf" -> Icons.Outlined.Eco
        "store" -> Icons.Outlined.Storefront
        else -> Icons.Outlined.StarOutline
    }
}
