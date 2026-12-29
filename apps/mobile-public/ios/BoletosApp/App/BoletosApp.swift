import BackgroundTasks
import EquipoKit
import SwiftUI
import UserNotifications

/// Tarea semanal que renueva la llave de cada orden (`GET /orders/:publicId` entrega una nueva: mínimo 45 días).
enum RenovarLlaves {
    static let id = "mx.experiencebt.boletos.llaves"

    /// Pide al sistema correrla dentro de ~7 días (iOS decide el momento; en el simulador no corre).
    static func programar() {
        let pedido = BGAppRefreshTaskRequest(identifier: id)
        pedido.earliestBeginDate = Date.now.addingTimeInterval(7 * 24 * 3600)
        try? BGTaskScheduler.shared.submit(pedido)
    }
}

@main
struct BoletosApp: App {
    @UIApplicationDelegateAdaptor(DelegadoApp.self) private var delegadoApp
    @State private var modelo = Modelo()
    @AppStorage("apariencia") private var apariencia: Apariencia = .claro
    @Environment(\.scenePhase) private var fase

    init() {
        // Toque en un aviso de apertura → Comprar (lo conecta `Raiz` al aparecer).
        UNUserNotificationCenter.current().delegate = DelegadoAvisos.compartido
    }

    var body: some Scene {
        WindowGroup {
            Raiz()
                .environment(modelo)
                .preferredColorScheme(apariencia.esquema)
                .onOpenURL { url in
                    if modelo.abrirWidget(url) { return }
                    // Enlace del correo de compra: guarda el boleto y lo abre.
                    if let id = modelo.agregarDesdeEnlace(url.absoluteString) {
                        modelo.verComoPublico = true
                        modelo.pestana = .cartera
                        modelo.boletoAbierto = id
                    } else if let evento = Cartera.leerEnlaceEvento(url.absoluteString) {
                        // `https://{host}/events/{slug}` de un host de la lista blanca: su detalle.
                        modelo.verComoPublico = true
                        Origen.anotar(host: evento.host, enlace: url.absoluteString)
                        modelo.abrirEvento(host: evento.host, slug: evento.slug)
                    }
                }
        }
        .onChange(of: fase) { _, nueva in
            if nueva == .background { RenovarLlaves.programar() }
        }
        .backgroundTask(.appRefresh(RenovarLlaves.id)) { [modelo] in
            RenovarLlaves.programar()
            await modelo.renovarLlaves()
        }
    }
}

/// Envoltura identificable para presentar un boleto por su `publicId`.
private struct BoletoId: Identifiable { let id: String }

struct Raiz: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.colorScheme) private var esquema
    @Environment(\.scenePhase) private var fase
    @State private var teclado = false

    var body: some View {
        GeometryReader { geo in
            #if DEBUG
            if MuestraWidget.pedida { MuestraWidget() } else { app(ancho: .de(geo.size.width)) }
            #else
            app(ancho: .de(geo.size.width))
            #endif
        }
    }

    private func app(ancho: Ancho) -> some View {
        @Bindable var m = modelo
        let p = modelo.paleta(oscuro: esquema == .dark)
        // En columna y no con `safeAreaInset`: una pila de navegación no se entera de ese margen y la barra le tapaba el final.
        return VStack(spacing: 0) {
            Group {
                if modelo.enTrabajo, let s = modelo.cuenta {
                    // Una cuenta del equipo abre directo los módulos de su puesto; sus boletos quedan a un toque.
                    EquipoVista(correo: s.correo, rol: s.puesto.rawValue,
                                renovar: { [modelo] in await modelo.accesoEquipo() },
                                verPublico: { modelo.verComoPublico = true },
                                salir: { modelo.salirCuenta() })
                        .id("\(s.correo)|\(s.puesto.rawValue)")
                } else if modelo.plataforma {
                    HStack(spacing: 0) {
                        // En la compra manda el paso en curso: el menú estorbaría.
                        if ancho.grande, modelo.rutas.last != .comprar { RielPlataforma(pendientes: pendientes) }
                        PilaPlataforma()
                    }
                } else {
                    switch m.pestana {
                    case .inicio, .buscar, .guardados, .cuenta: InicioPila()
                    case .comprar: NavigationStack { Comprar() }
                    case .cartera: MisBoletos()
                    case .info: Info()
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            // En el detalle de un evento y en su compra manda la barra de «Comprar»; con el teclado abierto, el teclado.
            if !enDetalle, !modelo.enTrabajo, !teclado, !modelo.plataforma || !ancho.grande {
                BarraPestanas(pestana: $m.pestana, pestanas: pestanas, pendientes: pendientes) { t in
                    if t == .buscar { modelo.filtroBuscar = nil }
                }
                // El contenido se mete un poco debajo de la barra, donde se desvanece.
                .padding(.top, -BarraPestanas.velo)
            }
        }
        .background(p.fondo.ignoresSafeArea())
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in teclado = true }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in teclado = false }
        // «Folio copiado», «Te avisaremos…»: sobre la pantalla y la barra (bajo la paleta de la app).
        .mensajeFlotante($m.aviso)
        .environment(\.paleta, p)
        .environment(\.ancho, ancho)
        .tint(p.texto)
        .fullScreenCover(item: Binding(
            get: { modelo.boletoAbierto.map(BoletoId.init) },
            set: { modelo.boletoAbierto = $0?.id }
        ), onDismiss: { modelo.seguirTrasCerrar() }) { boleto in
            // El boleto siempre es «negro de sala» (con el acento del cliente), sea cual sea la apariencia de la app.
            BoletoPantalla(publicId: boleto.id)
                .environment(\.paleta, modelo.paletaBoleto(modelo.ordenes.first { $0.publicId == boleto.id }))
        }
        .onAppear {
            modelo.ponerAtajos()
            Atajos.compartido.alAbrir = { [modelo] abrir, orden in modelo.abrirAtajo(abrir, orden: orden) }
            DelegadoAvisos.compartido.alAbrirBoletos = { [modelo] in
                modelo.boletoAbierto = nil
                modelo.verComoPublico = true
                modelo.pestana = .cartera
            }
            DelegadoAvisos.compartido.alAbrir = { [modelo] evento in
                modelo.boletoAbierto = nil
                modelo.verComoPublico = true
                if modelo.plataforma {
                    if let evento { modelo.abrirEvento(host: evento.host, slug: evento.slug) } else { modelo.pestana = .inicio }
                    return
                }
                if modelo.modoInicio == .cartelera {
                    modelo.pestana = .inicio
                    if let e = modelo.carga.evento { modelo.abrirEvento(host: modelo.hostCompra, slug: e.slug) }
                } else {
                    modelo.pestana = .comprar
                }
            }
        }
        .task {
            await modelo.recargar()
            await modelo.bajarClientesDeOrdenes()
            await modelo.registrarPush()
            await modelo.programarAvisosEvento()
        }
        // El widget de la pantalla de inicio: el boleto que sigue, con la foto de su evento.
        .task(id: modelo.firmaWidget) { await modelo.actualizarWidget() }
        // Avisos push: token nuevo, guardados o compras distintos.
        .onReceive(NotificationCenter.default.publisher(for: AvisosPush.tokenCambio)) { _ in
            Task { await modelo.registrarPush() }
        }
        .onChange(of: modelo.favoritos) { Task { await modelo.registrarPush() } }
        .onChange(of: modelo.ordenes.map(\.publicId)) {
            Task {
                await modelo.registrarPush()
                await modelo.ligarCompras()
            }
        }
        // Si se pagó, se canceló o cambió de fecha, sus avisos y el atajo del ícono también cambian.
        .onChange(of: modelo.firmaAvisos) {
            modelo.ponerAtajos()
            Task { await modelo.programarAvisosEvento() }
        }
        // Cuenta entre teléfonos (ola 3 §3.1): desde Info y Mis boletos.
        .fullScreenCover(isPresented: $m.cuentaAbierta) {
            HojaCuenta().environment(\.paleta, p)
        }
        // De vuelta a primer plano: pases frescos en segundo plano (la copia guardada sigue abriendo sin señal) y la
        // marca y la ficha del cliente si su copia tiene más de 30 min.
        .onChange(of: fase) { _, nueva in
            if nueva == .active { Task { await modelo.alVolverAPrimerPlano() } }
        }
        // En modo cartelera no hay pestaña Comprar: se compra desde el detalle de cada evento.
        .onChange(of: modelo.modoInicio) { _, modo in
            if modo == .cartelera, modelo.pestana == .comprar { modelo.pestana = .inicio }
        }
    }

    /// Hay una pantalla apilada sobre Inicio (evento o compra): se vuelve con «Atrás».
    private var enDetalle: Bool { (modelo.plataforma || modelo.pestana == .inicio) && !modelo.rutas.isEmpty }

    private var pendientes: Int {
        modelo.ordenes.filter { $0.pagada && $0.nueva == true }.count + modelo.buzon.recibidas.filter(\.pendiente).count
    }

    private var pestanas: [Pestana] {
        if modelo.plataforma { return [.inicio, .buscar, .cartera, .guardados, .cuenta] }
        return modelo.modoInicio == .cartelera ? [.inicio, .cartera, .info] : [.inicio, .comprar, .cartera, .info]
    }
}

/// Inicio con su pila: detalle de evento y Comprar de un evento de la cartelera.
struct InicioPila: View {
    @Environment(Modelo.self) private var modelo

    var body: some View {
        @Bindable var m = modelo
        NavigationStack(path: $m.rutas) {
            Group {
                if modelo.modoInicio == .cartelera {
                    Cartelera()
                } else {
                    Inicio()
                }
            }
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: Ruta.self) { ruta in
                switch ruta {
                case let .evento(host, slug):
                    DetalleEvento(host: host, slug: slug)
                case .comprar:
                    Comprar(apilado: true)
                case .dia:
                    Info()
                }
            }
        }
    }
}
