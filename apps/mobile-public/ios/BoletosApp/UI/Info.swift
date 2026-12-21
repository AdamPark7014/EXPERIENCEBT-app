import SwiftUI

/// Info: lista agrupada tipo «Ajustes». Cómo llegar (foto + «Abrir en Mapas» tonal) → Fechas y horario (dato en mono)
/// → Preguntas (acordeón) → Apariencia → Ayuda. Todo sale de la presentación del cliente (editorial de la build o
/// sus datos reales y su ficha IA); lo que no tiene, no sale.
struct Info: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @AppStorage("apariencia") private var apariencia: Apariencia = .claro
    #if DEBUG
    /// Capturas: `-pantalla asistente` abre la charla al entrar.
    @State private var asistente = UserDefaults.standard.string(forKey: "pantalla") == "asistente"
    #else
    @State private var asistente = false
    #endif

    var body: some View {
        let pr = modelo.presentacion
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.xl) {
                TituloPantalla("Info", subtitulo: pr.titulo)

                if let sede = pr.sede, !sede.isEmpty {
                    ComoLlegar(sede: sede, direccion: pr.direccion, portada: pr.portada, mapa: pr.mapa)
                }

                if !pr.filasHorario.isEmpty {
                    Grupo(titulo: "Fechas y horario") {
                        ForEach(Array(pr.filasHorario.enumerated()), id: \.element.id) { i, f in
                            if i > 0 { DivisorFila() }
                            FilaGrupo(icono: IconoAuto.sistema(f.icono), titulo: f.titulo, valor: f.valor)
                        }
                    }
                }

                if !pr.preguntas.isEmpty {
                    Grupo(titulo: "Preguntas frecuentes") {
                        ListaPreguntas(preguntas: pr.preguntas)
                    }
                }

                Grupo(titulo: "Tu cuenta") {
                    Button { modelo.cuentaAbierta = true } label: {
                        FilaGrupo(icono: "person.crop.circle",
                                  titulo: modelo.cuenta.map { $0.nombre.isEmpty ? "Tu cuenta" : $0.nombre } ?? "Entra o crea tu cuenta",
                                  detalle: modelo.cuenta?.correo ?? "Tus boletos en cualquier teléfono", accesorio: .flecha)
                    }
                    .buttonStyle(PresionFila())
                }

                Grupo(titulo: "Apariencia") {
                    SelectorApariencia(seleccion: $apariencia)
                        .padding(Medida.m)
                }

                // Contacto: WhatsApp y correo salen solos cuando `Contacto` (o el cliente) tenga el dato oficial.
                Grupo(titulo: "Ayuda", pie: Contacto.horario.map { "Horario de atención: \($0)" }) {
                    Button { asistente = true } label: {
                        FilaGrupo(icono: "sparkles", titulo: "Pregúntale a \(pr.titulo)",
                                  detalle: "Horarios, accesos y tu boleto, al momento", accesorio: .flecha)
                    }
                    .buttonStyle(PresionFila())
                    DivisorFila()
                    FilasContacto(folio: modelo.pagadas.first?.publicId)
                    DivisorFila()
                    EnlacesCliente(presentacion: pr)
                }

                PieVersion()
            }
            .padding(.horizontal, Medida.margen).padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
        .sheet(isPresented: $asistente) {
            HojaAsistente().presentationDragIndicator(.visible).environment(\.paleta, p)
        }
    }
}

/// Tarjeta «Cómo llegar»: foto del lugar, sede, dirección y «Abrir en Mapas».
private struct ComoLlegar: View {
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    let sede: String
    let direccion: String?
    let portada: String?
    let mapa: URL?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if portada != nil {
                PortadaCliente(ref: portada, alto: 168, velo: false)
            }
            VStack(alignment: .leading, spacing: Medida.xs) {
                Etiqueta(texto: "Cómo llegar")
                Text(sede).font(Tipo.renglon()).foregroundStyle(p.texto)
                if let direccion, !direccion.isEmpty {
                    Text(direccion).font(Tipo.secundario()).foregroundStyle(p.apagado)
                }
                if let mapa {
                    BotonTonal(texto: "Abrir en Mapas", icono: "arrow.triangle.turn.up.right.diamond") { abrir(mapa) }
                        .padding(.top, Medida.m)
                }
            }
            .padding(Medida.l)
        }
        .tarjeta()
    }
}

/// Compartir la tienda, términos y privacidad del cliente (su host).
private struct EnlacesCliente: View {
    @Environment(Modelo.self) private var modelo
    let presentacion: Presentacion

    var body: some View {
        let web = modelo.cliente.web
        let compartir = modelo.cliente.editorial?.compartir ?? "Comparte \(modelo.cliente.nombre)"
        let mensaje = [presentacion.titulo, presentacion.fechas].compactMap { $0 }.joined(separator: " · ") + ". Boletos oficiales:"
        ShareLink(item: web, message: Text(mensaje)) {
            FilaGrupo(icono: "square.and.arrow.up", titulo: compartir)
        }
        .buttonStyle(PresionFila())
        DivisorFila()
        Link(destination: web.appendingPathComponent("terminos")) {
            FilaGrupo(icono: "doc.text", titulo: "Términos y condiciones", accesorio: .externo)
        }
        .buttonStyle(PresionFila())
        DivisorFila()
        Link(destination: web.appendingPathComponent("privacidad")) {
            FilaGrupo(icono: "hand.raised", titulo: "Aviso de privacidad", accesorio: .externo)
        }
        .buttonStyle(PresionFila())
    }
}

/// Sello, «{Cliente} · Boletos con ExperienceBT» (marca blanca) y versión.
private struct PieVersion: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    var body: some View {
        VStack(spacing: 0) {
            SelloEbt()
            if modelo.cliente.editorial == nil {
                Text("\(modelo.cliente.nombre) · Boletos con ExperienceBT")
                    .font(Tipo.nota()).foregroundStyle(p.apagado)
                    .multilineTextAlignment(.center)
                    .padding(.bottom, Medida.xs)
            }
            Text("Versión \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
                .font(Tipo.dato(13, relativeTo: .footnote)).foregroundStyle(p.apagado)
        }
        .frame(maxWidth: .infinity)
    }
}

/// Control segmentado propio: cada segmento mide ≥ 44 pt (el `Picker` segmentado del sistema se queda en ~32 pt).
/// Neutro, sin rosa: el activo es tinta sobre superficie, encima de un riel `superficie2`.
private struct SelectorApariencia: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    @Binding var seleccion: Apariencia
    @Namespace private var espacio

    var body: some View {
        HStack(spacing: 2) {
            ForEach(Apariencia.allCases) { opcion in
                let activa = opcion == seleccion
                Button {
                    withAnimation(Movimiento.corto(quieto)) { seleccion = opcion }
                } label: {
                    Text(opcion.titulo)
                        .font(activa ? Tipo.renglon() : Tipo.fila())
                        .foregroundStyle(activa ? p.texto : p.apagado)
                        .lineLimit(1).minimumScaleFactor(0.85)
                        .padding(.horizontal, Medida.s)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background {
                            if activa {
                                RoundedRectangle(cornerRadius: Medida.radioFila - 3, style: .continuous)
                                    .fill(p.superficie)
                                    .shadow(color: .black.opacity(p.oscuro ? 0 : 0.08), radius: 3, y: 1)
                                    .overlay(RoundedRectangle(cornerRadius: Medida.radioFila - 3, style: .continuous)
                                        .strokeBorder(p.linea, lineWidth: p.oscuro ? 1 : 0))
                                    .matchedGeometryEffect(id: "activa", in: espacio)
                            }
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(3)
        .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.superficie2))
        .sensoryFeedback(.selection, trigger: seleccion)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Apariencia")
    }
}
