package mx.experiencebt.boletos.ui.plataforma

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
import androidx.compose.foundation.layout.height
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
import mx.experiencebt.boletos.data.Herramienta
import mx.experiencebt.boletos.data.Puesto
import mx.experiencebt.boletos.data.Sesion
import mx.experiencebt.boletos.data.Trabajo
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.EstadoCuenta
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.FilaInterruptor
import mx.experiencebt.boletos.ui.components.FilaModulo
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.GrupoModulos
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.MarcaEbt
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.bordeCromo
import mx.experiencebt.boletos.ui.cuenta.DialogoBorrar
import mx.experiencebt.boletos.ui.cuenta.HojaCodigo
import mx.experiencebt.boletos.ui.cuenta.SIN_PERMISO
import mx.experiencebt.boletos.ui.home.AccesoRapido
import mx.experiencebt.boletos.ui.home.MosaicoAccesos
import mx.experiencebt.boletos.ui.info.Segmentado
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.ui.wallet.AvisoRecibido
import java.time.Instant
import mx.experiencebt.boletos.ui.components.LocalAncho

/**
 * Cuenta. Cada tipo de cuenta ve lo suyo: sin sesión, por qué entrar; el comprador, sus boletos; una cuenta de trabajo,
 * su puesto, sus eventos y las secciones que sí puede abrir. Los boletos personales de quien trabaja van aparte.
 */
@Composable
internal fun PantallaCuentaEbt(modelo: AppModelo, entrar: () -> Unit, irABoletos: () -> Unit, recuperar: () -> Unit, irAGuardados: () -> Unit) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    val apariencia by modelo.apariencia.collectAsStateWithLifecycle()
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    var privacidad by rememberSaveable { mutableStateOf(false) }
    var borrar by rememberSaveable { mutableStateOf(false) }
    var codigo by rememberSaveable { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = Medidas.margen).padding(bottom = Medidas.xl),
    ) {
        TituloGrande("Cuenta")
        val s = sesion
        val doble = LocalAncho.current.doble
        // Quién es y su trabajo a la izquierda; lo personal y los ajustes a la derecha.
        EnColumnas(doble, principal = {
        when {
            s == null -> SinSesion(entrar, recuperar, irAGuardados)
            s.puesto.trabaja -> CuentaTrabajo(modelo, s, irABoletos)
            else -> CuentaComprador(modelo, s, irABoletos, recuperar, irAGuardados, codigo = { codigo = true })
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
                modelo.avisar("Sesión cerrada. Tus boletos se quedan en este teléfono.")
            },
            modifier = Modifier.fillMaxWidth().padding(top = Medidas.m),
        )
        Text(
            "Versión ${BuildConfig.VERSION_NAME}", style = Dato.etiqueta, color = p.apagado, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(top = Medidas.m),
        )
        }
    }

    if (codigo) HojaCodigo(modelo) { codigo = false }
    if (privacidad) {
        val s = sesion
        HojaSimple(onCerrar = { privacidad = false }) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())) {
                Text("Privacidad y datos", style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.semantics { heading() })
                Text(
                    if (s == null) "Puedes ver eventos y comprar sin cuenta. Tus boletos quedan guardados en este teléfono."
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
private fun SinSesion(entrar: () -> Unit, recuperar: () -> Unit, irAGuardados: () -> Unit) {
    val forma = RoundedCornerShape(28.dp)
    Box(Modifier.fillMaxWidth().heightIn(min = 300.dp).clip(forma).background(TintaCromo)) {
        Image(painterResource(R.drawable.foto_ebt), null, Modifier.matchParentSize(), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter)
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(0f to Color.Transparent, 0.4f to Color.Black.copy(alpha = 0.45f), 0.8f to Color.Black.copy(alpha = 0.92f))))
        Column(Modifier.align(Alignment.BottomStart).padding(18.dp)) {
            TopeLetra(1.4f) {
                Text("Tus boletos, en cualquier teléfono", style = MaterialTheme.typography.headlineMedium, color = Color.White)
            }
            Text(
                "Entra con la cuenta de siempre. Si trabajas en un evento, aquí ves también lo de tu puesto.",
                style = MaterialTheme.typography.bodyMedium, color = Color(0xFFDDE1E6), modifier = Modifier.padding(top = Medidas.xs, bottom = Medidas.l),
            )
            BotonPrimario("Entrar o crear cuenta", onClick = entrar, modifier = Modifier.fillMaxWidth())
        }
    }
    GrupoModulos(Modifier.padding(top = Medidas.l)) {
        FilaModulo(Modulo.Recuperar, "Recuperar mis boletos", "Te mandamos el enlace a tu correo", onClick = recuperar)
        FilaModulo(Modulo.Corazon, "Eventos guardados", divisor = true, onClick = irAGuardados)
    }
}

/** La credencial: quién es, qué tipo de cuenta tiene y sus cifras. El mismo cromo del logo, en claro y en oscuro. */
@Composable
private fun Credencial(s: Sesion, tipo: String, cifras: List<Pair<String, String>>) {
    val p = LocalPaleta.current
    val tinta = if (p.oscuro) Color.White else TintaCromo
    val segunda = if (p.oscuro) Color(0xFFC3C9D1) else Color(0xFF3F4650)
    val forma = RoundedCornerShape(28.dp)
    Column(Modifier.fillMaxWidth().clip(forma).background(if (p.oscuro) Cromo.grafito else Cromo.suave).bordeCromo(28.dp).padding(20.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AvatarCromo(s.nombre.ifBlank { s.correo }, 60.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(s.nombre.ifBlank { s.correo }, style = MaterialTheme.typography.headlineSmall, color = tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(tipo, style = MaterialTheme.typography.titleSmall, color = segunda)
            }
            MarcaEbt(Modifier.align(Alignment.Top), lado = 28.dp)
        }
        if (cifras.isNotEmpty()) TopeLetra(1.3f) {
            Row(Modifier.fillMaxWidth().padding(top = 18.dp), horizontalArrangement = Arrangement.spacedBy(Medidas.l)) {
                cifras.forEach { (n, que) ->
                    // El nombre del cliente es más largo que una cifra: lleva más ancho y letra de texto.
                    val cifra = n.all(Char::isDigit)
                    Column(Modifier.weight(if (cifra) 1f else 1.5f).semantics(mergeDescendants = true) { }) {
                        Text(n, style = if (cifra) Dato.medio else MaterialTheme.typography.titleMedium, color = tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(que, style = MaterialTheme.typography.bodySmall, color = segunda)
                    }
                }
            }
        }
    }
}

@Composable
private fun CuentaComprador(
    modelo: AppModelo, s: Sesion, irABoletos: () -> Unit, recuperar: () -> Unit, irAGuardados: () -> Unit, codigo: () -> Unit,
) {
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { modelo.cargarBuzon() }
    val ahora = remember { System.currentTimeMillis() }
    val pagadas = ordenes.filter { it.pagada }
    val porAceptar = buzon.recibidas.filter { it.pendiente(ahora) && it.codigo != null }
    val proximos = pagadas.count { !it.pasada(ahora) }

    Credencial(s, s.puesto.nombre, listOf("$proximos" to if (proximos == 1) "compra próxima" else "compras próximas", "${pagadas.size - proximos}" to "ya vividas"))
    porAceptar.forEach { AvisoRecibido(modelo, it, Modifier.padding(top = Medidas.m)) }
    MosaicoAccesos(
        listOf(
            AccesoRapido("Mis boletos", Modulo.Boletos, accion = irABoletos),
            AccesoRapido("Guardados", Modulo.Corazon, accion = irAGuardados),
            AccesoRapido("Tengo un código", Modulo.Regalo, accion = codigo),
            AccesoRapido("Recuperar", Modulo.Recuperar, accion = recuperar),
        ),
        Modifier.padding(top = Medidas.l),
    )
    if (!LocalAncho.current.doble) Personales(modelo, s, null)
}

/** Lo de comprador: juntar compras, confirmar el correo y los avisos del día. */
@Composable
private fun Personales(modelo: AppModelo, s: Sesion, irABoletos: (() -> Unit)?, arriba: Boolean = irABoletos == null) {
    val ctx = LocalContext.current
    val sincronizando by modelo.sincronizando.collectAsStateWithLifecycle()
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    val avisos by modelo.avisosEventos.collectAsStateWithLifecycle()
    val permiso = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        if (AvisosApertura.permitidas(ctx)) modelo.cambiarAvisosEventos(true) else modelo.avisar(SIN_PERMISO)
    }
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
            Modulo.Recibo, if (sincronizando) "Actualizando…" else "Traer mis compras", "De la web u otro teléfono",
            divisor = irABoletos != null || !s.verificada, chevron = !sincronizando, onClick = if (sincronizando) null else ({ modelo.sincronizarCuenta() }),
        )
        FilaInterruptor(Modulo.Avisos, "Avisos de mis eventos", "Un día y 2 horas antes", avisos, divisor = true) { si ->
            when {
                !si -> modelo.cambiarAvisosEventos(false)
                AvisosApertura.permitidas(ctx) -> modelo.cambiarAvisosEventos(true)
                Build.VERSION.SDK_INT >= 33 -> permiso.launch(Manifest.permission.POST_NOTIFICATIONS)
                else -> modelo.avisar(SIN_PERMISO)
            }
        }
    }
}

private fun moduloDe(h: Herramienta): Modulo = when (h) {
    Herramienta.Eventos -> Modulo.Calendario
    Herramienta.Ventas -> Modulo.Recibo
    Herramienta.Reportes -> Modulo.Estrella
    Herramienta.Aforo -> Modulo.Equipo
    Herramienta.Escanear -> Modulo.Boletos
    Herramienta.Clientes -> Modulo.Cuenta
    Herramienta.Cuentas -> Modulo.Pago
    Herramienta.Recintos -> Modulo.Mapa3d
}

/** Una cuenta de trabajo: su puesto, sus eventos y las secciones del panel que su puesto abre. */
@Composable
private fun CuentaTrabajo(modelo: AppModelo, s: Sesion, irABoletos: () -> Unit) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val trabajo by modelo.asignado.collectAsStateWithLifecycle()
    val sincronizando by modelo.sincronizando.collectAsStateWithLifecycle()
    val ahora = remember { Instant.now() }
    val puesto = s.puesto
    val eventos = trabajo?.vigentes(ahora).orEmpty()
    val herramientas = puesto.herramientas.filter { h -> trabajo?.puede(h) ?: true }
    val app = remember { Acciones.hayAppEquipo(ctx) }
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
        eventos.take(3).forEachIndexed { i, e -> FilaModulo(Modulo.Calendario, e.titulo, renglonDe(e, puesto), divisor = i > 0) }
    }
    // Un puesto con una sola sección no necesita mosaico: su botón ya es esa sección.
    if (herramientas.size > 1) MosaicoAccesos(
        herramientas.map { h -> AccesoRapido(h.titulo, moduloDe(h)) { Acciones.abrirWeb(ctx, h.url) } }, Modifier.padding(bottom = Medidas.l),
    )
    val taquilla = trabajo?.taquilla?.takeIf { puesto == Puesto.Taquilla }
    when {
        app -> BotonPrimario("Abrir la app del equipo", onClick = { Acciones.abrirAppEquipo(ctx) }, modifier = Modifier.fillMaxWidth())
        taquilla != null -> {
            BotonPrimario("Empezar a vender", onClick = { Acciones.abrirWeb(ctx, taquilla) }, modifier = Modifier.fillMaxWidth())
            if (Herramienta.Escanear in herramientas) {
                Spacer(Modifier.height(Medidas.s))
                BotonTonal("Escanear boletos", onClick = { Acciones.abrirWeb(ctx, Herramienta.Escanear.url) }, modifier = Modifier.fillMaxWidth())
            }
        }
        herramientas == listOf(Herramienta.Escanear) ->
            BotonPrimario("Escanear boletos", onClick = { Acciones.abrirWeb(ctx, Herramienta.Escanear.url) }, modifier = Modifier.fillMaxWidth())
        herramientas.isNotEmpty() -> BotonPrimario("Abrir el panel", onClick = { Acciones.abrirWeb(ctx, Herramienta.PANEL) }, modifier = Modifier.fillMaxWidth())
        else -> Text("Tu puesto no tiene secciones abiertas. Pídelas a quien administra tu equipo.", style = MaterialTheme.typography.bodyLarge, color = p.apagado)
    }

    if (!LocalAncho.current.doble) {
        Titulo("Lo personal")
        Personales(modelo, s, irABoletos)
    }
}

private fun renglonDe(e: EventoTrabajo, puesto: Puesto): String =
    listOfNotNull(
        Fechas.rango(e.inicia, e.termina).takeIf { it.isNotBlank() },
        e.estacion?.takeIf { it.isNotBlank() },
        // Quien administra ExperienceBT ve eventos de varios clientes: hace falta saber de cuál.
        e.cliente?.takeIf { puesto == Puesto.Plataforma },
    ).joinToString(", ")
