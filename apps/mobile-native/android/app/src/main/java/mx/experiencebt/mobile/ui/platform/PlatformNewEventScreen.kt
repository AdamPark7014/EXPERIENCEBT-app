package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.ui.components.EbtTalon
import mx.experiencebt.mobile.ui.components.EbtIconos
import android.app.Application
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtSwitch
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import org.json.JSONArray
import org.json.JSONObject
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

private val MX: Locale = Locale.forLanguageTag("es-MX")
private val ZONA: ZoneId = ZoneId.of("America/Mexico_City")
private val DIA = DateTimeFormatter.ofPattern("EEEE d 'de' MMMM 'de' yyyy", MX)
private const val MAX_FUNCIONES = 12
private const val MAX_BOLETOS = 8

private val CATEGORIAS = listOf(
    "FAMILY" to "Familiar / infantil", "MUSIC" to "Concierto", "FESTIVAL" to "Feria o festival", "THEATER" to "Teatro", "STANDUP" to "Comedia",
    "SPORTS" to "Deportes", "WORKSHOP" to "Taller o cata", "CONFERENCE" to "Conferencia", "OTHER" to "Otro",
)
/** Colores con los que nace un cliente sin arte: todavia no tiene marca propia. */
private val SIN_MARCA = setOf("#0a0a0a", "#171717")

internal data class BoletoNuevo(val nombre: String = "", val precio: String = "", val cupo: String = "")

/** Los boletos y las horas viven en el formulario como texto: asi la IA los llena y se deshacen igual que lo demas. */
private fun List<BoletoNuevo>.aTexto() = joinToString("\n") { b -> listOf(b.nombre, b.precio, b.cupo).joinToString("\t") { it.replace('\t', ' ').replace('\n', ' ') } }
private fun boletosDe(s: String) = s.split('\n').map { l -> l.split('\t').let { BoletoNuevo(it[0], it.getOrElse(1) { "" }, it.getOrElse(2) { "" }) } }

private fun fechaDe(s: String): LocalDate? = runCatching { LocalDate.parse(s) }.getOrNull()
/** «8:30 p. m.» */
internal fun horaLegible(t: String): String {
    val h = runCatching { LocalTime.parse(t.padStart(5, '0')) }.getOrNull() ?: return t
    val doce = if (h.hour % 12 == 0) 12 else h.hour % 12
    return "$doce:${"%02d".format(h.minute)} ${if (h.hour < 12) "a. m." else "p. m."}"
}

/** Evento ya creado. `ids`: uno por funcion. */
internal class EventoCreado(val orgId: String, val titulo: String, val ids: List<String>, val pasos: List<PasoAlta>)

/** «Nuevo evento» de un cliente, con el mismo recorrido y las mismas llamadas que `clients/[orgId]/evento` del panel. */
class NuevoEventoViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = PlatformRepository()
    private val auth = AuthRepository.get(app)

    val form = FormularioIa(
        mapOf(
            "title" to "", "category" to "FAMILY", "description" to "", "date" to "", "times" to "", "duration" to "60", "venueName" to "",
            "address" to "", "city" to "Puebla", "state" to "Puebla", "mapsUrl" to "", "tickets" to listOf(BoletoNuevo("General")).aTexto(),
        ),
    )
    val arte = ArteIa(app, viewModelScope, repo, { form["title"] }, ::aplicar)

    var clientes by mutableStateOf(emptyList<PlatformClient>())
        private set
    var orgId by mutableStateOf<String?>(null)
        private set
    var recintos by mutableStateOf(emptyList<VenueSuggestion>())
        private set
    var catalogo by mutableStateOf(emptyList<VenueSuggestion>())
        private set
    private var elegido by mutableStateOf<VenueSuggestion?>(null)
    private var yaGuardado = emptySet<String>()
    /** null: la persona no ha elegido; se propone segun si el cliente ya tiene marca. */
    private var conMarca by mutableStateOf<Boolean?>(null)

    var intentado by mutableStateOf(false)
        private set
    var creando by mutableStateOf(false)
        private set
    var falla by mutableStateOf<String?>(null)
        private set
    internal var creado by mutableStateOf<EventoCreado?>(null)
        private set
    private var iniciado = false
    private var busqueda: Job? = null

    val cliente get() = clientes.firstOrNull { it.id == orgId }
    internal var boletos: List<BoletoNuevo>
        get() = boletosDe(form["tickets"])
        set(v) { form["tickets"] = v.aTexto() }
    var funciones: List<String>
        get() = form["times"].split(',').filter { it.isNotBlank() }
        set(v) { form["times"] = v.distinct().sorted().joinToString(",") }

    /** Con plano: el recinto es del catalogo y nadie le cambio el nombre. */
    val conPlano get() = elegido?.let { it.delCatalogo && it.name == form["venueName"].trim() } == true
    val ofrecerMarca get() = arte.artes.isNotEmpty() && arte.lectura?.colores != null && yaGuardado.isEmpty() && cliente != null
    var usarMarca: Boolean
        get() = ofrecerMarca && (conMarca ?: (cliente?.primaryColor?.lowercase() in SIN_MARCA))
        set(v) { conMarca = v }

    fun iniciar(org: String?) {
        if (iniciado) return
        iniciado = true
        org?.let(::elegirCliente)
        viewModelScope.launch {
            attempt { repo.clients() }.onSuccess { clientes = it }
                .onFailure { falla = it.toUserMessage("No se pudo cargar la lista de clientes.") }
        }
        if (org != null && ArtePendiente.orgId == org) {
            yaGuardado = ArtePendiente.artes.map { it.id }.toSet()
            arte.retomar(ArtePendiente.artes, ArtePendiente.lectura)
        }
    }

    fun elegirCliente(id: String) {
        orgId = id
        recintos = emptyList()
        viewModelScope.launch { attempt { repo.recintosDeCliente(id) }.onSuccess { if (orgId == id) recintos = it } }
    }

    fun escribirRecinto(v: String) {
        form["venueName"] = v
        buscar(v)
    }

    private fun buscar(q: String) {
        busqueda?.cancel()
        if (q.trim().length < 2) { catalogo = emptyList(); return }
        busqueda = viewModelScope.launch {
            delay(300)
            attempt { repo.buscarRecintos(q.trim()) }.onSuccess { catalogo = it.take(5) }
        }
    }

    fun elegirRecinto(v: VenueSuggestion) {
        elegido = v
        form["venueName"] = v.name
        form["address"] = v.address
        if (v.city.isNotBlank()) form["city"] = v.city
        if (v.state.isNotBlank()) form["state"] = v.state
        if (v.mapsUrl.isNotBlank()) form["mapsUrl"] = v.mapsUrl
        busqueda?.cancel()
        catalogo = emptyList()
    }

    private fun aplicar(l: LecturaArte) {
        form.poner("title", l.titulo?.take(140), "nombre")
        if (l.categoria != "OTHER" && CATEGORIAS.any { it.first == l.categoria }) form.poner("category", l.categoria, "tipo de evento")
        form.poner("description", l.descripcion?.take(2000), "descripción")
        form.poner("date", l.fecha?.takeIf { fechaDe(it) != null }, "día")
        form.poner("times", l.funciones.filter { it.contains(':') }.map { it.padStart(5, '0') }.distinct().sorted().take(MAX_FUNCIONES).joinToString(","), "funciones")
        form.poner("duration", l.duracion?.toString(), "duración")
        val recinto = l.recinto?.take(140)
        if (form.poner("venueName", recinto, "recinto")) {
            form.poner("address", l.direccion)
            // Ciudad y estado van juntos: «Mérida, Puebla» es peor que un estado vacio.
            if (l.ciudad != null && l.estado != null && form.libre("city") && form.libre("state")) {
                form.poner("city", l.ciudad)
                form.poner("state", l.estado)
            }
            // Si esta en el catalogo, sale abajo con su plano listo para elegir.
            buscar(recinto.orEmpty())
        }
        // El cupo nunca lo inventa la IA: queda vacio y se pide.
        form.poner("tickets", l.boletos.take(MAX_BOLETOS).map { BoletoNuevo(it.nombre.take(60), it.precio) }.takeIf { it.isNotEmpty() }?.aTexto(), "boletos y precios")
    }

    fun deshacer() {
        form.deshacer()
        catalogo = emptyList()
    }

    fun errores(): Map<String, String> = buildMap {
        if (orgId == null) put("cliente", "Elige de qué cliente es.")
        if (form["title"].trim().length < 2) put("title", "Escribe el nombre del evento.")
        val dia = fechaDe(form["date"])
        if (dia == null) put("date", "Elige el día.") else if (dia.isBefore(LocalDate.now(ZONA))) put("date", "Ese día ya pasó.")
        if (funciones.isEmpty()) put("times", "Agrega al menos una función.")
        if (form["venueName"].trim().length < 2) put("venueName", "Escribe el nombre del recinto.")
        if (form["mapsUrl"].isNotBlank() && !esMapa(form["mapsUrl"])) put("mapsUrl", "Pega el link de Google Maps del recinto.")
        val vistos = mutableSetOf<String>()
        boletos.forEachIndexed { i, b ->
            val precio = b.precio.toDoubleOrNull()
            when {
                b.nombre.isBlank() -> put("nombre$i", "Ponle nombre al boleto.")
                !vistos.add(subdominioDe(b.nombre)) -> put("nombre$i", "Ya hay un boleto con ese nombre.")
            }
            if (precio == null || precio < 0 || precio > 999_999) put("precio$i", "Precio, 0 si es gratis.")
            if (b.cupo.toIntOrNull()?.let { it in 0..200_000 } != true) put("cupo$i", "Cuántos por función.")
        }
    }

    fun crear() {
        intentado = true
        val org = orgId
        if (creando || org == null || errores().isNotEmpty()) return
        creando = true
        falla = null
        viewModelScope.launch {
            val f = form
            val cuerpo = JSONObject().put("title", f["title"].trim()).put("category", f["category"]).put("date", f["date"])
                .put("showtimes", JSONArray(funciones)).put("venueName", f["venueName"].trim())
                .put(
                    "tickets",
                    JSONArray(boletos.map { JSONObject().put("name", it.nombre.trim()).put("price", it.precio.toDouble()).put("quantity", it.cupo.toInt()) }),
                )
            f["duration"].toIntOrNull()?.takeIf { it in 5..1440 }?.let { cuerpo.put("durationMinutes", it) }
            for (k in listOf("description", "address", "city", "state", "mapsUrl")) if (f[k].isNotBlank()) cuerpo.put(k, f[k].trim())
            if (conPlano) cuerpo.put("catalogVenueId", elegido?.id)

            val alta = attempt { repo.crearEvento(org, cuerpo) }
            val ids = alta.getOrNull()?.optJSONArray("events").objetos().mapNotNull { it.texto("id") }
            if (ids.isEmpty()) {
                falla = alta.exceptionOrNull()?.toUserMessage("No se pudo crear el evento.") ?: "El servidor no confirmó el evento. Revisa la lista antes de repetirlo."
                creando = false
                return@launch
            }
            // El evento ya existe: lo que falle de aqui en adelante se dice, pero no se repite el alta.
            val pasos = mutableListOf(PasoAlta(if (ids.size > 1) "${ids.size} funciones creadas" else "Evento creado", true, "En borrador, todavía no se vende"))
            suspend fun paso(que: String, tarea: suspend () -> Unit) {
                val error = attempt { tarea() }.exceptionOrNull()
                pasos += PasoAlta(que, error == null, error?.toUserMessage("No se guardó."))
            }
            val marca = usarMarca
            arte.portada?.let { p -> paso("Arte del evento") { repo.arteDeEvento(ids, p.dataUrl, if (p.tipo == TipoArte.Cartel) "cartel" else "foto") } }
            // Tambien van a la ficha del cliente: de ahi sale el arte de su pagina.
            arte.artes.filter { it.tipo != TipoArte.Logo && it.id !in yaGuardado }.let { fotos ->
                if (fotos.isNotEmpty()) paso("Fotos para su página") { fotos.forEach { repo.fotoDeCliente(org, it.dataUrl) } }
            }
            arte.lectura?.colores?.takeIf { marca }?.let { c ->
                paso("Colores de la marca") {
                    repo.cambiarCliente(org, JSONObject().put("primaryColor", c[0]).put("secondaryColor", c[1]).put("accentColor", c[2]))
                }
                arte.logo?.let { l -> paso("Logotipo") { repo.imagenDeCliente(org, "logo", l.logoUrl) } }
            }
            ArtePendiente.olvidar()
            // Para que el evento ya salga en Eventos y se pueda abrir.
            attempt { auth.loadBootstrap() }
            creado = EventoCreado(org, f["title"].trim(), ids, pasos)
            creando = false
        }
    }
}

@Composable
fun PlatformNewEventScreen(organizationId: String?, onOpenEvent: (String) -> Unit, onOpenClient: (String) -> Unit, onBack: () -> Unit) {
    val vm: NuevoEventoViewModel = viewModel()
    LaunchedEffect(Unit) { vm.iniciar(organizationId) }
    val f = vm.form
    val creado = vm.creado
    val errores = if (vm.intentado) vm.errores() else emptyMap()
    val scroll = rememberScrollState()
    LaunchedEffect(creado) { if (creado != null) scroll.scrollTo(0) }

    EbtModuleScaffold(
        title = if (creado != null) "Evento creado" else "Nuevo evento",
        onBack = { if (creado != null) onOpenClient(creado.orgId) else onBack() },
    ) { padding ->
        EbtScreen {
            Column(
                Modifier.padding(padding).imePadding().verticalScroll(scroll).columna().padding(top = EbtDimens.GapSmall, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
            ) {
                if (creado != null) {
                    EbtTalon(
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                        pie = { Text(if (creado.ids.size == 1) "1 función" else "${creado.ids.size} funciones", style = MaterialTheme.typography.titleSmall) },
                    ) {
                        Text("Ya quedó", style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.82f))
                        Text(creado.titulo, style = MaterialTheme.typography.headlineLarge, modifier = Modifier.padding(top = 28.dp))
                    }
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Falta ponerlo a la venta", "Ábrelo, revísalo y abre la venta de sus boletos.")
                        PasosAlta(creado.pasos)
                        Spacer(Modifier.height(EbtDimens.Gap))
                        EbtPrimaryButton("Abrir el evento", { onOpenEvent(creado.ids.first()) }, Modifier.fillMaxWidth())
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        EbtSecondaryButton("Ver cliente", { onOpenClient(creado.orgId) }, Modifier.fillMaxWidth())
                    }
                    return@Column
                }
                ArteConIa(
                    vm.arte, "Empieza con el arte del evento", "Sube el cartel, fotos o el logo. La IA llena nombre, fecha, recinto y precios con lo que diga el arte.",
                    f.llenado, vm::deshacer, conFechas = true, enabled = !vm.creando,
                )
                if (vm.ofrecerMarca) MarcaDelArte(vm)
                if (organizationId == null) {
                    Seccion("Cliente") {
                        Elegir(vm.cliente?.name ?: "Elegir", vm.clientes.map { it.id to it.name }, etiqueta = "De quién es el evento", onPick = vm::elegirCliente)
                        ErrorDe(errores["cliente"])
                    }
                }
                Seccion("Evento") {
                    EbtTextField(f["title"], { f["title"] = it.take(140) }, "Nombre", error = errores["title"])
                    Elegir(CATEGORIAS.firstOrNull { it.first == f["category"] }?.second.orEmpty(), CATEGORIAS, etiqueta = "Tipo de evento") { f["category"] = it }
                    EbtTextField(f["description"], { f["description"] = it.take(2000) }, "Descripción (opcional)", singleLine = false)
                }
                Cuando(vm, errores)
                Donde(vm, errores)
                Boletos(vm, errores)
                Column(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    val aviso = vm.falla ?: errores.takeIf { it.isNotEmpty() }?.let { if (it.size == 1) it.values.first() else "Faltan ${it.size} datos marcados en rojo." }
                    if (aviso != null) Text(aviso, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Danger, modifier = Modifier.padding(bottom = EbtDimens.GapSmall))
                    EbtPrimaryButton(
                        when { vm.creando -> "Creando…"; vm.funciones.size > 1 -> "Crear ${vm.funciones.size} funciones"; else -> "Crear evento" },
                        vm::crear, Modifier.fillMaxWidth(), enabled = !vm.arte.ocupado, loading = vm.creando,
                    )
                }
            }
        }
    }
}

@Composable
private fun ErrorDe(texto: String?) {
    if (texto != null) Text(texto, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
}

@Composable
private fun MarcaDelArte(vm: NuevoEventoViewModel) {
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(end = EbtDimens.Gap)) {
                Text(
                    "Usar estos colores${if (vm.arte.logo != null) " y este logotipo" else ""} en la marca de ${vm.cliente?.name.orEmpty()}",
                    style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper,
                )
                Text("Cambia su panel y la página de todos sus eventos.", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                Row(Modifier.padding(top = EbtDimens.GapSmall), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    vm.arte.lectura?.colores.orEmpty().forEach { Muestra(it, 24) }
                }
            }
            EbtSwitch(checked = vm.usarMarca, onCheckedChange = { vm.usarMarca = it }, enabled = !vm.creando)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Cuando(vm: NuevoEventoViewModel, errores: Map<String, String>) {
    val f = vm.form
    var eligiendoDia by remember { mutableStateOf(false) }
    var eligiendoHora by remember { mutableStateOf(false) }
    Seccion("Cuándo") {
        EbtSecondaryButton(
            fechaDe(f["date"])?.format(DIA)?.replaceFirstChar { it.uppercase() } ?: "Elegir el día",
            { eligiendoDia = true }, Modifier.fillMaxWidth(), icon = EbtIconos.Calendario,
        )
        ErrorDe(errores["date"])
        if (vm.funciones.isNotEmpty()) Tira {
            vm.funciones.forEach { t ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(horaLegible(t), style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                    IconButton(onClick = { vm.funciones = vm.funciones - t }) {
                        Icon(Icons.Outlined.Close, contentDescription = "Quitar la función de ${horaLegible(t)}", tint = EbtColors.Muted)
                    }
                }
            }
        }
        if (vm.funciones.size < MAX_FUNCIONES) {
            EbtSecondaryButton(if (vm.funciones.isEmpty()) "Agregar la hora" else "Agregar otra función", { eligiendoHora = true }, Modifier.fillMaxWidth())
        }
        ErrorDe(errores["times"])
        EbtTextField(f["duration"], { v -> f["duration"] = v.filter(Char::isDigit).take(4) }, "Duración en minutos", keyboardType = KeyboardType.Number)
    }
    if (eligiendoDia) {
        val hoy = remember { LocalDate.now(ZONA).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli() }
        val estado = rememberDatePickerState(
            initialSelectedDateMillis = fechaDe(f["date"])?.atStartOfDay(ZoneOffset.UTC)?.toInstant()?.toEpochMilli(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis >= hoy
            },
        )
        DatePickerDialog(
            onDismissRequest = { eligiendoDia = false },
            confirmButton = {
                EbtTextButton("Usar este día", {
                    estado.selectedDateMillis?.let { f["date"] = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }
                    eligiendoDia = false
                })
            },
            dismissButton = { EbtTextButton("Cancelar", { eligiendoDia = false }) },
        ) { DatePicker(estado, showModeToggle = false) }
    }
    if (eligiendoHora) {
        val estado = rememberTimePickerState(initialHour = 19, initialMinute = 0, is24Hour = false)
        AlertDialog(
            onDismissRequest = { eligiendoHora = false },
            text = { TimePicker(estado) },
            confirmButton = {
                EbtTextButton("Agregar", {
                    vm.funciones = vm.funciones + "%02d:%02d".format(Locale.ROOT, estado.hour, estado.minute)
                    eligiendoHora = false
                })
            },
            dismissButton = { EbtTextButton("Cancelar", { eligiendoHora = false }) },
            containerColor = EbtColors.Surface,
        )
    }
}

@Composable
private fun Donde(vm: NuevoEventoViewModel, errores: Map<String, String>) {
    val f = vm.form
    Seccion("Dónde", "Escribe el nombre; si está en el catálogo, trae su plano") {
        if (vm.recintos.isNotEmpty() && f["venueName"].isBlank()) Tira {
            vm.recintos.forEach { r -> EbtFilterChip(r.name, false, { vm.elegirRecinto(r) }) }
        }
        EbtTextField(
            f["venueName"], vm::escribirRecinto, "Recinto", error = errores["venueName"],
            hint = if (vm.conPlano) "Con el plano y las zonas del catálogo." else null,
        )
        vm.catalogo.forEach { r ->
            EbtSecondaryButton(listOf(r.name, r.city).filter { it.isNotBlank() }.joinToString(", "), { vm.elegirRecinto(r) }, Modifier.fillMaxWidth(), icon = EbtIconos.Lugar)
        }
        EbtTextField(f["address"], { f["address"] = it.take(240) }, "Dirección")
        Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            EbtTextField(f["city"], { f["city"] = it.take(80) }, "Ciudad", Modifier.weight(1f))
            EbtTextField(f["state"], { f["state"] = it.take(80) }, "Estado", Modifier.weight(1f))
        }
        EbtTextField(f["mapsUrl"], { f["mapsUrl"] = it.take(600) }, "Link de Google Maps (opcional)", error = errores["mapsUrl"], keyboardType = KeyboardType.Uri)
    }
}

@Composable
private fun Boletos(vm: NuevoEventoViewModel, errores: Map<String, String>) {
    val boletos = vm.boletos
    fun cambiar(i: Int, b: BoletoNuevo) { vm.boletos = boletos.mapIndexed { j, x -> if (j == i) b else x } }
    Seccion("Boletos", "El cupo es por cada función") {
        boletos.forEachIndexed { i, b ->
            if (i > 0) EbtDivider()
            Row(verticalAlignment = Alignment.CenterVertically) {
                EbtTextField(b.nombre, { cambiar(i, b.copy(nombre = it.take(60))) }, "Boleto", Modifier.weight(1f), error = errores["nombre$i"])
                if (boletos.size > 1) IconButton(onClick = { vm.boletos = boletos.filterIndexed { j, _ -> j != i } }) {
                    Icon(Icons.Outlined.Close, contentDescription = "Quitar ${b.nombre.ifBlank { "boleto" }}", tint = EbtColors.Muted)
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                EbtTextField(
                    b.precio, { v -> cambiar(i, b.copy(precio = v.replace(',', '.').filter { it.isDigit() || it == '.' }.take(9))) }, "Precio",
                    Modifier.weight(1f), error = errores["precio$i"], keyboardType = KeyboardType.Decimal, leading = { Text("$", color = EbtColors.Muted) },
                )
                EbtTextField(
                    b.cupo, { v -> cambiar(i, b.copy(cupo = v.filter(Char::isDigit).take(6))) }, "Cupo",
                    Modifier.weight(1f), error = errores["cupo$i"], keyboardType = KeyboardType.Number,
                )
            }
        }
        if (boletos.size < MAX_BOLETOS) EbtSecondaryButton("Agregar otro boleto", { vm.boletos = boletos + BoletoNuevo() }, Modifier.fillMaxWidth())
        val porFuncion = boletos.sumOf { it.cupo.toIntOrNull() ?: 0 }
        if (porFuncion > 0) {
            val n = vm.funciones.size.coerceAtLeast(1)
            val si = boletos.sumOf { (it.cupo.toIntOrNull() ?: 0) * (it.precio.toDoubleOrNull() ?: 0.0) } * n
            Text(
                "${NumberFormat.getIntegerInstance(MX).format(porFuncion * n)} boletos en total. Si se venden todos: ${NumberFormat.getCurrencyInstance(MX).apply { maximumFractionDigits = 0 }.format(si)}.",
                style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted,
            )
        }
    }
}
