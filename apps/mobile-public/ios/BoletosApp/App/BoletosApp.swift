import SwiftUI

@main
struct BoletosApp: App {
    @State private var modelo = Modelo()
    @AppStorage("apariencia") private var apariencia: Apariencia = .claro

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
    }
}

struct Raiz: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.colorScheme) private var esquema

    var body: some View {
        @Bindable var m = modelo
        let p = esquema == .dark ? Paleta.oscura : Paleta.clara
        TabView(selection: $m.pestana) {
            Inicio().tag(Pestana.inicio)
                .tabItem { Label("Inicio", systemImage: "safari") }
            Comprar().tag(Pestana.comprar)
                .tabItem { Label("Comprar", systemImage: "ticket") }
            MisBoletos().tag(Pestana.cartera)
                .tabItem { Label("Mis boletos", systemImage: "qrcode") }
                .badge(modelo.ordenes.filter(\.pagada).count)
            Info().tag(Pestana.info)
                .tabItem { Label("Info", systemImage: "info.circle") }
        }
        .tint(p.texto)
        .environment(\.paleta, p)
        .fullScreenCover(item: Binding(
            get: { modelo.boletoAbierto.flatMap { id in modelo.ordenes.first { $0.publicId == id } } },
            set: { modelo.boletoAbierto = $0?.publicId }
        )) { orden in
            BoletoPantalla(orden: orden).environment(\.paleta, p)
        }
        .task { await modelo.recargar() }
    }
}
