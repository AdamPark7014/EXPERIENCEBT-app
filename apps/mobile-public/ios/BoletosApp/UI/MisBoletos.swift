import SwiftUI

/// Mis boletos: título con «+» → Próximos / Pasados → aviso de boletos que te enviaron → el próximo evento en tarjeta
/// grande (foto, faltan N días, zona/fila/lugares y «Abrir QR») y los demás en fila compacta → «Para el día de…».
/// El boleto abierto vive en `CarteraBoleto.swift` y el detalle de la compra en `DetalleCompra.swift`.
struct MisBoletos: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.ancho) private var ancho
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
                if modelo.ordenes.isEmpty {
                    Vacio().columna(560)
                } else {
                    EnColumnas(lado: 380) {
                        CarteraLista(vista: $vista)
                    } lateral: {
                        if vista == 0 { DiaDeLaFeria().padding(.top, ancho.doble ? 0 : Medida.l + Medida.s) }
                    }
                }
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
        // Un boleto que se paga con la pestaña ya abierta: el punto rosa se apaga sin tener que salir y volver.
        .onChange(of: modelo.hayNuevo) { _, n in if n { modelo.marcarVistas() } }
        .sheet(isPresented: $m.recuperarAbierto) {
            HojaRecuperar()
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
        .sheet(item: Binding(get: { modelo.detalleAbierto.map(IdOrden.init) }, set: { modelo.detalleAbierto = $0?.id })) { o in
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
        let recibidos = modelo.buzon.recibidas.filter { $0.pendiente && $0.codigo != nil }
        VStack(alignment: .leading, spacing: Medida.l) {
            CarteraSegmentos(
                titulos: ["Próximos" + cuenta(proximos.count), "Pasados" + cuenta(pasados.count)],
                seleccion: $vista
            )
            if vista == 0 {
                proximosVista(proximos, recibidos)
            } else {
                pasadosVista(pasados)
            }
        }
    }

    @ViewBuilder
    private func proximosVista(_ proximos: [OrdenGuardada], _ recibidos: [Transferencia]) -> some View {
        // La tarjeta grande es del próximo evento con boletos pagados; las demás órdenes van en fila compacta.
        let destacada = proximos.first { $0.pagada }
        ForEach(recibidos) { t in CarteraAvisoRecibido(transferencia: t) }
        if let destacada { CarteraTarjetaGrande(orden: destacada) }
        ForEach(proximos.filter { $0.publicId != destacada?.publicId }) { o in CarteraFilaCompacta(orden: o) }
        if proximos.isEmpty && recibidos.isEmpty {
            Text("No tienes boletos de eventos próximos.").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder
    private func pasadosVista(_ pasados: [OrdenGuardada]) -> some View {
        if pasados.isEmpty {
            Text("Aquí aparecen los boletos de los eventos que ya pasaron.").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            ForEach(pasados) { o in CarteraFilaCompacta(orden: o, atenuada: true) }
        }
    }
}

/// Lo que sirve tener a la mano el día del evento: llegar, agregar otro boleto y cómo entrar.
private struct DiaDeLaFeria: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.openURL) private var abrir

    var body: some View {
        let pr = modelo.presentacion
        // En modo cartelera, «Cómo llegar» abre el mapa de la sede del próximo evento con boletos.
        let proxima = modelo.ordenes.filter { !$0.pasada() }.compactMap { o -> (Date, String)? in
            guard let d = o.iniciaEvento, let s = o.sede, !s.isEmpty else { return nil }
            return (d, s)
        }.min { $0.0 < $1.0 }
        let titulo = modelo.modoInicio == .evento ? pr.diaTitulo : "Para el día del evento"
        Grupo(titulo: titulo) {
            if modelo.modoInicio == .evento {
                Button { modelo.pestana = .info } label: {
                    FilaGrupo(icono: "mappin.and.ellipse", titulo: "Cómo llegar", detalle: pr.sede ?? pr.lugarCorto, accesorio: .flecha)
                }
                .buttonStyle(PresionFila())
                DivisorFila()
            } else if let proxima, let destino = mapa(proxima.1) {
                Button { abrir(destino) } label: {
                    FilaGrupo(icono: "mappin.and.ellipse", titulo: "Cómo llegar", detalle: proxima.1, accesorio: .flecha)
                }
                .buttonStyle(PresionFila())
                DivisorFila()
            }
            Button { modelo.recuperarAbierto = true } label: {
                FilaGrupo(icono: "doc.on.clipboard", titulo: "Agregar otro boleto", detalle: "Pega el enlace o recupéralo con tu correo", accesorio: .flecha)
            }
            .buttonStyle(PresionFila())
            // La app ExperienceBT ya tiene su pestaña Cuenta: aquí solo hace falta para entrar.
            if !modelo.plataforma || modelo.cuenta == nil {
                DivisorFila()
                Button { modelo.cuentaAbierta = true } label: {
                    FilaGrupo(icono: "iphone.radiowaves.left.and.right",
                              titulo: modelo.cuenta == nil ? "Tus boletos en cualquier teléfono" : "Tu cuenta",
                              detalle: modelo.cuenta?.correo ?? "Entra o crea tu cuenta", accesorio: .flecha)
                }
                .buttonStyle(PresionFila())
            }
            DivisorFila()
            FilaGrupo(icono: "sun.max", titulo: "En la puerta", detalle: "Abre tu boleto: el brillo sube solo para el lector")
            DivisorFila()
            FilaGrupo(icono: "wifi.slash", titulo: "Sin señal también entra", detalle: "El QR se firma en este equipo cada pocos segundos")
        }
    }

    private func mapa(_ sede: String) -> URL? {
        sede.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed).flatMap { URL(string: "maps://?q=\($0)") }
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
