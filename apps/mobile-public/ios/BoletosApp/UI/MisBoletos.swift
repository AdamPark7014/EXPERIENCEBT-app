import SwiftUI

/// Mis boletos: el del próximo evento con su QR a la vista, sin abrir nada; debajo, los demás en filas. Los pasados, aparte.
struct MisBoletos: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    /// 0 = Próximos, 1 = Pasados.
    @State private var vista = 0

    var body: some View {
        @Bindable var m = modelo
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                TituloPantalla("Mis boletos") {
                    if !modelo.ordenes.isEmpty {
                        CarteraCirculoBoton(icono: "plus", etiqueta: "Agregar boleto") { modelo.recuperarAbierto = true }
                            .accessibilityHint("Pega el enlace de tu correo o recupera tus boletos")
                    }
                }
                if modelo.ordenes.isEmpty { Vacio().columna(560) } else { CarteraLista(vista: $vista) }
            }
            .padding(.horizontal, Medida.margen).padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
        .refreshable {
            await modelo.sincronizarTodo()
            await modelo.sincronizarCuenta()
        }
        .onAppear { modelo.marcarVistas() }
        // Los envíos pendientes de otras personas (el aviso «Te enviaron 1 boleto»).
        .task { await modelo.cargarBuzon() }
        // Un boleto que se paga con la pestaña ya abierta: el contador se apaga sin tener que salir y volver.
        .onChange(of: modelo.hayNuevo) { _, n in if n { modelo.marcarVistas() } }
        .sheet(isPresented: $m.recuperarAbierto) {
            HojaRecuperar()
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
        .sheet(item: Binding(get: { modelo.detalleAbierto.map(IdOrden.init) }, set: { modelo.detalleAbierto = $0?.id }),
               onDismiss: { modelo.seguirTrasCerrar() }) { o in
            DetalleCompra(publicId: o.id)
                .presentationDetents([.large])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
    }
}

/// Envoltura identificable de un `publicId` para presentar hojas.
struct IdOrden: Identifiable { let id: String }

/// Próximos / Pasados. Las órdenes de todos los eventos y hosts van juntas por evento, del más próximo al más lejano.
private struct CarteraLista: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Binding var vista: Int

    private struct CarteraGrupoEvento: Identifiable {
        let id: String
        let inicio: Date?
        var ordenes: [OrdenGuardada]
    }

    /// Un grupo por evento (sus órdenes juntas), del más próximo al más lejano (sin fecha al final), conservando el
    /// orden de la cartera.
    private func ordenar(_ ordenes: [OrdenGuardada]) -> [OrdenGuardada] {
        var grupos: [CarteraGrupoEvento] = []
        for o in ordenes {
            let k = clave(o)
            if let i = grupos.firstIndex(where: { $0.id == k }) {
                grupos[i].ordenes.append(o)
            } else {
                grupos.append(CarteraGrupoEvento(id: k, inicio: o.iniciaEvento, ordenes: [o]))
            }
        }
        let ordenados = grupos.enumerated().sorted { a, b in
            switch (a.element.inicio, b.element.inicio) {
            case let (x?, y?) where x != y: return x < y
            case (.some, nil): return true
            case (nil, .some): return false
            default: return a.offset < b.offset
            }
        }
        return ordenados.flatMap { $0.element.ordenes }
    }

    /// Mismo host y mismo evento. Las órdenes de antes de la ronda 9 (sin slug) del host de la app son de su evento
    /// principal (la Feria), así no se parten en dos grupos.
    private func clave(_ o: OrdenGuardada) -> String {
        guard o.eventoSlug == nil, let principal = modelo.clienteDe(o.host).slugPrincipal else { return o.claveEvento }
        return "\(o.host.lowercased())|\(principal)"
    }

    private func cuenta(_ n: Int) -> String { n > 0 ? " · \(n)" : "" }

    var body: some View {
        let ahora = Date.now
        let proximos = ordenar(modelo.ordenes.filter { !$0.pasada(ahora) })
        let pasados = modelo.ordenes.filter { $0.pasada(ahora) }
            .sorted { ($0.iniciaEvento ?? .distantPast) > ($1.iniciaEvento ?? .distantPast) }
        VStack(alignment: .leading, spacing: Medida.l) {
            // Sin pasados no hay nada que separar.
            if !pasados.isEmpty {
                CarteraSegmentos(titulos: ["Próximos" + cuenta(proximos.count), "Pasados" + cuenta(pasados.count)], seleccion: $vista)
                    .frame(maxWidth: 560)
            }
            if vista == 0 || pasados.isEmpty { proximosVista(proximos) } else { filas(pasados, atenuada: true) }
        }
    }

    @ViewBuilder private func proximosVista(_ proximos: [OrdenGuardada]) -> some View {
        let recibidos = modelo.buzon.recibidas.filter { $0.pendiente && $0.codigo != nil }
        // El primero que ya se puede enseñar en la puerta va entero; los demás, en filas.
        let vivo = proximos.first { $0.pagada && $0.qrListo && $0.pases?.pases.isEmpty == false }
        let resto = proximos.filter { $0.publicId != vivo?.publicId }
        ForEach(recibidos) { t in CarteraAvisoRecibido(transferencia: t) }
        EnColumnas(lado: 380) {
            if let vivo, let datos = vivo.pases {
                CarteraBoletoVivo(orden: vivo, datos: datos).frame(maxWidth: 560).frame(maxWidth: .infinity)
            } else if proximos.isEmpty, recibidos.isEmpty {
                Text("No tienes boletos de eventos próximos.").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        } lateral: {
            VStack(alignment: .leading, spacing: 0) {
                if !resto.isEmpty {
                    if vivo != nil { TituloBloque(texto: "Tus otros boletos").padding(.top, Medida.xl) }
                    filas(resto, atenuada: false)
                }
                // Con cuenta los boletos siguen a la persona a otro teléfono: solo se ofrece a quien no ha entrado.
                if modelo.cuenta == nil {
                    Raya().padding(.top, Medida.l)
                    Button { modelo.cuentaAbierta = true } label: {
                        FilaGrupo(icono: "iphone", titulo: "Tus boletos en cualquier teléfono", detalle: "Entra o crea tu cuenta", accesorio: .flecha)
                    }
                    .buttonStyle(PresionFila())
                }
            }
        }
    }

    private func filas(_ ordenes: [OrdenGuardada], atenuada: Bool) -> some View {
        LazyVStack(spacing: 0) {
            ForEach(ordenes) { o in
                if o.publicId != ordenes.first?.publicId { DivisorFila(sangria: 70) }
                CarteraFilaCompacta(orden: o, atenuada: atenuada)
            }
        }
    }
}

private struct Vacio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    var body: some View {
        VStack(spacing: 0) {
            Image("arte_boletos").resizable().aspectRatio(16 / 10, contentMode: .fill)
                .clipShape(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous))
                .accessibilityHidden(true)
            Text("Aquí vivirán tus boletos").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .multilineTextAlignment(.center).padding(.top, Medida.xl)
            Text("Al comprar, tu QR queda guardado en este equipo y entra sin señal en la puerta.")
                .font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.center).padding(.top, Medida.s)
            BotonPrimario(texto: modelo.modoInicio == .cartelera ? "Ver eventos" : "Comprar boletos", icono: "ticket") {
                modelo.pestana = modelo.modoInicio == .cartelera ? .inicio : .comprar
            }.padding(.top, Medida.xl)
            BotonTonal(texto: "Ya compré: recuperar mis boletos", icono: "arrow.down.doc") { modelo.recuperarAbierto = true }
                .padding(.top, Medida.m)
            // Teléfono nuevo: con la cuenta, las compras de antes llegan solas.
            if modelo.cuenta == nil {
                BotonTexto(texto: "Entrar a mi cuenta", icono: "person.crop.circle") { modelo.cuentaAbierta = true }
                    .padding(.top, Medida.s)
            }
        }
    }
}
