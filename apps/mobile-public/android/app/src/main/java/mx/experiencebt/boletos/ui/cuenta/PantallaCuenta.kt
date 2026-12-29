package mx.experiencebt.boletos.ui.cuenta

import android.Manifest
import android.os.Build
import android.util.Patterns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.avisos.AvisosApertura
import mx.experiencebt.boletos.data.Sesion
import mx.experiencebt.boletos.data.cliente.Encuadre
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.ui.EstadoCuenta
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.FilaInterruptor
import mx.experiencebt.boletos.ui.components.FilaModulo
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.GrupoModulos
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.RadioMaqueta
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.theme.TemaPaleta
import mx.experiencebt.boletos.ui.theme.paletaPara
import mx.experiencebt.boletos.ui.tickets.PantallaCompleta
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.ui.wallet.AvisoRecibido
import mx.experiencebt.boletos.ui.wallet.RecibirConCodigo
import mx.experiencebt.boletos.ui.wallet.coloresCampo

private enum class Modo { Entrar, Crear, Olvide }

/**
 * Cuenta del comprador (ola 3 §3.1): con sesión, las compras de este teléfono quedan en la cuenta y las de otros
 * teléfonos llegan solas a «Mis boletos». La cuenta es opcional: comprar sigue sin registrarse.
 */
@Composable
fun PantallaCuenta(modelo: AppModelo, cerrar: () -> Unit, irACartera: () -> Unit = cerrar) {
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    var correo by rememberSaveable { mutableStateOf(BuildConfig.DEMO && (Demo.pantalla == "cuenta-correo" || Demo.pantalla == "cuenta-codigo")) }
    DisposableEffect(Unit) { onDispose { modelo.reiniciarCuenta() } }

    val s = sesion
    val volver = { correo = false; modelo.reiniciarCuenta() }
    when {
        s != null -> PantallaCompleta(cerrar) { Hoja { ConSesion(modelo, s, cerrar, irACartera) } }
        correo -> PantallaCompleta(volver, sobreFoto = true) { ConCorreo(modelo, volver) }
        // La foto manda: esta pantalla es oscura en los dos temas.
        else -> TemaPaleta(paletaPara(oscuro = true, acento = modelo.acento)) {
            PantallaCompleta(cerrar) { Portada(modelo, cerrar) { modelo.reiniciarCuenta(); correo = true } }
        }
    }
}

@Composable
private fun Hoja(contenido: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxSize().statusBarsPadding().imePadding().verticalScroll(rememberScrollState()).navigationBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(Modifier.widthIn(max = 640.dp).fillMaxWidth().padding(horizontal = Medidas.l).padding(bottom = Medidas.xxl), content = contenido)
    }
}

/**
 * Entrar: la foto del evento a toda la pantalla y las formas de entrar que el servidor atiende. Las que no atiende no
 * se dibujan (hoy Apple solo entra desde iPhone).
 */
@Composable
private fun Portada(modelo: AppModelo, cerrar: () -> Unit, usarCorreo: () -> Unit) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    val accesos by modelo.accesos.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { modelo.cargarAccesos() }
    BoxWithConstraints(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(p.profundo, Color.Black)))) {
        val alto = maxHeight
        // En un teléfono corto el título baja de tamaño para no subirse a la parte clara de la foto.
        val titulo = if (alto < 700.dp) 34f else 42f
        FotoAcceso(modelo, Modifier.fillMaxWidth().height(alto * 0.7f))
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(
                    0f to Color.Black.copy(alpha = 0.35f), 0.2f to Color.Black.copy(alpha = 0.05f),
                    0.42f to Color.Black.copy(alpha = 0.55f), 0.66f to Color.Black, 1f to Color.Black,
                ),
            ),
        )
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).heightIn(min = alto).statusBarsPadding().navigationBarsPadding(),
            verticalArrangement = Arrangement.Bottom, horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(Modifier.widthIn(max = 520.dp).fillMaxWidth().padding(horizontal = 22.dp).padding(top = 72.dp, bottom = Medidas.m)) {
                TopeLetra(1.3f) {
                    Text(
                        "Tus boletos, en cualquier teléfono", style = MaterialTheme.typography.displaySmall.copy(fontSize = titulo.sp, lineHeight = (titulo * 1.07f).sp),
                        color = Color.White, modifier = Modifier.semantics { heading() },
                    )
                }
                Text(
                    "Entra una vez y quedan guardados contigo.", style = MaterialTheme.typography.bodyLarge, color = Color(0xFFD5D9DF),
                    modifier = Modifier.padding(top = Medidas.m, bottom = Medidas.xl),
                )
                (estado as? EstadoCuenta.Error)?.let {
                    Franja(
                        Icons.Outlined.ErrorOutline, "No se pudo entrar", texto = it.mensaje,
                        modifier = Modifier.padding(bottom = Medidas.l).semantics { liveRegion = LiveRegionMode.Polite },
                    )
                }
                val google = "google" in accesos
                val enviando = estado is EstadoCuenta.Enviando
                if (google) {
                    BotonEntrar("Continuar con Google", Color.White, Color(0xFF0B0D10), cargando = enviando, logo = true) {
                        Acciones.abrirWeb(ctx, modelo.prepararAcceso("google"))
                    }
                    Spacer(Modifier.height(Medidas.m))
                }
                BotonEntrar(
                    "Usar mi correo", if (google) Color.Transparent else Color.White, if (google) Color.White else Color(0xFF0B0D10),
                    cargando = !google && enviando, onClick = usarCorreo,
                )
                BotonTexto("Seguir sin cuenta", onClick = cerrar, modifier = Modifier.fillMaxWidth().padding(top = Medidas.xs), color = Color.White)
            }
        }
    }
}

/** La foto de entrar: la de ExperienceBT o la del cliente. Sin foto no se dibuja nada y queda el color de atrás. */
@Composable
private fun FotoAcceso(modelo: AppModelo, modifier: Modifier) {
    if (modelo.marketplace) {
        Image(painterResource(R.drawable.foto_ebt), null, modifier, contentScale = ContentScale.Crop)
        return
    }
    val c = modelo.catalogoApp
    val foto = c.portada?.takeIf { c.portadaEsFoto }
        ?: c.fotoLlegar?.takeIf { u -> Encuadre.leer(u).let { it.conocido && !it.cartel } }
    if (foto != null) ImagenCliente(foto, null, modifier, respaldo = {})
}

private val VeloCorreo = Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.35f), Color.Black.copy(alpha = 0.82f)))

@Composable
private fun BotonEntrar(texto: String, fondo: Color, tinta: Color, cargando: Boolean = false, logo: Boolean = false, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(CircleShape).background(fondo)
            .then(if (fondo == Color.Transparent) Modifier.border(1.dp, Color.White.copy(alpha = 0.45f), CircleShape) else Modifier)
            .clickable(enabled = !cargando, role = Role.Button, onClick = onClick).padding(horizontal = Medidas.l, vertical = Medidas.m),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
    ) {
        if (cargando) {
            CircularProgressIndicator(Modifier.size(22.dp).semantics { contentDescription = "Entrando" }, color = tinta, strokeWidth = 2.5.dp)
        } else {
            // El sello de Google a color, como piden sus reglas de marca.
            if (logo) {
                Icon(painterResource(R.drawable.ic_google), null, Modifier.size(20.dp), tint = Color.Unspecified)
                Spacer(Modifier.width(Medidas.m))
            }
            Text(texto, style = MaterialTheme.typography.titleMedium, color = tinta, textAlign = TextAlign.Center)
        }
    }
}

@Composable
private fun ConCorreo(modelo: AppModelo, volver: () -> Unit) {
    val p = LocalPaleta.current
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    var modo by rememberSaveable { mutableStateOf(Modo.Entrar) }
    var correo by rememberSaveable { mutableStateOf("") }
    var contrasena by rememberSaveable { mutableStateOf("") }
    var nombre by rememberSaveable { mutableStateOf("") }
    var apellido by rememberSaveable { mutableStateOf("") }
    var intento by rememberSaveable { mutableStateOf(false) }
    val correoOk = Patterns.EMAIL_ADDRESS.matcher(correo.trim()).matches()
    val claveOk = contrasena.length in 8..128
    val nombreOk = nombre.isNotBlank()
    val enviando = estado is EstadoCuenta.Enviando
    // Verificación en dos pasos: el campo sale cuando el servidor lo pide y se queda hasta cambiar correo o contraseña.
    var pideCodigo by rememberSaveable { mutableStateOf(BuildConfig.DEMO && Demo.pantalla == "cuenta-codigo") }
    var codigo by rememberSaveable { mutableStateOf("") }
    val focoCodigo = remember { FocusRequester() }
    LaunchedEffect(estado) { if (estado is EstadoCuenta.PideCodigo) { pideCodigo = true; codigo = ""; intento = false } }
    LaunchedEffect(pideCodigo) { if (pideCodigo) focoCodigo.requestFocus() }
    val olvidarCodigo = { pideCodigo = false; codigo = "" }
    val cambiar: (Modo) -> Unit = { modo = it; intento = false; olvidarCodigo(); modelo.reiniciarCuenta() }

    val enviar: () -> Unit = {
        intento = true
        when (modo) {
            Modo.Entrar -> if (correoOk && claveOk && (!pideCodigo || codigo.isNotBlank())) modelo.entrar(correo, contrasena, codigo.takeIf { pideCodigo })
            Modo.Crear -> if (correoOk && claveOk && nombreOk) modelo.registrarCuenta(nombre, apellido, correo, contrasena)
            Modo.Olvide -> if (correoOk) modelo.olvideContrasena(correo)
        }
    }

    Column(
        Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).navigationBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(p.profundo, Color.Black)))) {
            FotoAcceso(modelo, Modifier.matchParentSize())
            Box(Modifier.matchParentSize().background(VeloCorreo))
            // El borde de arriba de la hoja blanca.
            Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(26.dp).clip(RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)).background(p.fondo))
            Column(
                Modifier.align(Alignment.BottomCenter).statusBarsPadding().widthIn(max = 640.dp).fillMaxWidth().padding(horizontal = Medidas.l)
                    .padding(top = Medidas.s, bottom = 44.dp),
            ) {
                BotonRedondo(Icons.AutoMirrored.Outlined.ArrowBack, "Volver", onClick = volver, vidrio = true)
                Spacer(Modifier.height(72.dp))
                TopeLetra(1.3f) {
                    Text(
                        when (modo) {
                            Modo.Entrar -> "Entra con tu correo"
                            Modo.Crear -> "Crear cuenta"
                            Modo.Olvide -> "Elegir contraseña"
                        },
                        style = MaterialTheme.typography.displaySmall, color = Color.White, modifier = Modifier.semantics { heading() },
                    )
                }
                Text(
                    when (modo) {
                        Modo.Olvide -> "Te mandamos un enlace para elegir una contraseña nueva. Al abrirlo, tu correo queda confirmado y aparecen todas las compras hechas con él."
                        Modo.Entrar -> "Si cambias o pierdes tu teléfono, entras y ahí están tus boletos."
                        Modo.Crear -> "Las compras de este equipo se guardan en tu cuenta al entrar."
                    },
                    style = MaterialTheme.typography.bodyLarge, color = Color(0xFFD5D9DF), modifier = Modifier.padding(top = Medidas.xs),
                )
            }
        }
        Column(Modifier.widthIn(max = 640.dp).fillMaxWidth().padding(horizontal = Medidas.l).padding(bottom = Medidas.xxl)) {
            if (modo == Modo.Crear) {
                Campo(nombre, { nombre = it }, "Nombre", error = intento && !nombreOk, ayuda = "Escribe tu nombre", capitalizar = true)
                Spacer(Modifier.height(Medidas.s))
                Campo(apellido, { apellido = it }, "Apellido (opcional)", capitalizar = true)
                Spacer(Modifier.height(Medidas.s))
            }
            Campo(
                correo, { correo = it; olvidarCodigo(); if (!enviando) modelo.reiniciarCuenta() }, "Correo",
                error = intento && !correoOk, ayuda = "Revisa tu correo", tipo = KeyboardType.Email,
                accion = if (modo == Modo.Olvide) ImeAction.Send else ImeAction.Next, alEnviar = enviar,
            )
            if (modo != Modo.Olvide) {
                Spacer(Modifier.height(Medidas.s))
                CampoClave(
                    contrasena, { contrasena = it; olvidarCodigo(); if (!enviando) modelo.reiniciarCuenta() },
                    if (modo == Modo.Crear) "Contraseña (mínimo 8)" else "Contraseña",
                    error = intento && !claveOk, alEnviar = enviar,
                )
            }
            if (modo == Modo.Entrar && pideCodigo) {
                val mal = (estado as? EstadoCuenta.PideCodigo)?.error ?: if (intento && codigo.isBlank()) "Escribe el código" else null
                Spacer(Modifier.height(Medidas.s))
                OutlinedTextField(
                    value = codigo, onValueChange = { codigo = it.take(20); if (!enviando) modelo.reiniciarCuenta() },
                    label = { Text("Código de verificación") }, singleLine = true, isError = mal != null,
                    supportingText = { Text(mal ?: "El de tu app de autenticación o uno de respaldo") },
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false, imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { enviar() }),
                    colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth().focusRequester(focoCodigo),
                )
            }
            Spacer(Modifier.height(Medidas.m))
            BotonPrimario(
                when (modo) {
                    Modo.Entrar -> "Entrar"
                    Modo.Crear -> "Crear cuenta"
                    Modo.Olvide -> "Enviar enlace"
                },
                onClick = enviar, cargando = enviando, modifier = Modifier.fillMaxWidth(),
            )

            Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
                when (val e = estado) {
                    EstadoCuenta.CorreoEnviado -> {
                        Spacer(Modifier.height(Medidas.l))
                        Franja(Icons.Outlined.MarkEmailRead, "Revisa tu correo", texto = "Si hay una cuenta con ese correo, te llegó el enlace. Búscalo también en Spam y Promociones.")
                    }
                    is EstadoCuenta.Error -> {
                        Spacer(Modifier.height(Medidas.l))
                        Franja(Icons.Outlined.ErrorOutline, "No se pudo", texto = e.mensaje)
                    }
                    else -> Unit
                }
            }

            Spacer(Modifier.height(Medidas.l))
            when (modo) {
                Modo.Entrar -> {
                    BotonTexto("Crear cuenta", onClick = { cambiar(Modo.Crear) }, color = p.acentoTexto)
                    BotonTexto("Olvidé mi contraseña", onClick = { cambiar(Modo.Olvide) }, color = p.apagado)
                }
                else -> BotonTexto("Ya tengo cuenta", onClick = { cambiar(Modo.Entrar) }, color = p.acentoTexto)
            }

            Text(
                "Comprar no necesita cuenta. Tus boletos guardados abren sin señal con o sin sesión.", style = MaterialTheme.typography.bodyMedium,
                color = p.apagado, modifier = Modifier.padding(top = Medidas.l),
            )
        }
    }
}

@Composable
private fun ConSesion(modelo: AppModelo, s: Sesion, cerrar: () -> Unit, irACartera: () -> Unit) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val sincronizando by modelo.sincronizando.collectAsStateWithLifecycle()
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val avisos by modelo.avisosEventos.collectAsStateWithLifecycle()
    var borrar by rememberSaveable { mutableStateOf(false) }
    var codigo by rememberSaveable { mutableStateOf(false) }
    var privacidad by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) { modelo.cargarBuzon() }
    val ahora = remember { System.currentTimeMillis() }
    val porAceptar = buzon.recibidas.filter { it.pendiente(ahora) && it.codigo != null }
    val pagadas = ordenes.filter { it.pagada }
    val permiso = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        if (AvisosApertura.permitidas(ctx)) modelo.cambiarAvisosEventos(true) else modelo.avisar(SIN_PERMISO)
    }

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        TopeLetra(1.3f) {
            Row(Modifier.fillMaxWidth().padding(top = Medidas.l), verticalAlignment = Alignment.CenterVertically) {
                Text("Tu cuenta", style = MaterialTheme.typography.displaySmall, color = p.texto, modifier = Modifier.weight(1f).semantics { heading() })
                BotonTexto("Listo", onClick = cerrar)
            }
        }
        Row(Modifier.padding(horizontal = Medidas.xs), verticalAlignment = Alignment.CenterVertically) {
            Avatar(s.nombre.ifBlank { s.correo })
            Spacer(Modifier.width(Medidas.l))
            Column(Modifier.weight(1f)) {
                if (s.nombre.isNotBlank()) {
                    Text(s.nombre, style = MaterialTheme.typography.headlineSmall, color = p.texto)
                    Text(s.correo, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                } else {
                    Text(s.correo, style = MaterialTheme.typography.titleMedium, color = p.texto)
                }
            }
        }
        Cifras(
            listOf(
                Triple(pagadas.count { !it.pasada(ahora) }, "Próximos", irACartera),
                Triple(pagadas.count { it.pasada(ahora) }, "Vividos", irACartera),
                Triple(porAceptar.size, "Por aceptar", null),
            ),
        )
        porAceptar.forEach { AvisoRecibido(modelo, it) }

        GrupoModulos {
            FilaModulo(
                Modulo.Boletos, if (sincronizando) "Actualizando…" else "Traer mis compras", "De la web u otro equipo", chevron = !sincronizando,
                onClick = if (sincronizando) null else ({ modelo.sincronizarCuenta() }),
            )
            if (!s.verificada) {
                val enviado = estado is EstadoCuenta.CorreoEnviado
                FilaModulo(
                    Modulo.Chat, if (enviado) "Revisa tu correo" else "Confirmar mi correo",
                    if (enviado) "Abre el enlace y elige tu contraseña" else "Para ver lo que compraste sin cuenta",
                    divisor = true, chevron = !enviado, onClick = if (enviado) null else ({ modelo.olvideContrasena(s.correo) }),
                )
            }
            FilaModulo(Modulo.Comprar, "Tengo un código", "Para recibir un boleto", divisor = true) { codigo = true }
            FilaInterruptor(Modulo.Avisos, "Avisos", "Un día y 2 horas antes", avisos, divisor = true) { si ->
                when {
                    !si -> modelo.cambiarAvisosEventos(false)
                    AvisosApertura.permitidas(ctx) -> modelo.cambiarAvisosEventos(true)
                    Build.VERSION.SDK_INT >= 33 -> permiso.launch(Manifest.permission.POST_NOTIFICATIONS)
                    else -> modelo.avisar(SIN_PERMISO)
                }
            }
            FilaModulo(Modulo.Escudo, "Privacidad y datos", divisor = true) { privacidad = true }
        }
        (estado as? EstadoCuenta.Error)?.takeIf { !borrar }?.let { Franja(Icons.Outlined.ErrorOutline, "No se pudo", texto = it.mensaje) }

        Box(
            Modifier.fillMaxWidth().superficie(28.dp).clickable(role = Role.Button) {
                modelo.salirCuenta()
                modelo.avisar("Sesión cerrada. Tus boletos se quedan en este equipo.")
            }.heightIn(min = 52.dp).padding(horizontal = Medidas.l, vertical = 14.dp),
            contentAlignment = Alignment.Center,
        ) { Text("Cerrar sesión", style = MaterialTheme.typography.titleMedium, color = p.texto) }
        BotonTexto("Eliminar mi cuenta", onClick = { borrar = true }, modifier = Modifier.fillMaxWidth(), color = p.apagado)
    }

    if (codigo) HojaCodigo(modelo) { codigo = false }
    if (privacidad) {
        HojaSimple(onCerrar = { privacidad = false }) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())) {
                Text("Privacidad y datos", style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.semantics { heading() })
                Text(
                    "Tu cuenta guarda tu nombre, tu correo y tus compras para mostrarte tus boletos en cualquier teléfono.",
                    style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(top = Medidas.s, bottom = Medidas.l),
                )
                FilaModulo(Modulo.Escudo, "Aviso de privacidad") { Acciones.abrirWeb(ctx, modelo.catalogoApp.web + "/privacidad") }
                FilaModulo(Modulo.Recibo, "Términos y condiciones", divisor = true) { Acciones.abrirWeb(ctx, modelo.catalogoApp.web + "/terminos") }
            }
        }
    }

    if (borrar) DialogoBorrar(modelo, s, cerrar = { borrar = false }, borrada = { borrar = false; cerrar() })
}

/** Escribir el código de un boleto que mandó otra persona. */
@Composable
internal fun HojaCodigo(modelo: AppModelo, cerrar: () -> Unit) {
    HojaSimple(onCerrar = cerrar) {
        Column(Modifier.fillMaxWidth().imePadding().verticalScroll(rememberScrollState())) { RecibirConCodigo(modelo, cerrar) }
    }
}

/** Confirmar que se borra la cuenta; con contraseña si la cuenta la tiene. */
@Composable
internal fun DialogoBorrar(modelo: AppModelo, s: Sesion, cerrar: () -> Unit, borrada: () -> Unit) {
    val p = LocalPaleta.current
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    var clave by rememberSaveable { mutableStateOf("") }
    val enviando = estado is EstadoCuenta.Enviando
    AlertDialog(
        onDismissRequest = { if (!enviando) { cerrar(); modelo.reiniciarCuenta() } },
        title = { Text("¿Eliminar tu cuenta?") },
        text = {
            Column {
                Text(
                    "Se borran tu cuenta y tus datos. Tus compras siguen siendo válidas y los boletos de este equipo siguen abriendo.",
                    style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                )
                Spacer(Modifier.height(Medidas.m))
                if (s.conClave) CampoClave(clave, { clave = it }, "Tu contraseña", error = false, alEnviar = {})
                (estado as? EstadoCuenta.Error)?.let {
                    Spacer(Modifier.height(Medidas.s))
                    Text(it.mensaje, color = p.error, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            TextButton(enabled = (!s.conClave || clave.length >= 8) && !enviando, onClick = { modelo.borrarCuenta(clave.takeIf { s.conClave }) { borrada() } }) {
                Text(if (enviando) "Eliminando…" else "Eliminar", color = p.error)
            }
        },
        dismissButton = {
            TextButton(enabled = !enviando, onClick = { cerrar(); modelo.reiniciarCuenta() }) { Text("Cancelar", color = p.texto) }
        },
        containerColor = p.superficie,
    )
}

internal const val SIN_PERMISO = "Activa las notificaciones en Ajustes para avisarte"

/** Iniciales sobre los colores de la app: hasta dos letras del nombre (o la del correo). */
@Composable
private fun Avatar(nombre: String) {
    val p = LocalPaleta.current
    val letras = nombre.substringBefore('@').split(' ', '.').filter { it.isNotBlank() && !it.equals("de", true) }
        .take(2).joinToString("") { it.take(1) }.uppercase()
    // El segundo tono es el profundo del cliente: el blanco se lee en cualquier marca.
    Box(
        Modifier.size(72.dp).clip(CircleShape).background(Brush.linearGradient(listOf(Color(0xFF6D4AF2), p.profundo))),
        contentAlignment = Alignment.Center,
    ) {
        TopeLetra(1f) { Text(letras, style = MaterialTheme.typography.headlineSmall, color = Color.White, modifier = Modifier.clearAndSetSemantics { }) }
    }
}

/** Tres cifras de un vistazo, separadas por una línea. */
@Composable
internal fun Cifras(lista: List<Triple<Int, String, (() -> Unit)?>>) {
    val p = LocalPaleta.current
    TopeLetra(1.2f) {
        Row(Modifier.fillMaxWidth().superficie(RadioMaqueta).height(IntrinsicSize.Min), verticalAlignment = Alignment.CenterVertically) {
            lista.forEachIndexed { i, (n, etiqueta, accion) ->
                if (i > 0) Box(Modifier.padding(vertical = 18.dp).width(1.dp).fillMaxHeight().background(p.linea))
                Column(
                    Modifier.weight(1f).then(if (accion != null) Modifier.clickable(role = Role.Button, onClick = accion) else Modifier)
                        .padding(vertical = 14.dp, horizontal = 4.dp).semantics(mergeDescendants = true) { },
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text("$n", style = MaterialTheme.typography.displaySmall, color = p.texto)
                    Text(etiqueta, style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

@Composable
internal fun Campo(
    valor: String,
    cambiar: (String) -> Unit,
    etiqueta: String,
    error: Boolean = false,
    ayuda: String? = null,
    tipo: KeyboardType = KeyboardType.Text,
    accion: ImeAction = ImeAction.Next,
    capitalizar: Boolean = false,
    alEnviar: () -> Unit = {},
) {
    OutlinedTextField(
        value = valor, onValueChange = cambiar, label = { Text(etiqueta) }, singleLine = true,
        isError = error, supportingText = if (error && ayuda != null) ({ Text(ayuda) }) else null,
        keyboardOptions = KeyboardOptions(
            keyboardType = tipo, imeAction = accion,
            capitalization = if (capitalizar) KeyboardCapitalization.Words else KeyboardCapitalization.None,
            autoCorrectEnabled = false,
        ),
        keyboardActions = KeyboardActions(onSend = { alEnviar() }),
        colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
private fun CampoClave(valor: String, cambiar: (String) -> Unit, etiqueta: String, error: Boolean, alEnviar: () -> Unit) {
    val p = LocalPaleta.current
    var ver by rememberSaveable { mutableStateOf(false) }
    OutlinedTextField(
        value = valor, onValueChange = cambiar, label = { Text(etiqueta) }, singleLine = true,
        isError = error, supportingText = if (error) ({ Text("Al menos 8 caracteres") }) else null,
        visualTransformation = if (ver) VisualTransformation.None else PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Send, autoCorrectEnabled = false),
        keyboardActions = KeyboardActions(onSend = { alEnviar() }),
        trailingIcon = {
            IconButton(onClick = { ver = !ver }, modifier = Modifier.semantics { contentDescription = if (ver) "Ocultar contraseña" else "Mostrar contraseña" }) {
                Icon(if (ver) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, null, tint = p.apagado)
            }
        },
        colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(),
    )
}
