import BackgroundTasks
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
                    // Enlace del correo de compra: guarda el boleto y lo abre.
                    if let id = modelo.agregarDesdeEnlace(url.absoluteString) {
                        modelo.pestana = .cartera
                        modelo.boletoAbierto = id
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

    var body: some View {
        @Bindable var m = modelo
        let p = esquema == .dark ? Paleta.oscura : Paleta.clara
        Group {
            switch m.pestana {
            case .inicio: Inicio()
            case .comprar: Comprar()
            case .cartera: MisBoletos()
            case .info: Info()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(p.fondo.ignoresSafeArea())
        .safeAreaInset(edge: .bottom, spacing: 0) {
            BarraFlotante(pestana: $m.pestana, punto: modelo.hayNuevo && modelo.pestana != .cartera)
        }
        // «Folio copiado», «Te avisaremos…»: sobre la pantalla y la barra (bajo la paleta de la app).
        .mensajeFlotante($m.aviso)
        .environment(\.paleta, p)
        .tint(p.texto)
        .fullScreenCover(item: Binding(
            get: { modelo.boletoAbierto.map(BoletoId.init) },
            set: { modelo.boletoAbierto = $0?.id }
        )) { boleto in
            // El boleto siempre es «negro de sala», sea cual sea la apariencia de la app.
            BoletoPantalla(publicId: boleto.id).environment(\.paleta, .oscura)
        }
        .onAppear {
            DelegadoAvisos.compartido.alAbrir = { [modelo] in
                modelo.boletoAbierto = nil
                modelo.pestana = .comprar
            }
        }
        .task { await modelo.recargar() }
        // De vuelta a primer plano: pases frescos en segundo plano (la copia guardada sigue abriendo sin señal).
        .onChange(of: fase) { _, nueva in
            if nueva == .active { Task { await modelo.sincronizarTodo() } }
        }
    }
}
