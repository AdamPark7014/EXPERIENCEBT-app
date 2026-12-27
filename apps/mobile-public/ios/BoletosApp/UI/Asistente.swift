import SwiftUI

/// «Pregúntale a {evento}» (ola 3): charla corta con la IA del cliente, con botones que hacen la cosa (ver el boleto,
/// comprar, cómo llegar, recuperar, soporte). Si la IA no está o llegó al tope, contesta la FAQ del teléfono.
struct HojaAsistente: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.openURL) private var abrir
    @State private var charla: [AsistenteIa.Turno] = []
    @State private var texto = ""
    @State private var pensando = false
    @FocusState private var enfocado: Bool

    private var faq: [(String, String)] { modelo.presentacion.preguntas.map { ($0.q, $0.a) } }
    private var puedeEnviar: Bool { texto.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2 && !pensando }

    var body: some View {
        let pr = modelo.presentacion
        VStack(spacing: 0) {
            ScrollViewReader { lector in
                ScrollView {
                    VStack(alignment: .leading, spacing: Medida.m) {
                        QueEvento(pr: pr, lado: charla.isEmpty ? 96 : 56)
                        if charla.isEmpty {
                            TituloPantalla("¿Qué quieres saber?",
                                           subtitulo: "Horarios, accesos, cómo llegar o dónde está tu boleto. Responde con lo que publicó \(modelo.cliente.nombre).")
                            Grupo {
                                let s = AsistenteIa.sugerencias(faq: faq, conBoletos: !modelo.ordenes.isEmpty)
                                ForEach(Array(s.enumerated()), id: \.offset) { i, sug in
                                    if i > 0 { DivisorFila() }
                                    Button { preguntar(sug) } label: { FilaGrupo(icono: "bubble.left", titulo: sug, accesorio: .flecha) }
                                        .buttonStyle(PresionFila())
                                }
                            }
                        } else {
                            Raya()
                        }
                        ForEach(charla) { turno in burbuja(turno, mapa: pr.mapa) }
                        if pensando {
                            HStack(spacing: Medida.s) {
                                ProgressView()
                                Text("Buscando…").font(Tipo.secundario()).foregroundStyle(p.apagado)
                            }
                            .accessibilityElement(children: .combine)
                            .accessibilityLabel("Buscando la respuesta")
                        }
                        if !charla.isEmpty && !pensando {
                            BotonTexto(texto: "Empezar de nuevo", icono: "arrow.counterclockwise") { charla = [] }
                        }
                        Text("Las respuestas las arma una IA con los datos del evento. Para cambios o reembolsos, el equipo del evento decide.")
                            .font(Tipo.nota()).foregroundStyle(p.apagado).padding(.top, Medida.l)
                            .fixedSize(horizontal: false, vertical: true)
                            .id("pie")
                    }
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xl).padding(.bottom, Medida.l)
                    .frame(maxWidth: 640)
                    .frame(maxWidth: .infinity)
                }
                .onChange(of: charla.count) { withAnimation { lector.scrollTo("pie", anchor: .bottom) } }
                .onChange(of: pensando) { withAnimation { lector.scrollTo("pie", anchor: .bottom) } }
            }
            HStack(spacing: Medida.s) {
                TextField("Escribe tu pregunta", text: $texto, axis: .vertical)
                    .lineLimit(1...4)
                    .font(Tipo.cuerpo())
                    .focused($enfocado)
                    .submitLabel(.send)
                    .onSubmit { preguntar(texto) }
                    .onChange(of: texto) { if texto.count > AsistenteIa.maxPregunta { texto = String(texto.prefix(AsistenteIa.maxPregunta)) } }
                    .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
                    .background(RoundedRectangle(cornerRadius: 24, style: .continuous).stroke(enfocado ? p.acento : p.linea, lineWidth: 1))
                Button { preguntar(texto) } label: {
                    Image(systemName: "arrow.up.circle.fill").font(.system(size: 32))
                        .foregroundStyle(puedeEnviar ? p.tintaAcento : p.apagado)
                }
                .disabled(!puedeEnviar)
                .accessibilityLabel("Enviar pregunta")
                .frame(minWidth: Medida.toque, minHeight: Medida.toque)
            }
            .padding(.horizontal, Medida.margen).padding(.vertical, Medida.s)
            .frame(maxWidth: 640)
        }
        .background(p.superficie)
    }

    @ViewBuilder private func burbuja(_ turno: AsistenteIa.Turno, mapa: URL?) -> some View {
        if turno.deUsuario {
            HStack {
                Spacer(minLength: Medida.xxl)
                Text(turno.texto).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                    .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
                    .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(p.superficie2))
            }
        } else {
            VStack(alignment: .leading, spacing: Medida.s) {
                Text(turno.texto).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if turno.local {
                    Text("Respuesta de las preguntas frecuentes del evento.").font(Tipo.nota()).foregroundStyle(p.apagado)
                }
                ForEach(turno.botones.filter { $0.accion != .contacto }, id: \.self) { b in
                    if b.accion != .comoLlegar || mapa != nil {
                        BotonTonal(texto: b.accion.texto, icono: b.accion.icono) { hacer(b, mapa: mapa) }
                    }
                }
                if turno.botones.contains(where: { $0.accion == .contacto }) {
                    Grupo { FilasContacto(folio: modelo.pagadas.first?.publicId) }
                }
            }
            .accessibilityElement(children: .contain)
        }
    }

    private func hacer(_ b: AsistenteIa.Boton, mapa: URL?) {
        switch b.accion {
        case .abrirBoleto:
            guard let id = b.publicId ?? modelo.ordenes.first(where: { $0.host.caseInsensitiveCompare(modelo.hostCompra) == .orderedSame })?.publicId else { return }
            cerrar()
            modelo.pestana = .cartera
            modelo.boletoAbierto = id
        case .comprar:
            cerrar()
            if modelo.modoInicio == .cartelera {
                // Los boletos se eligen en la pantalla del evento.
                if let e = modelo.carga.evento { modelo.abrirEvento(host: modelo.hostCompra, slug: e.slug) }
            } else {
                modelo.pestana = .comprar
            }
        case .comoLlegar:
            if let mapa { abrir(mapa) }
        case .recuperar:
            cerrar()
            modelo.pestana = .cartera
            modelo.recuperarAbierto = true
        case .contacto:
            break
        }
    }

    private func preguntar(_ t: String) {
        let pregunta = String(t.trimmingCharacters(in: .whitespacesAndNewlines).prefix(AsistenteIa.maxPregunta))
        guard pregunta.count >= 2, !pensando else { return }
        let previos = charla
        charla.append(AsistenteIa.Turno(deUsuario: true, texto: pregunta))
        texto = ""
        pensando = true
        let host = modelo.hostCompra
        let slug = modelo.carga.evento?.slug ?? modelo.cliente.slugPrincipal
        let ordenes = modelo.ordenes
            .filter { $0.host.caseInsensitiveCompare(host) == .orderedSame && !$0.token.isEmpty }
            .sorted { $0.guardadaEn > $1.guardadaEn }
            .map { ($0.publicId, $0.token) }
        let faq = self.faq
        Task {
            let cuerpo = AsistenteIa.cuerpo(pregunta: pregunta, eventoSlug: slug, historial: previos, ordenes: ordenes)
            let turno: AsistenteIa.Turno
            do {
                let r = try await modelo.apiDe(host).preguntar(cuerpo, dispositivo: AsistenteIa.idInstalacion)
                turno = r.texto.isEmpty ? AsistenteIa.respuestaLocal(pregunta, faq: faq)
                    : AsistenteIa.Turno(deUsuario: false, texto: r.texto, botones: r.botones)
            } catch {
                // Tope del mes, IA apagada, sin red o API vieja (404): la FAQ del teléfono y soporte.
                turno = AsistenteIa.respuestaLocal(pregunta, faq: faq)
            }
            charla.append(turno)
            pensando = false
            UIAccessibility.post(notification: .announcement, argument: turno.texto)
        }
    }
}
