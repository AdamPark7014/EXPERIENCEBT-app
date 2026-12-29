package mx.experiencebt.boletos.ui.plataforma

import mx.experiencebt.boletos.widget.WidgetBoleto
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.compose.foundation.layout.height
import mx.experiencebt.boletos.ui.theme.Cromo
import androidx.compose.ui.semantics.clearAndSetSemantics
import mx.experiencebt.boletos.ui.home.iniciales
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.size
import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.avisos.AvisosApertura
import mx.experiencebt.boletos.data.EventoTrabajo
import mx.experiencebt.boletos.data.Puesto
import mx.experiencebt.boletos.data.Sesion
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.EstadoCuenta
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.FilaInterruptor
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.RespaldoEvento
import mx.experiencebt.boletos.ui.components.FilaModulo
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.GrupoModulos
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.components.TintaCromo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.cuenta.DialogoBorrar
import mx.experiencebt.boletos.ui.cuenta.SIN_PERMISO
import mx.experiencebt.boletos.ui.info.Segmentado
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.ui.wallet.AvisoRecibido
import java.time.Instant
import mx.experiencebt.boletos.ui.components.LocalAncho

/**
 * Cuenta. Cada tipo de cuenta ve lo suyo: sin sesión, por qué entrar; el comprador, sus boletos; una cuenta de trabajo,
 * su puesto y el regreso a sus módulos (`EquipoVista`). Los boletos personales de quien trabaja van aparte.
 */
@Composable
internal fun PantallaCuentaEbt(modelo: AppModelo, entrar: () -> Unit, irABoletos: () -> Unit, recuperar: () -> Unit) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    val apariencia by modelo.apariencia.collectAsStateWithLifecycle()
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    var privacidad by rememberSaveable { mutableStateOf(false) }
    var borrar by rememberSaveable { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = Medidas.margen).padding(bottom = Medidas.xl),
    ) {
        TituloGrande("Cuenta")
        val s = sesion
        val doble = LocalAncho.current.doble
        // Quién es y su trabajo a la izquierda; lo personal y los ajustes a la derecha.
        EnColumnas(doble, principal = {
        when {
            s == null -> SinSesion(entrar, recuperar)
            s.puesto.trabaja -> CuentaTrabajo(modelo, s, irABoletos)
            else -> CuentaComprador(modelo, s)
        }
        if (s != null) (estado as? EstadoCuenta.Error)?.takeIf { !borrar }?.let {
            Franja(Icons.Outlined.ErrorOutline, "No se pudo", texto = it.mensaje, modifier = Modifier.padding(top = Medidas.l))
        }
        }) {
        if (doble && s != null) {
            TituloSeccion("Lo personal", Modifier.padding(bottom = Medidas.m))
            Personales(modelo, s, irABoletos.takeIf { s.puesto.trabaja }, arriba = false)
        }
        if (doble && s == null) TituloSeccion("Apariencia", Modifier.padding(bottom = Medidas.m)) else Titulo("Apariencia")
        Segmentado(apariencia) { modelo.cambiarApariencia(it) }

        Titulo("Ayuda y datos")
        GrupoModulos {
            FilasContacto(modelo.catalogoApp, folio = null)
            FilaModulo(Modulo.Escudo, if (s == null) "Privacidad y términos" else "Privacidad y sesión", divisor = true) { privacidad = true }
        }
        if (s != null) BotonTexto(
            "Cerrar sesión",
            onClick = {
                modelo.salirCuenta()
                modelo.avisar("Sesión cerrada. Tus boletos se quedan en este equipo.")
            },
            modifier = Modifier.fillMaxWidth().padding(top = Medidas.m),
        )
        Text(
            "Versión ${BuildConfig.VERSION_NAME}", style = Dato.etiqueta, color = p.apagado, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(top = Medidas.m),
        )
        }
    }

    if (privacidad) {
        val s = sesion
        HojaSimple(onCerrar = { privacidad = false }) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())) {
                Text("Privacidad y datos", style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.semantics { heading() })
                Text(
                    if (s == null) "Puedes ver eventos y comprar sin cuenta. Tus boletos quedan guardados en este equipo."
                    else "Tu cuenta guarda tu nombre, tu correo y tus compras para mostrarte tus boletos en cualquier teléfono.",
                    style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(top = Medidas.s, bottom = Medidas.l),
                )
                FilaModulo(Modulo.Escudo, "Aviso de privacidad") { Acciones.abrirWeb(ctx, modelo.catalogoApp.web + "/privacidad") }
                FilaModulo(Modulo.Recibo, "Términos y condiciones", divisor = true) { Acciones.abrirWeb(ctx, modelo.catalogoApp.web + "/terminos") }
                when {
                    s == null -> Unit
                    // Una cuenta de trabajo la da de baja quien administra el equipo: aquí el servidor la rechazaría.
                    s.puesto.trabaja -> Text(
                        "Tu cuenta de trabajo la administra tu equipo. Para darla de baja, pídelo a quien te dio el acceso.",
                        style = MaterialTheme.typography.bodyMedium, color = p.apagado, modifier = Modifier.padding(top = Medidas.l),
                    )
                    else -> BotonTexto(
                        "Eliminar mi cuenta", onClick = { privacidad = false; borrar = true }, color = p.error,
                        modifier = Modifier.fillMaxWidth().padding(top = Medidas.m),
                    )
                }
            }
        }
    }
    sesion?.let { s -> if (borrar) DialogoBorrar(modelo, s, cerrar = { borrar = false }, borrada = { borrar = false }) }
}

/** Dos columnas en tableta horizontal; una debajo de la otra en lo demás. */
@Composable
private fun EnColumnas(doble: Boolean, principal: @Composable () -> Unit, lateral: @Composable () -> Unit) {
    if (doble) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Medidas.xl)) {
            Column(Modifier.weight(1.15f)) { principal() }
            Column(Modifier.weight(1f)) { lateral() }
        }
    } else {
        principal()
        lateral()
    }
}

@Composable
private fun Titulo(texto: String) = TituloSeccion(texto, Modifier.padding(top = Medidas.xl, bottom = Medidas.m))

@Composable
private fun SinSesion(entrar: () -> Unit, recuperar: () -> Unit) {
    val forma = RoundedCornerShape(Medidas.radioPase)
    Box(Modifier.fillMaxWidth().heightIn(min = 300.dp).clip(forma).background(TintaCromo)) {
        Image(painterResource(R.drawable.foto_ebt), null, Modifier.matchParentSize(), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter)
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(0f to Color.Transparent, 0.4f to Color.Black.copy(alpha = 0.45f), 0.8f to Color.Black.copy(alpha = 0.92f))))
        Column(Modifier.align(Alignment.BottomStart).padding(18.dp)) {
            TopeLetra(1.4f) {
                Text("Tus boletos, en cualquier teléfono", style = MaterialTheme.typography.headlineMedium, color = Color.White)
            }
            Text(
                "Entra con la cuenta de siempre. Si trabajas en un evento, se abren las herramientas de tu puesto.",
                style = MaterialTheme.typography.bodyMedium, color = Color(0xFFDDE1E6), modifier = Modifier.padding(top = Medidas.xs, bottom = Medidas.l),
            )
            BotonPrimario("Entrar o crear cuenta", onClick = entrar, modifier = Modifier.fillMaxWidth())
        }
    }
    GrupoModulos(Modifier.padding(top = Medidas.l)) {
        FilaModulo(Modulo.Recuperar, "Recuperar mis boletos", "Te mandamos el enlace a tu correo", onClick = recuperar)
    }
}

private val FondoCredencial = Brush.linearGradient(listOf(Color(0xFF15181D), Color(0xFF0A0B0D), Color(0xFF12305F)))

/** Quién es, su puesto y sus cifras: la credencial de la cuenta. */
@Composable
private fun Credencial(s: Sesion, tipo: String, cifras: List<Pair<String, String>>) {
    val quien = s.nombre.ifBlank { s.correo }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Medidas.radioPase)).background(FondoCredencial).padding(18.dp)) {
        Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { }, verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(60.dp).clip(CircleShape).background(Cromo.suave), contentAlignment = Alignment.Center) {
                TopeLetra(1f) { Text(iniciales(quien), style = MaterialTheme.typography.headlineSmall, color = TintaCromo, modifier = Modifier.clearAndSetSemantics { }) }
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(quien, style = MaterialTheme.typography.headlineSmall, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(if (s.puesto.trabaja || s.nombre.isBlank()) tipo else s.correo, style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.78f), maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
        if (cifras.isNotEmpty()) TopeLetra(1.3f) {
            Column {
                Box(Modifier.padding(top = Medidas.l).fillMaxWidth().height(1.dp).background(Color.White.copy(alpha = 0.18f)))
                Row(Modifier.fillMaxWidth().padding(top = Medidas.l), horizontalArrangement = Arrangement.spacedBy(Medidas.l)) {
                    cifras.forEach { (n, que) ->
                        // El nombre del cliente es más largo que una cifra: lleva más ancho y letra de texto.
                        val cifra = n.all(Char::isDigit)
                        Column(Modifier.weight(if (cifra) 1f else 1.5f).semantics(mergeDescendants = true) { }) {
                            Text(n, style = if (cifra) Dato.medio else MaterialTheme.typography.titleMedium, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(que, style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.78f))
                        }
                    }
                }
            }
        }
    }
}

/** Quién es y lo suyo; los accesos a sus boletos viven en Inicio. */
@Composable
private fun CuentaComprador(modelo: AppModelo, s: Sesion) {
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { modelo.cargarBuzon() }
    val ahora = remember { System.currentTimeMillis() }
    val pagadas = ordenes.filter { it.pagada }
    val porAceptar = buzon.recibidas.filter { it.pendiente(ahora) && it.codigo != null }
    val proximos = pagadas.count { !it.pasada(ahora) }

    Credencial(s, s.puesto.nombre, listOf("$proximos" to if (proximos == 1) "compra próxima" else "compras próximas", "${pagadas.size - proximos}" to "ya vividas"))
    porAceptar.forEach { AvisoRecibido(modelo, it, Modifier.padding(top = Medidas.m)) }
    if (!LocalAncho.current.doble) Personales(modelo, s, null)
}

/** Lo de comprador: juntar compras, confirmar el correo y los avisos del día. */
@Composable
private fun Personales(modelo: AppModelo, s: Sesion, irABoletos: (() -> Unit)?, arriba: Boolean = irABoletos == null) {
    val sincronizando by modelo.sincronizando.collectAsStateWithLifecycle()
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    GrupoModulos(Modifier.padding(top = if (arriba) Medidas.l else 0.dp)) {
        if (irABoletos != null) FilaModulo(Modulo.Boletos, "Mis boletos", "Los que compraste para ti", onClick = irABoletos)
        if (!s.verificada) {
            val enviado = estado is EstadoCuenta.CorreoEnviado
            FilaModulo(
                Modulo.Chat, if (enviado) "Revisa tu correo" else "Confirmar mi correo",
                if (enviado) "Abre el enlace y elige tu contraseña" else "Para ver lo que compraste sin cuenta",
                divisor = irABoletos != null, chevron = !enviado, onClick = if (enviado) null else ({ modelo.olvideContrasena(s.correo) }),
            )
        }
        FilaModulo(
            Modulo.Recibo, if (sincronizando) "Actualizando…" else "Traer mis compras", "De la web u otro equipo",
            divisor = irABoletos != null || !s.verificada, chevron = !sincronizando, onClick = if (sincronizando) null else ({ modelo.sincronizarCuenta() }),
        )
        FilaAvisos(modelo, divisor = true)
        FilaWidget()
    }
}

/** Pone «Tu próximo boleto» en la pantalla de inicio. Solo sale si el teléfono lo admite y todavía no está puesto. */
@Composable
private fun FilaWidget() {
    val ctx = LocalContext.current
    var puede by remember { mutableStateOf(false) }
    LifecycleResumeEffect(Unit) {
        puede = WidgetBoleto.sePuedePoner(ctx)
        onPauseOrDispose { }
    }
    if (puede) FilaModulo(Modulo.Boletos, "Boleto en tu pantalla de inicio", "Tu próximo evento y su QR a un toque", divisor = true) { WidgetBoleto.pedirPoner(ctx) }
}

/** El interruptor de los avisos del día del evento; pide el permiso la primera vez. */
@Composable
internal fun FilaAvisos(modelo: AppModelo, divisor: Boolean = false) {
    val ctx = LocalContext.current
    val avisos by modelo.avisosEventos.collectAsStateWithLifecycle()
    val permiso = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        if (AvisosApertura.permitidas(ctx)) modelo.cambiarAvisosEventos(true) else modelo.avisar(SIN_PERMISO)
    }
    FilaInterruptor(Modulo.Avisos, "Avisos de mis eventos", "Un día y 2 horas antes", avisos, divisor = divisor) { si ->
        when {
            !si -> modelo.cambiarAvisosEventos(false)
            AvisosApertura.permitidas(ctx) -> modelo.cambiarAvisosEventos(true)
            Build.VERSION.SDK_INT >= 33 -> permiso.launch(Manifest.permission.POST_NOTIFICATIONS)
            else -> modelo.avisar(SIN_PERMISO)
        }
    }
}

/** Una cuenta de trabajo que está viendo la app como comprador: su puesto, lo que sigue y el regreso a sus módulos. */
@Composable
private fun CuentaTrabajo(modelo: AppModelo, s: Sesion, irABoletos: () -> Unit) {
    val p = LocalPaleta.current
    val trabajo by modelo.asignado.collectAsStateWithLifecycle()
    val sincronizando by modelo.sincronizando.collectAsStateWithLifecycle()
    val ahora = remember { Instant.now() }
    val puesto = s.puesto
    val eventos = trabajo?.vigentes(ahora).orEmpty()
    val quien = trabajo?.cliente?.takeIf { puesto != Puesto.Plataforma }

    Credencial(
        s, puesto.nombre,
        buildList {
            if (quien != null) add(quien to "Cliente")
            if (trabajo != null) add("${eventos.size}" to if (eventos.size == 1) "evento próximo" else "eventos próximos")
        },
    )

    Titulo("Tu trabajo")
    if (trabajo == null) {
        Text(
            if (sincronizando) "Buscando tus eventos…" else "Conéctate para ver tus eventos asignados.",
            style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(bottom = Medidas.m),
        )
    } else if (eventos.isEmpty()) {
        Text(
            if (puesto == Puesto.Acceso || puesto == Puesto.Taquilla) "No tienes eventos asignados. Pide a tu encargado que te asigne uno." else "No hay eventos próximos.",
            style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(bottom = Medidas.m),
        )
    }
    if (eventos.isNotEmpty()) GrupoModulos(Modifier.padding(bottom = Medidas.l)) {
        eventos.take(3).forEachIndexed { i, e -> FilaTrabajo(e, renglonDe(e, puesto), divisor = i > 0) }
    }
    BotonPrimario("Volver a mi trabajo", onClick = { modelo.verComoPublico(false) }, modifier = Modifier.fillMaxWidth())

    if (!LocalAncho.current.doble) {
        Titulo("Lo personal")
        Personales(modelo, s, irABoletos)
    }
}

/** Un evento asignado, con su cartel: se reconoce antes de leerse. */
@Composable
private fun FilaTrabajo(e: EventoTrabajo, linea: String, divisor: Boolean) {
    val p = LocalPaleta.current
    if (divisor) Divisor()
    Row(Modifier.fillMaxWidth().padding(vertical = Medidas.s), verticalAlignment = Alignment.CenterVertically) {
        val forma = Modifier.size(52.dp).clip(RoundedCornerShape(14.dp))
        ImagenCliente(e.imagen, null, forma) { RespaldoEvento(e.titulo, forma) }
        Column(Modifier.weight(1f).padding(start = Medidas.m)) {
            Text(e.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto)
            if (linea.isNotBlank()) Text(linea, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        }
    }
}

private fun renglonDe(e: EventoTrabajo, puesto: Puesto): String =
    listOfNotNull(
        Fechas.en(e.zona).rango(e.inicia, e.termina).takeIf { it.isNotBlank() },
        e.estacion?.takeIf { it.isNotBlank() },
        // Quien administra ExperienceBT ve eventos de varios clientes: hace falta saber de cuál.
        e.cliente?.takeIf { puesto == Puesto.Plataforma },
    ).joinToString(", ")
