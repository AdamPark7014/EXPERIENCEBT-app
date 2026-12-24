import SwiftUI

/// «Agregar / Recuperar mis boletos» (§4.6): pegar el enlace del correo (con `PasteButton`, sin el aviso del
/// portapapeles), ayuda si no aparece el correo y, con el correo de compra, pedir que se reenvíen los enlaces
/// (`POST /orders/recover`). Si la API aún no lo tiene (404), queda la ayuda para encontrar el correo.
struct HojaRecuperar: View {
    enum Paso { case pegar, correo }
    enum Envio: Equatable { case nada, enviando, enviado, espera, sinServicio, error(String) }

    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.openURL) private var abrir
    @Environment(\.accessibilityReduceMotion) private var quieto
    @State private var paso: Paso = .pegar
    @State private var texto = ""
    @State private var errorEnlace = false
    @State private var ayuda = false
    @State private var correo = ""
    @State private var intento = false
    @State private var envio: Envio = .nada
    /// Tienda a la que se pide el reenvío (cada cliente tiene sus compras): la de la app o una de la cartera.
    @State private var tienda: String?

    /// Tiendas posibles: la del cliente de la app primero y luego las de las órdenes guardadas.
    private var tiendas: [String] {
        // La app ExperienceBT pide las de todos los clientes en un solo correo.
        if modelo.plataforma { return [] }
        var vistas: [String] = [modelo.cliente.host.lowercased()]
        for o in modelo.ordenes where !vistas.contains(o.host.lowercased()) { vistas.append(o.host.lowercased()) }
        return vistas
    }

    private func nombreTienda(_ host: String) -> String {
        host.caseInsensitiveCompare(modelo.cliente.host) == .orderedSame ? modelo.cliente.nombre : host
    }

    private var correoOk: Bool { correo.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                switch paso {
                case .pegar: pegar
                case .correo: porCorreo
                }
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
            .animation(Movimiento.corto(quieto), value: paso)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(p.superficie)
    }

    // MARK: Pegar enlace

    @ViewBuilder private var pegar: some View {
        Text("Agregar mis boletos").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
            .accessibilityAddTraits(.isHeader)
        Text("Pega el enlace «Ver mis boletos» de tu correo de compra.").font(Tipo.secundario()).foregroundStyle(p.apagado)
            .padding(.top, Medida.xs)

        TextField("Enlace del correo", text: $texto, prompt: Text("Enlace del correo").foregroundStyle(p.apagado), axis: .vertical)
            .font(Tipo.cuerpo()).foregroundStyle(p.texto).textInputAutocapitalization(.never).autocorrectionDisabled()
            .keyboardType(.URL)
            .padding(Medida.l)
            .frame(minHeight: Medida.boton)
            .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.fondo))
            .overlay {
                if errorEnlace {
                    RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).strokeBorder(p.error, lineWidth: 1.5)
                }
            }
            .padding(.top, Medida.xl)
            .onChange(of: texto) { _, _ in errorEnlace = false }
        if errorEnlace {
            Text("Ese enlace no es de un boleto de ExperienceBT").font(Tipo.nota()).foregroundStyle(p.error).padding(.top, Medida.xs)
        }
        HStack(spacing: Medida.m) {
            PasteButton(payloadType: String.self) { textos in
                if let t = textos.first { texto = t; errorEnlace = false }
            }
            .buttonBorderShape(.capsule)
            .controlSize(.large)
            Spacer(minLength: 0)
        }
        .padding(.top, Medida.m)

        BotonPrimario(texto: "Agregar boleto", habilitado: !texto.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty) {
            if modelo.agregarDesdeEnlace(texto) != nil {
                modelo.aviso = "Boleto agregado"
                cerrar()
            } else {
                errorEnlace = true
            }
        }
        .padding(.top, Medida.xl)

        Label("Si abres el enlace del correo en este teléfono, tu boleto se agrega solo.", systemImage: "link")
            .font(Tipo.secundario()).foregroundStyle(p.apagado)
            .padding(.top, Medida.l)

        Button {
            withAnimation(Movimiento.corto(quieto)) { ayuda.toggle() }
        } label: {
            HStack {
                Text("¿No encuentras el correo?").font(Tipo.fila()).foregroundStyle(p.texto)
                Spacer(minLength: Medida.s)
                Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado)
                    .rotationEffect(.degrees(ayuda ? 180 : 0))
                    .accessibilityHidden(true)
            }
            .frame(minHeight: Medida.toque)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.top, Medida.xl)
        .accessibilityAddTraits(ayuda ? .isSelected : [])
        .accessibilityHint(ayuda ? "Ocultar ayuda" : "Mostrar ayuda")

        if ayuda {
            Text(Self.textoBuscar).font(Tipo.secundario()).foregroundStyle(p.apagado)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, Medida.xs)
            BotonTonal(texto: "Recibir mis enlaces otra vez", icono: "envelope") { paso = .correo }
                .padding(.top, Medida.l)
            Grupo(titulo: "Ayuda") { FilasContacto(folio: nil) }
                .padding(.top, Medida.xl)
        }
    }

    static let textoBuscar = "Búscalo como «Ver mis boletos» de ExperienceBT, también en Spam y Promociones. Llegó al correo que escribiste al comprar."

    // MARK: Recuperar por correo

    @ViewBuilder private var porCorreo: some View {
        BotonTexto(texto: "Pegar enlace", icono: "chevron.left") { paso = .pegar; envio = .nada }
            .padding(.leading, -Medida.m)
            .padding(.bottom, Medida.s)
        Text("Recuperar mis boletos").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
            .accessibilityAddTraits(.isHeader)

        switch envio {
        case .enviado:
            enviado
        case .sinServicio:
            Text("Por ahora no podemos reenviarlos desde la app.").font(Tipo.cuerpo()).foregroundStyle(p.texto)
                .padding(.top, Medida.s)
            Text(Self.textoBuscar).font(Tipo.secundario()).foregroundStyle(p.apagado)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, Medida.xs)
            BotonPrimario(texto: "Pegar el enlace", icono: "doc.on.clipboard") { paso = .pegar; envio = .nada }
                .padding(.top, Medida.xl)
            Grupo(titulo: "Ayuda") { FilasContacto(folio: nil) }
                .padding(.top, Medida.xl)
        default:
            formulario
        }
    }

    @ViewBuilder private var formulario: some View {
        Text("Escribe el correo con el que compraste y te reenviamos los enlaces de tus compras.")
            .font(Tipo.secundario()).foregroundStyle(p.apagado)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, Medida.xs)
        Campo(titulo: "Correo con el que compraste", texto: $correo,
              error: intento && !correoOk ? "Revisa tu correo" : nil)
            .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            .submitLabel(.send)
            .onSubmit(enviar)
            .padding(.top, Medida.xl)
        if tiendas.count > 1 {
            SelectorTienda(tiendas: tiendas, nombres: Dictionary(uniqueKeysWithValues: tiendas.map { ($0, nombreTienda($0)) }),
                           seleccion: Binding(
                get: { tienda ?? tiendas[0] }, set: { tienda = $0 }))
                .padding(.top, Medida.m)
        }
        switch envio {
        case .espera:
            Label("Ya enviamos los enlaces. Espera unos minutos para pedirlos otra vez.", systemImage: "clock")
                .font(Tipo.secundario()).foregroundStyle(p.aviso).padding(.top, Medida.m)
        case let .error(m):
            Label(m, systemImage: "exclamationmark.circle")
                .font(Tipo.secundario()).foregroundStyle(p.error).padding(.top, Medida.m)
        default:
            EmptyView()
        }
        BotonPrimario(texto: "Enviar enlaces", icono: "paperplane", cargando: envio == .enviando, accion: enviar)
            .padding(.top, Medida.xl)
        Text("Solo enviamos los enlaces al correo de la compra. Nadie más puede verlos.")
            .font(Tipo.nota()).foregroundStyle(p.apagado)
            .padding(.top, Medida.m)
    }

    @ViewBuilder private var enviado: some View {
        Image(systemName: "envelope.badge").font(.system(size: 28, weight: .semibold)).foregroundStyle(p.texto)
            .frame(width: 64, height: 64).background(Circle().fill(p.superficie2))
            .padding(.top, Medida.xl)
            .accessibilityHidden(true)
        Text("Revisa tu correo").font(Tipo.renglon()).foregroundStyle(p.texto).padding(.top, Medida.l)
        Text("Si hay compras con ese correo, te enviamos los enlaces. Ábrelos en este teléfono y tus boletos aparecerán aquí.")
            .font(Tipo.cuerpo()).foregroundStyle(p.apagado)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, Medida.xs)
        BotonPrimario(texto: "Abrir mi correo", icono: "envelope.open") {
            if let url = URL(string: "message://") { abrir(url) }
        }
        .padding(.top, Medida.xl)
        Text(Self.textoBuscar).font(Tipo.nota()).foregroundStyle(p.apagado)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, Medida.m)
    }

    private func enviar() {
        intento = true
        guard correoOk, envio != .enviando else { return }
        envio = .enviando
        Task {
            do {
                try await modelo.apiDe(tienda ?? modelo.hostCasa).recuperar(correo: correo, general: modelo.plataforma)
                envio = .enviado
                UIAccessibility.post(notification: .announcement, argument: "Si hay compras con ese correo, te enviamos los enlaces.")
            } catch let e as ApiError where e.status == 429 {
                envio = .espera
            } catch let e as ApiError where e.status == 404 || e.status == 405 {
                envio = .sinServicio
            } catch {
                envio = .error((error as? ApiError)?.mensaje ?? "No pudimos enviar los enlaces. Inténtalo en un momento.")
            }
        }
    }
}

/// «Compraste en: Foro Luna ▾» cuando la cartera tiene compras de más de una tienda.
private struct SelectorTienda: View {
    @Environment(\.paleta) private var p
    let tiendas: [String]
    let nombres: [String: String]
    @Binding var seleccion: String

    private func nombre(_ host: String) -> String { nombres[host] ?? host }

    var body: some View {
        Menu {
            Picker("Tienda", selection: $seleccion) {
                ForEach(tiendas, id: \.self) { t in Text(nombre(t)).tag(t) }
            }
        } label: {
            HStack(spacing: Medida.s) {
                Text("Compraste en").font(Tipo.secundario()).foregroundStyle(p.apagado)
                Text(nombre(seleccion)).font(Tipo.fila()).foregroundStyle(p.texto).lineLimit(1)
                Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado)
                    .accessibilityHidden(true)
                Spacer(minLength: 0)
            }
            .frame(minHeight: Medida.toque)
            .contentShape(Rectangle())
        }
        .accessibilityLabel("Tienda de la compra: \(nombre(seleccion))")
    }
}
