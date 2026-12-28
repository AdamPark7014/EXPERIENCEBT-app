package mx.experiencebt.mobile.ui.platform

import android.app.Application
import android.content.Intent
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.ui.modulos.colorDe
import mx.experiencebt.mobile.ui.components.EbtTalon
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer

private const val DOMINIO = "experiencebt.com.mx"
private val CORREO = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$")
private val ACENTOS = Regex("\\p{Mn}+")
private val NO_SLUG = Regex("[^a-z0-9]+")

/** «Prueba Payasos» → «prueba-payasos», igual que en el panel. */
internal fun subdominioDe(s: String, escribiendo: Boolean = false): String {
    val limpio = Normalizer.normalize(s, Normalizer.Form.NFD).replace(ACENTOS, "").lowercase().replace(NO_SLUG, "-").trimStart('-').take(40)
    return if (escribiendo) limpio else limpio.trimEnd('-')
}

/** Lo que quedo del alta y a donde seguir. */
internal class ClienteCreado(val id: String, val nombre: String, val pasos: List<PasoAlta>, val ligaPromotor: String?, val pagina: String, val color: Color)

/**
 * Alta de un cliente desde el telefono (Adam, 25-12-2026): adjuntar su arte y que la IA arme la marca. Mismo recorrido y
 * mismas llamadas que `clients/nuevo` del panel.
 */
class NuevoClienteViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = PlatformRepository()

    // Negro y plata de la casa mientras el cliente no tenga colores propios.
    val form = FormularioIa(
        mapOf(
            "name" to "", "slug" to "", "email" to "", "primaryColor" to "#0a0a0a", "secondaryColor" to "#f5f5f5", "accentColor" to "#c7ccd4",
            "wordmark" to "", "tagline" to "", "promoterEmail" to "", "promoterName" to "",
        ),
    )
    val arte = ArteIa(app, viewModelScope, repo, { form["name"] }, ::aplicar)
    private var receta: JSONObject? by mutableStateOf(null)
    val logoDeIa get() = receta != null

    var intentado by mutableStateOf(false)
        private set
    var creando by mutableStateOf(false)
        private set
    var falla by mutableStateOf<String?>(null)
        private set
    internal var creado by mutableStateOf<ClienteCreado?>(null)
        private set

    fun nombrar(v: String) {
        // El subdominio sigue al nombre hasta que alguien lo cambie a mano.
        val sigue = form["slug"] == subdominioDe(form["name"])
        form["name"] = v
        if (sigue) form["slug"] = subdominioDe(v)
    }

    private fun aplicar(l: LecturaArte) {
        val nombre = l.organizador ?: l.nombreMarca.takeIf { l.conIa } ?: l.titulo
        if (form.poner("name", nombre?.take(120), "nombre")) form.poner("slug", subdominioDe(nombre.orEmpty()), "subdominio")
        form.poner("email", l.correo, "correo")
        val campos = listOf("primaryColor", "secondaryColor", "accentColor")
        l.colores?.let { c -> if (campos.all(form::libre)) campos.forEachIndexed { i, k -> form.poner(k, c[i], "colores") } }
        if (l.conIa) {
            form.poner("wordmark", l.wordmark, "nombre en pantalla")
            form.poner("tagline", l.frase, "frase")
        }
        if (l.logotipo != null) {
            receta = l.logotipo
            form.decir("logotipo")
        }
    }

    fun deshacer() {
        form.deshacer()
        receta = null
    }

    fun errores(): Map<String, String> = buildMap {
        if (form["name"].trim().length < 2) put("name", "Escribe el nombre del cliente.")
        if (subdominioDe(form["slug"]).isEmpty()) put("slug", "Escribe el subdominio.")
        val correo = form["email"].trim()
        if (correo.isEmpty()) put("email", "Escribe el correo de contacto.")
        else if (!CORREO.matches(correo)) put("email", "Revisa el correo, por ejemplo nombre@dominio.com.")
        for (k in listOf("primaryColor", "secondaryColor", "accentColor")) if (!esColor(form[k])) put(k, "Va como #0A0A0A.")
        val promotor = form["promoterEmail"].trim()
        if (promotor.isNotEmpty() && !CORREO.matches(promotor)) put("promoterEmail", "Revisa el correo, por ejemplo nombre@dominio.com.")
    }

    fun crear() {
        intentado = true
        if (creando || errores().isNotEmpty()) return
        creando = true
        falla = null
        viewModelScope.launch {
            val nombre = form["name"].trim()
            val correo = form["email"].trim().lowercase()
            val promotor = form["promoterEmail"].trim().lowercase()
            val cuerpo = JSONObject()
                .put("name", nombre).put("slug", subdominioDe(form["slug"])).put("email", correo).put("country", "MX").put("rootDomain", DOMINIO)
                .put("primaryColor", form["primaryColor"].trim()).put("secondaryColor", form["secondaryColor"].trim()).put("accentColor", form["accentColor"].trim())
                .put("wordmark", form["wordmark"].trim().ifEmpty { nombre }.uppercase()).put("supportEmail", correo)
                .put("adminSubtitle", "Panel del promotor").put("heroMode", "immersive")
                .put("createEventShell", true).put("createVenue", true).put("createCashierStubs", promotor.isNotEmpty())
            if (form["tagline"].isNotBlank()) cuerpo.put("description", form["tagline"].trim())
            if (promotor.isNotEmpty()) {
                val partes = form["promoterName"].trim().split(Regex("\\s+"), limit = 2)
                cuerpo.put(
                    "invite",
                    JSONObject().put("email", promotor).put("firstName", partes[0].ifEmpty { "Promotor" })
                        .put("lastName", partes.getOrNull(1) ?: nombre.take(40)),
                )
            }
            val alta = attempt { repo.crearCliente(cuerpo) }
            val r = alta.getOrNull()
            val id = r?.optJSONObject("organization")?.texto("id")
            if (id == null) {
                falla = alta.exceptionOrNull()?.toUserMessage("No se pudo dar de alta al cliente.") ?: "El servidor no confirmó el alta. Revisa la lista de clientes antes de repetirla."
                creando = false
                return@launch
            }
            // El cliente ya existe: lo que falle de aqui en adelante se dice, pero no se repite el alta.
            val pasos = mutableListOf(PasoAlta("Cliente y marca", true))
            suspend fun paso(que: String, tarea: suspend () -> Unit) {
                val f = attempt { tarea() }.exceptionOrNull()
                pasos += PasoAlta(que, f == null, f?.toUserMessage("No se guardó."))
            }
            if (promotor.isNotEmpty()) pasos += PasoAlta("Cuenta del promotor", true, promotor)
            val logo = arte.logo
            paso("Logotipo") { if (logo != null) repo.imagenDeCliente(id, "logo", logo.logoUrl) else repo.ponerLogotipo(id, receta) }
            val portada = arte.portada
            if (portada != null) paso("Portada") { repo.imagenDeCliente(id, "cover", portada.dataUrl) }
            val fotos = arte.artes.filter { it.tipo != TipoArte.Logo && it.id != portada?.id }
            fotos.forEachIndexed { i, a -> paso(if (fotos.size > 1) "Foto ${i + 1}" else "Foto") { repo.fotoDeCliente(id, a.dataUrl) } }
            paso("Página ${subdominioDe(form["slug"])}.$DOMINIO") {
                repo.abrirDominio(id, JSONObject().put("surfaces", JSONArray(listOf("storefront"))).put("mode", "event_end").put("graceDays", 7))
            }
            ArtePendiente.dejar(id, arte.artes.toList(), arte.lectura)
            PlatformScope.merge(listOf(ScopeOrg(id, nombre)))
            creado = ClienteCreado(id, nombre, pasos, r.optJSONObject("invite")?.texto("resetPath")?.let { "https://admin.$DOMINIO$it" }, "${subdominioDe(form["slug"])}.$DOMINIO", colorDe(form["primaryColor"], form["accentColor"]))
            creando = false
        }
    }
}

@Composable
fun PlatformNewClientScreen(onNewEvent: (String) -> Unit, onOpenClient: (String) -> Unit, onBack: () -> Unit) {
    val vm: NuevoClienteViewModel = viewModel()
    val f = vm.form
    val creado = vm.creado
    val errores = if (vm.intentado) vm.errores() else emptyMap()
    val scroll = rememberScrollState()
    LaunchedEffect(creado) { if (creado != null) scroll.scrollTo(0) }

    EbtModuleScaffold(
        title = if (creado != null) "Cliente creado" else "Nuevo cliente",
        onBack = { if (creado != null) onOpenClient(creado.id) else onBack() },
    ) { padding ->
        EbtScreen {
            Column(
                Modifier.padding(padding).imePadding().verticalScroll(scroll).columna().padding(top = EbtDimens.GapSmall, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
            ) {
                if (creado != null) {
                    Resultado(creado, onNewEvent, onOpenClient)
                    return@Column
                }
                ArteConIa(
                    vm.arte, "Empieza con su arte", "Sube carteles, fotos o el logo. La IA llena el nombre, los colores y el logotipo.",
                    f.llenado, vm::deshacer, conFechas = false, enabled = !vm.creando,
                )
                Seccion("Cliente") {
                    EbtTextField(f["name"], vm::nombrar, "Nombre", error = errores["name"])
                    EbtTextField(
                        f["slug"], { f["slug"] = subdominioDe(it, escribiendo = true) }, "Subdominio", error = errores["slug"],
                        hint = "${subdominioDe(f["slug"]).ifEmpty { "cliente" }}.$DOMINIO. No se puede cambiar después.", keyboardType = KeyboardType.Uri,
                    )
                    EbtTextField(f["email"], { f["email"] = it }, "Correo de contacto", error = errores["email"], keyboardType = KeyboardType.Email)
                }
                Seccion("Marca", "Así se verán su página y sus boletos") {
                    listOf("primaryColor" to "Color de fondo", "secondaryColor" to "Color del texto", "accentColor" to "Color de acento").forEach { (k, n) ->
                        EbtTextField(f[k], { f[k] = it.trim() }, n, error = errores[k], leading = { Muestra(f[k]) })
                    }
                    EbtTextField(f["wordmark"], { f["wordmark"] = it }, "Nombre en pantalla", hint = "Vacío: el nombre del cliente en mayúsculas.")
                    EbtTextField(f["tagline"], { f["tagline"] = it.take(280) }, "Frase", singleLine = false)
                    Text(
                        when {
                            vm.arte.logo != null -> "Logotipo: el que adjuntaste."
                            vm.logoDeIa -> "Logotipo: lo arma la IA con lo que leyó de su arte."
                            else -> "Logotipo: se arma uno con su nombre. Si tiene el suyo, adjúntalo arriba y márcalo como Logotipo."
                        },
                        style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted,
                    )
                }
                Seccion("Cuenta del promotor", "Opcional. Podrá ver sus ventas desde el panel y la app.") {
                    EbtTextField(f["promoterEmail"], { f["promoterEmail"] = it }, "Correo del promotor", error = errores["promoterEmail"], keyboardType = KeyboardType.Email)
                    EbtTextField(f["promoterName"], { f["promoterName"] = it }, "Nombre y apellido", imeAction = ImeAction.Done)
                }
                Column(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    val aviso = vm.falla ?: errores.takeIf { it.isNotEmpty() }?.let { if (it.size == 1) it.values.first() else "Faltan ${it.size} datos marcados en rojo." }
                    if (aviso != null) Text(aviso, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Danger, modifier = Modifier.padding(bottom = EbtDimens.GapSmall))
                    EbtPrimaryButton(
                        if (vm.creando) "Dando de alta…" else "Dar de alta", vm::crear, Modifier.fillMaxWidth(),
                        enabled = !vm.arte.ocupado, loading = vm.creando,
                    )
                }
            }
        }
    }
}

@Composable
private fun Resultado(c: ClienteCreado, onNewEvent: (String) -> Unit, onOpenClient: (String) -> Unit) {
    val context = LocalContext.current
    EbtTalon(Modifier.padding(horizontal = EbtDimens.Gutter), fondo = c.color, pie = { Text(c.pagina, style = MaterialTheme.typography.titleSmall) }) {
        Text("Ya quedó", style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.82f))
        Text(c.nombre, style = MaterialTheme.typography.headlineLarge, modifier = Modifier.padding(top = 28.dp))
    }
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        EbtSectionHeader("Sigue su evento", "Sin evento todavía no puede vender.")
        PasosAlta(c.pasos)
        Spacer(Modifier.height(EbtDimens.Gap))
        EbtPrimaryButton("Dar de alta su evento", { onNewEvent(c.id) }, Modifier.fillMaxWidth())
        Spacer(Modifier.height(EbtDimens.GapSmall))
        if (c.ligaPromotor != null) {
            EbtSecondaryButton(
                "Compartir acceso al promotor",
                {
                    val texto = "Tu cuenta de ExperienceBT está lista. Crea tu contraseña aquí: ${c.ligaPromotor}"
                    context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto), null))
                },
                Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(EbtDimens.GapSmall))
        }
        EbtSecondaryButton("Ver cliente", { onOpenClient(c.id) }, Modifier.fillMaxWidth())
    }
}

@Composable
internal fun PasosAlta(pasos: List<PasoAlta>) {
    pasos.forEach { p ->
        Row(Modifier.fillMaxWidth().padding(top = EbtDimens.GapSmall), verticalAlignment = Alignment.CenterVertically) {
            Icon(
                if (p.bien) Icons.Outlined.CheckCircle else Icons.Outlined.ErrorOutline, contentDescription = if (p.bien) "Listo" else "No se guardó",
                tint = if (p.bien) EbtColors.Success else EbtColors.Danger, modifier = Modifier.size(22.dp),
            )
            Column(Modifier.padding(start = EbtDimens.GapSmall)) {
                Text(p.nombre, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper)
                if (p.detalle != null) Text(p.detalle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            }
        }
    }
}
