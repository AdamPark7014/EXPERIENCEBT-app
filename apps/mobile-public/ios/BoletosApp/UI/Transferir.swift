import SwiftUI

/// Pasar un boleto a otra persona. Hasta que lo acepta, el boleto sigue siendo de quien lo envía y se puede cancelar; al
/// aceptarlo cambia el QR y el de este teléfono deja de entrar.
struct HojaTransferir: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    let publicId: String
    @State private var elegido: String?
    @State private var correo = ""
    @State private var mensaje = ""
    @State private var intento = false
    @State private var trabajando = false
    @State private var error: String?
    @State private var verCuenta = false

    private var pases: [Pase] { modelo.ordenes.first { $0.publicId == publicId }?.pases?.pases ?? [] }
    private var pendientes: [Transferencia] { modelo.buzon.enviadas.filter { t in t.pendiente && pases.contains { $0.ticketId == t.ticketId } } }
    private var libres: [(n: Int, pase: Pase)] {
        pases.enumerated().filter { par in !par.element.usado && !pendientes.contains { $0.ticketId == par.element.ticketId } }
            .map { (n: $0.offset + 1, pase: $0.element) }
    }
    private var boleto: Pase? { (libres.first { $0.pase.ticketId == elegido } ?? libres.first)?.pase }
    private var limpio: String { correo.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
    private var errorCorreo: String? {
        guard intento else { return nil }
        if limpio == modelo.cuenta?.correo.lowercased() { return "Ese es tu correo" }
        return limpio.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) == nil ? "Revisa el correo" : nil
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("Transferir un boleto").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
                Text(modelo.cuenta == nil
                     ? "Entra a tu cuenta para enviarlo. Así sabemos que el boleto es tuyo y nadie más puede pasarlo."
                     : "Le llega un correo para aceptarlo. Cuando lo acepte, el QR de este teléfono deja de entrar.")
                    .font(Tipo.secundario()).foregroundStyle(p.apagado).fixedSize(horizontal: false, vertical: true).padding(.top, Medida.xs)

                if modelo.cuenta == nil {
                    BotonPrimario(texto: "Entrar a mi cuenta") { verCuenta = true }.padding(.top, Medida.xl)
                } else {
                    conSesion
                }
                if let error {
                    Label(error, systemImage: "exclamationmark.circle").font(Tipo.secundario()).foregroundStyle(p.error)
                        .fixedSize(horizontal: false, vertical: true).padding(.top, Medida.m)
                }
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(p.superficie)
        .task(id: modelo.cuenta?.correo) { await modelo.cargarBuzon() }
        .fullScreenCover(isPresented: $verCuenta) { HojaCuenta().environment(\.paleta, p) }
        .onChange(of: modelo.cuenta == nil) { _, sinSesion in
            if !sinSesion { verCuenta = false }
        }
    }

    @ViewBuilder private var conSesion: some View {
        if !pendientes.isEmpty {
            Grupo(titulo: "Esperando respuesta") {
                ForEach(pendientes) { t in
                    if t.id != pendientes.first?.id { DivisorFila() }
                    HStack(spacing: 0) {
                        FilaGrupo(icono: "envelope", titulo: t.correo, detalle: t.lugar ?? "Entrada general")
                        Button("Cancelar") { hacer { await modelo.cancelarTransferencia(t.id) } }
                            .font(Tipo.fila()).foregroundStyle(p.error).frame(minHeight: Medida.toque).padding(.trailing, Medida.l)
                            .disabled(trabajando)
                    }
                }
            }
            .padding(.top, Medida.xl)
        }

        if let boleto {
            if libres.count > 1 {
                VStack(spacing: 0) {
                    ForEach(libres, id: \.pase.ticketId) { par in
                        let activo = par.pase.ticketId == boleto.ticketId
                        Button { elegido = par.pase.ticketId } label: {
                            HStack(spacing: Medida.m) {
                                Image(systemName: activo ? "largecircle.fill.circle" : "circle").foregroundStyle(activo ? p.texto : p.apagado)
                                Text("Boleto \(par.n) · \(par.pase.lugar ?? "Entrada general")").font(Tipo.fila()).foregroundStyle(p.texto)
                                    .multilineTextAlignment(.leading)
                                Spacer(minLength: 0)
                            }
                            .frame(minHeight: Medida.toque).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(activo ? .isSelected : [])
                    }
                }
                .padding(.top, Medida.l)
            }
            Campo(titulo: "Correo de la otra persona", texto: $correo, error: errorCorreo)
                .keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                .padding(.top, Medida.l)
            Campo(titulo: "Mensaje (opcional)", texto: $mensaje, error: nil).padding(.top, Medida.m)
            BotonPrimario(texto: "Enviar boleto", cargando: trabajando) {
                intento = true
                guard errorCorreo == nil else { return }
                let destino = limpio
                hacer {
                    let fallo = await modelo.transferir(boleto.ticketId, correo: destino, mensaje: mensaje.trimmingCharacters(in: .whitespacesAndNewlines))
                    if fallo == nil {
                        modelo.aviso = "Boleto enviado a \(destino)"
                        cerrar()
                    }
                    return fallo
                }
            }
            .padding(.top, Medida.l)
        } else if pendientes.isEmpty {
            Text("Todos los boletos de esta compra ya se usaron.").font(Tipo.secundario()).foregroundStyle(p.apagado).padding(.top, Medida.xl)
        }
    }

    private func hacer(_ accion: @escaping () async -> String?) {
        guard !trabajando else { return }
        trabajando = true
        error = nil
        Task {
            error = await accion()
            trabajando = false
        }
    }
}

/// Recibir un boleto con el código (o el enlace) que llegó por correo.
struct HojaCodigo: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @State private var texto = ""
    @State private var trabajando = false
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: Medida.m) {
                    Icono3D(modulo: "regalo", lado: 52)
                    TituloBloque(texto: "Recibir un boleto")
                }
                Text("Escribe el código del correo o pega su enlace.").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                    .fixedSize(horizontal: false, vertical: true).padding(.top, Medida.m)
                Campo(titulo: "Código del boleto", texto: $texto, error: error)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled()
                    .padding(.top, Medida.l)
                    .onChange(of: texto) { _, _ in error = nil }
                BotonPrimario(texto: "Recibir boleto", habilitado: !texto.isEmpty, cargando: trabajando, accion: aceptar)
                    .padding(.top, Medida.l)
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .background(p.superficie)
    }

    private func aceptar() {
        guard let codigo = Transferencias.codigo(texto) else { error = "El código empieza con TRF-. Cópialo del correo que te llegó."; return }
        guard !trabajando else { return }
        trabajando = true
        Task {
            let fallo = await modelo.aceptarTransferencia(codigo)
            trabajando = false
            if let fallo {
                error = fallo
            } else {
                modelo.aviso = "Boleto agregado a Mis boletos"
                cerrar()
            }
        }
    }
}
