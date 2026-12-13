import CoreImage.CIFilterBuiltins
import SwiftUI

struct MisBoletos: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @State private var agregar = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if modelo.ordenes.isEmpty {
                        Vacio(agregar: $agregar)
                    } else {
                        ForEach(modelo.ordenes) { o in
                            Button { modelo.boletoAbierto = o.publicId } label: { TarjetaOrden(orden: o) }
                                .buttonStyle(Presionable())
                        }
                        Label("Tus QR se abren sin señal.", systemImage: "checkmark.icloud")
                            .font(Tipo.nota()).foregroundStyle(p.apagado).padding(.top, 4)
                        DiaDeLaFeria(agregar: $agregar)
                    }
                }
                .padding(.horizontal, 20).padding(.bottom, 24)
            }
            .background(p.fondo)
            .navigationTitle("Mis boletos")
            .toolbar {
                if !modelo.ordenes.isEmpty {
                    Button { agregar = true } label: { Label("Agregar", systemImage: "plus").labelStyle(.titleAndIcon) }
                        .font(Tipo.boton()).tint(p.texto)
                        .accessibilityHint("Pega el enlace de tu correo")
                }
            }
            .sheet(isPresented: $agregar) {
                HojaAgregar().presentationDetents([.medium]).environment(\.paleta, p)
            }
        }
    }
}

/// Lo que sirve tener a la mano el día del evento: llegar, agregar otro boleto y cómo entrar.
private struct DiaDeLaFeria: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Binding var agregar: Bool

    var body: some View {
        let c = modelo.catalogo
        Text("Para el día de la feria").font(Tipo.seccion()).foregroundStyle(p.texto).padding(.top, 24)
        Tarjeta(relleno: 0) {
            VStack(spacing: 0) {
                Button { modelo.pestana = .info } label: {
                    FilaAyuda(icono: "mappin.and.ellipse", color: c.acentos[2], titulo: "Cómo llegar", texto: c.sede, flecha: true)
                }
                Divider().overlay(p.linea).padding(.horizontal, 18)
                Button { agregar = true } label: {
                    FilaAyuda(icono: "doc.on.clipboard", color: c.acentos[3], titulo: "Agregar otro boleto", texto: "Pega el enlace de tu correo", flecha: true)
                }
                Divider().overlay(p.linea).padding(.horizontal, 18)
                FilaAyuda(icono: "sun.max", color: c.acentos[1], titulo: "En la puerta", texto: "Abre tu boleto: el brillo sube solo para el lector", flecha: false)
            }
            .buttonStyle(.plain)
        }
    }
}

private struct FilaAyuda: View {
    @Environment(\.paleta) private var p
    let icono: String
    let color: Color
    let titulo: String
    let texto: String
    let flecha: Bool
    var body: some View {
        HStack(spacing: 14) {
            IconoTinta(sistema: icono, color: color, lado: 44)
            VStack(alignment: .leading, spacing: 2) {
                Text(titulo).font(Tipo.renglon()).foregroundStyle(p.texto)
                Text(texto).font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
            }
            Spacer(minLength: 8)
            if flecha { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado) }
        }
        .padding(.horizontal, 18).padding(.vertical, 14)
        .contentShape(Rectangle())
    }
}

private struct Vacio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Binding var agregar: Bool

    var body: some View {
        VStack(spacing: 0) {
            Image("arte_boletos").resizable().aspectRatio(16 / 10, contentMode: .fill)
                .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(.white.opacity(0.2)))
                .accessibilityHidden(true)
            Text("Aquí vivirán tus boletos").font(Tipo.seccion()).foregroundStyle(p.texto).padding(.top, 22)
            Text("Al comprar, tu QR queda guardado en este teléfono y entra sin señal en la puerta.")
                .font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.center).padding(.top, 6)
            BotonCromo(texto: "Ver boletos") { modelo.pestana = .comprar }.padding(.top, 22)
            BotonVidrio(texto: "Ya compré: pegar el enlace del correo", icono: "doc.on.clipboard") { agregar = true }.padding(.top, 10)
        }
    }
}

private struct TarjetaOrden: View {
    @Environment(\.paleta) private var p
    let orden: OrdenGuardada

    var body: some View {
        HStack(spacing: 0) {
            if let ev = orden.evento {
                Image(ev.arte).resizable().aspectRatio(contentMode: .fill).frame(width: 104, height: 128).clipped()
            }
            VStack(alignment: .leading, spacing: 4) {
                Etiqueta(texto: orden.evento?.fechas ?? "Boleto")
                Text(orden.titulo).font(Tipo.renglon()).foregroundStyle(p.texto).multilineTextAlignment(.leading)
                Group {
                    if orden.pagada {
                        Pastilla(texto: orden.codigos.count == 1 ? "1 acceso" : "\(orden.codigos.count) accesos", icono: "qrcode", tinta: p.exito)
                    } else {
                        Pastilla(texto: "Confirmando pago", icono: "hourglass", tinta: p.aviso)
                    }
                }
                .padding(.top, 6)
            }
            .padding(16)
            Spacer(minLength: 0)
        }
        .background(FormaBoleto(corteY: 0.5).fill(p.superficie))
        .clipShape(FormaBoleto(corteY: 0.5))
        .overlay(FormaBoleto(corteY: 0.5).stroke(p.linea))
        .accessibilityElement(children: .combine)
        .accessibilityHint("Abre el código QR")
    }
}

private struct HojaAgregar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @State private var texto = ""
    @State private var error = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Agregar desde tu correo").font(Tipo.seccion()).foregroundStyle(p.texto)
            Text("Pega el enlace «Ver mis boletos» del correo de compra.").font(Tipo.cuerpo()).foregroundStyle(p.apagado).padding(.top, 4)
            TextField("Enlace del correo", text: $texto, axis: .vertical)
                .font(Tipo.cuerpo()).textInputAutocapitalization(.never).autocorrectionDisabled()
                .padding(16)
                .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(p.fondo))
                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(error ? p.error : p.linea))
                .padding(.top, 16)
            if error { Text("Ese enlace no es de un boleto de ExperienceBT").font(Tipo.nota()).foregroundStyle(p.error).padding(.top, 4) }
            PasteButton(payloadType: String.self) { textos in
                if let t = textos.first { texto = t; error = false }
            }
            .padding(.top, 10)
            BotonCromo(texto: "Agregar boleto", habilitado: !texto.isEmpty) {
                if modelo.agregarDesdeEnlace(texto) != nil { cerrar() } else { error = true }
            }
            .padding(.top, 10)
        }
        .padding(22)
        .frame(maxHeight: .infinity, alignment: .top)
        .background(p.superficie)
    }
}

/// El boleto a pantalla completa: blanco, QR grande y brillo al máximo para el lector.
struct BoletoPantalla: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.dismiss) private var cerrar
    let orden: OrdenGuardada
    @State private var brilloPrevio: CGFloat = 0.5
    @State private var confirmarQuitar = false
    @State private var pagina = 0

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Button { cerrar() } label: { Image(systemName: "xmark").font(.system(size: 17, weight: .semibold)).frame(width: 44, height: 44) }
                        .accessibilityLabel("Cerrar boleto")
                    Spacer()
                    Button { confirmarQuitar = true } label: { Image(systemName: "trash").frame(width: 44, height: 44) }
                        .accessibilityLabel("Quitar de este teléfono")
                        .foregroundStyle(Color(hex: 0xA3AAB4))
                }
                .foregroundStyle(.white)
                .padding(.horizontal, 8)

                Etiqueta(texto: orden.evento?.fechas ?? "", color: Color(hex: 0xC7CCD4)).padding(.horizontal, 20)
                Text(orden.titulo).font(Tipo.titulo()).foregroundStyle(Color(hex: 0xF4F6F8)).padding(.horizontal, 20).padding(.top, 6)

                if !orden.pagada || orden.codigos.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Confirmando tu pago").font(Tipo.renglon()).foregroundStyle(.white)
                        Text("El QR aparece aquí en cuanto Mercado Pago lo acredite. Abre la app con señal para actualizar.")
                            .font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xA3AAB4))
                    }
                    .padding(22).frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 24, style: .continuous).fill(Color(hex: 0x14171C)))
                    .padding(20)
                } else {
                    TabView(selection: $pagina) {
                        ForEach(Array(orden.codigos.enumerated()), id: \.offset) { i, codigo in
                            BoletoQr(codigo: codigo, n: i + 1, total: orden.codigos.count).padding(.horizontal, 20).tag(i)
                        }
                    }
                    .tabViewStyle(.page(indexDisplayMode: orden.codigos.count > 1 ? .always : .never))
                    .frame(height: 560)
                    .padding(.top, 18)
                }

                Label("Guardado en este teléfono: funciona sin señal. Cada QR entra una sola vez; no compartas capturas.", systemImage: "checkmark.icloud")
                    .font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xA3AAB4)).padding(20)
                Text("Orden \(orden.publicId)").font(Tipo.nota()).foregroundStyle(Color(hex: 0x8A919B)).padding(.horizontal, 20)
            }
            .padding(.bottom, 24)
        }
        .background(Color(hex: 0x060708).ignoresSafeArea())
        .preferredColorScheme(.dark)
        .onAppear {
            brilloPrevio = UIScreen.main.brightness
            UIScreen.main.brightness = 1
            UIApplication.shared.isIdleTimerDisabled = true
        }
        .onDisappear {
            UIScreen.main.brightness = brilloPrevio
            UIApplication.shared.isIdleTimerDisabled = false
        }
        .confirmationDialog("¿Quitar de este teléfono?", isPresented: $confirmarQuitar, titleVisibility: .visible) {
            Button("Quitar", role: .destructive) {
                modelo.quitar(orden.publicId)
                cerrar()
            }
        } message: {
            Text("El boleto sigue siendo tuyo: puedes volver a agregarlo con el enlace del correo.")
        }
    }
}

private struct BoletoQr: View {
    let codigo: String
    let n: Int
    let total: Int
    private let tinta = Color(hex: 0x07080A)

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Etiqueta(texto: "Entrada general", color: Color(hex: 0x2A2F36))
                Spacer()
                Text("\(n) de \(total)").font(Tipo.nota()).foregroundStyle(Color(hex: 0x2A2F36))
            }
            if let qr = Self.qr(codigo) {
                Image(uiImage: qr).interpolation(.none).resizable().scaledToFit()
                    .padding(.horizontal, 18).padding(.top, 14)
                    .accessibilityLabel("Código QR del acceso \(n)")
            }
            Text(codigo).font(.system(size: 17, weight: .semibold, design: .monospaced)).foregroundStyle(tinta).padding(.top, 12)
            Perforacion(color: tinta.opacity(0.3)).padding(.top, 18)
            Text("Un acceso, cualquier día de la feria").font(Tipo.nota()).foregroundStyle(Color(hex: 0x2A2F36)).padding(.top, 12)
        }
        .padding(22)
        .background(FormaBoleto(corteY: 0.78).fill(.white))
    }

    static func qr(_ texto: String) -> UIImage? {
        let filtro = CIFilter.qrCodeGenerator()
        filtro.message = Data(texto.utf8)
        filtro.correctionLevel = "M"
        guard let salida = filtro.outputImage?.transformed(by: CGAffineTransform(scaleX: 12, y: 12)),
              let cg = CIContext().createCGImage(salida, from: salida.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}
