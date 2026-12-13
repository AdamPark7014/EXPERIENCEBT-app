import SwiftUI

struct Info: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    @AppStorage("apariencia") private var apariencia: Apariencia = .claro
    @State private var abierta: String?

    var body: some View {
        let c = modelo.catalogo
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    TituloSeccion(texto: "Cómo llegar", color: Pestana.info.color, subtitulo: c.direccion)
                        .padding(.top, 18).padding(.bottom, 18)
                    VStack(alignment: .leading, spacing: 0) {
                        Image("foto_llegar").resizable().scaledToFill()
                            .frame(maxWidth: .infinity).frame(height: 190).clipped()
                            .accessibilityLabel("Acceso a \(c.sede)")
                        VStack(alignment: .leading, spacing: 4) {
                            Text(c.sede).font(Tipo.seccion()).foregroundStyle(p.texto)
                            BotonCromo(texto: "Abrir en Mapas", icono: "arrow.triangle.turn.up.right.diamond") {
                                let q = c.mapsQuery.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
                                if let url = URL(string: "maps://?q=\(q)") { abrir(url) }
                            }
                            .padding(.top, 12)
                        }
                        .padding(18)
                    }
                    .background(RoundedRectangle(cornerRadius: 26, style: .continuous).fill(p.superficie))
                    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(p.linea))

                    Dato(icono: "calendar", color: c.acentos[2], titulo: "Fechas", valor: c.fechas).padding(.top, 14)
                    Dato(icono: "clock", color: c.acentos[3], titulo: "Horario", valor: c.horario)

                    Text("Preguntas frecuentes").font(Tipo.seccion()).foregroundStyle(p.texto).padding(.top, 28).padding(.bottom, 10)
                    Tarjeta(relleno: 0) {
                        VStack(spacing: 0) {
                            ForEach(Array(c.preguntas.enumerated()), id: \.element.id) { i, pr in
                                if i > 0 { Divider().overlay(p.linea).padding(.horizontal, 18) }
                                Button {
                                    withAnimation(.snappy) { abierta = abierta == pr.id ? nil : pr.id }
                                } label: {
                                    VStack(alignment: .leading, spacing: 8) {
                                        HStack {
                                            Text(pr.q).font(Tipo.renglon()).foregroundStyle(p.texto).multilineTextAlignment(.leading)
                                            Spacer()
                                            Image(systemName: "chevron.down").foregroundStyle(p.apagado)
                                                .rotationEffect(.degrees(abierta == pr.id ? 180 : 0))
                                        }
                                        if abierta == pr.id {
                                            Text(pr.a).font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
                                        }
                                    }
                                    .padding(.horizontal, 18).padding(.vertical, 16)
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }

                    Text("Apariencia").font(Tipo.seccion()).foregroundStyle(p.texto).padding(.top, 28).padding(.bottom, 10)
                    Picker("Apariencia", selection: $apariencia) {
                        ForEach(Apariencia.allCases) { Text($0.titulo).tag($0) }
                    }
                    .pickerStyle(.segmented)

                    Tarjeta(relleno: 0) {
                        VStack(spacing: 0) {
                            ShareLink(item: c.web, message: Text("\(c.nombre) \(c.edicion) · \(c.fechas). Boletos oficiales:")) {
                                Fila(texto: "Comparte la feria", icono: "square.and.arrow.up")
                            }
                            Divider().overlay(p.linea).padding(.horizontal, 18)
                            Link(destination: c.web.appendingPathComponent("terminos")) { Fila(texto: "Términos y condiciones", icono: "arrow.up.right.square") }
                            Divider().overlay(p.linea).padding(.horizontal, 18)
                            Link(destination: c.web.appendingPathComponent("privacidad")) { Fila(texto: "Aviso de privacidad", icono: "arrow.up.right.square") }
                            Divider().overlay(p.linea).padding(.horizontal, 18)
                            Link(destination: c.web.appendingPathComponent("ayuda")) { Fila(texto: "Ayuda", icono: "arrow.up.right.square") }
                        }
                    }
                    .padding(.top, 24)

                    SelloEbt()
                    Text("Versión \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
                        .font(Tipo.nota()).foregroundStyle(p.apagado).frame(maxWidth: .infinity)
                }
                .padding(.horizontal, 20).padding(.bottom, 24)
            }
            .background(p.fondo)
            .toolbar(.hidden, for: .navigationBar)
        }
    }
}

private struct Dato: View {
    @Environment(\.paleta) private var p
    let icono: String
    let color: Color
    let titulo: String
    let valor: String
    var body: some View {
        HStack(spacing: 14) {
            IconoTinta(sistema: icono, color: color)
            VStack(alignment: .leading, spacing: 2) {
                Etiqueta(texto: titulo)
                Text(valor).font(Tipo.renglon()).foregroundStyle(p.texto)
            }
        }
        .padding(.vertical, 8)
        .accessibilityElement(children: .combine)
    }
}

private struct Fila: View {
    @Environment(\.paleta) private var p
    let texto: String
    let icono: String
    var body: some View {
        HStack {
            Text(texto).font(Tipo.cuerpo()).foregroundStyle(p.texto)
            Spacer()
            Image(systemName: icono).foregroundStyle(p.apagado)
        }
        .padding(.horizontal, 18).frame(minHeight: 56)
        .contentShape(Rectangle())
    }
}
