import SwiftUI

/// Info: lista agrupada tipo «Ajustes». Cómo llegar (foto + «Abrir en Mapas» tonal) → Fechas y horario (dato en mono)
/// → Preguntas (acordeón) → Apariencia → Ayuda.
struct Info: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    @Environment(\.accessibilityReduceMotion) private var quieto
    @AppStorage("apariencia") private var apariencia: Apariencia = .claro
    @State private var abierta: String?

    var body: some View {
        let c = modelo.catalogo
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.xl) {
                TituloPantalla("Info", subtitulo: "\(c.nombre) \(c.edicion)")

                // Cómo llegar
                VStack(alignment: .leading, spacing: 0) {
                    Color.clear.frame(maxWidth: .infinity).frame(height: 168)
                        .overlay { Image("foto_llegar").resizable().scaledToFill() }
                        .clipped()
                        .accessibilityLabel("Acceso a \(c.sede)")
                    VStack(alignment: .leading, spacing: Medida.xs) {
                        Etiqueta(texto: "Cómo llegar")
                        Text(c.sede).font(Tipo.renglon()).foregroundStyle(p.texto)
                        Text(c.direccion).font(Tipo.secundario()).foregroundStyle(p.apagado)
                        BotonTonal(texto: "Abrir en Mapas", icono: "arrow.triangle.turn.up.right.diamond") {
                            let q = c.mapsQuery.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
                            if let url = URL(string: "maps://?q=\(q)") { abrir(url) }
                        }
                        .padding(.top, Medida.m)
                    }
                    .padding(Medida.l)
                }
                .tarjeta()

                Grupo(titulo: "Fechas y horario") {
                    FilaGrupo(icono: "calendar", titulo: "Fechas", valor: c.fechas)
                    DivisorFila()
                    FilaGrupo(icono: "clock", titulo: "Horario", valor: c.horarioCorto)
                    DivisorFila()
                    FilaGrupo(icono: "music.mic", titulo: "Teatro del Pueblo", valor: "21:00")
                }

                Grupo(titulo: "Preguntas frecuentes") {
                    ForEach(Array(c.preguntas.enumerated()), id: \.element.id) { i, pr in
                        if i > 0 { DivisorFila(sangria: Medida.l) }
                        pregunta(pr)
                    }
                }

                Grupo(titulo: "Apariencia") {
                    Picker("Apariencia", selection: $apariencia) {
                        ForEach(Apariencia.allCases) { Text($0.titulo).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .padding(Medida.m)
                }

                Grupo(titulo: "Ayuda") {
                    ShareLink(item: c.web, message: Text("\(c.nombre) \(c.edicion) · \(c.fechas). Boletos oficiales:")) {
                        FilaGrupo(icono: "square.and.arrow.up", titulo: "Comparte la feria")
                    }
                    .buttonStyle(PresionFila())
                    DivisorFila()
                    Link(destination: c.web.appendingPathComponent("ayuda")) {
                        FilaGrupo(icono: "questionmark.circle", titulo: "Centro de ayuda", accesorio: .externo)
                    }
                    .buttonStyle(PresionFila())
                    DivisorFila()
                    Link(destination: c.web.appendingPathComponent("terminos")) {
                        FilaGrupo(icono: "doc.text", titulo: "Términos y condiciones", accesorio: .externo)
                    }
                    .buttonStyle(PresionFila())
                    DivisorFila()
                    Link(destination: c.web.appendingPathComponent("privacidad")) {
                        FilaGrupo(icono: "hand.raised", titulo: "Aviso de privacidad", accesorio: .externo)
                    }
                    .buttonStyle(PresionFila())
                }

                VStack(spacing: 0) {
                    SelloEbt()
                    Text("Versión \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
                        .font(Tipo.dato(13, relativeTo: .footnote)).foregroundStyle(p.apagado)
                }
                .frame(maxWidth: .infinity)
            }
            .padding(.horizontal, Medida.margen).padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
    }

    /// Acordeón sin bordes por fila: la respuesta se despliega dentro de la misma superficie.
    private func pregunta(_ pr: EventoCatalogo.Pregunta) -> some View {
        let abiertaEsta = abierta == pr.id
        return Button {
            withAnimation(Movimiento.corto(quieto)) { abierta = abiertaEsta ? nil : pr.id }
        } label: {
            VStack(alignment: .leading, spacing: Medida.s) {
                HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                    Text(pr.q).font(Tipo.fila()).foregroundStyle(p.texto).multilineTextAlignment(.leading)
                    Spacer(minLength: Medida.s)
                    Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado)
                        .rotationEffect(.degrees(abiertaEsta ? 180 : 0))
                        .accessibilityHidden(true)
                }
                if abiertaEsta {
                    Text(pr.a).font(Tipo.secundario()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
            .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(PresionFila())
        .accessibilityAddTraits(abiertaEsta ? .isSelected : [])
        .accessibilityHint(abiertaEsta ? "Ocultar respuesta" : "Mostrar respuesta")
    }
}
