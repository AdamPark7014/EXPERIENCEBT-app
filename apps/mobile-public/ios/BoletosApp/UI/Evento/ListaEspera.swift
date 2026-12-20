import SwiftUI

/// Lista de espera de un evento agotado (ronda 9, Ola 2 §2.5): correo y cuántos boletos busca →
/// `POST /waitlist/join`. Sin cuenta; el organizador escribe al correo cuando se liberan boletos.
struct HojaListaEspera: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.accessibilityReduceMotion) private var quieto
    let evento: Evento
    let host: String
    @State private var correo = ""
    @State private var cantidad = 2
    @State private var intento = false
    @State private var enviando = false
    @State private var error: String?
    @State private var listo = false

    private var correoOk: Bool { correo.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }
    private var tope: Int { min(20, evento.maximoPorCompra) }

    var body: some View {
        Group {
            if listo {
                confirmacion
            } else {
                formulario
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(p.superficie)
        .sensoryFeedback(.success, trigger: listo)
        .onAppear {
            if correo.isEmpty, let previo = modelo.ordenes.compactMap({ $0.detalle?.buyerEmail }).first { correo = previo }
            cantidad = min(cantidad, tope)
        }
    }

    private var formulario: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("Avisarme si se liberan").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
                Text("\(evento.title) está agotado. Si se liberan boletos te escribimos para que los compres antes que nadie.")
                    .font(Tipo.secundario()).foregroundStyle(p.apagado)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, Medida.xs)
                Campo(titulo: "Correo electrónico", texto: $correo, error: intento && !correoOk ? "Revisa tu correo" : nil)
                    .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .padding(.top, Medida.xl)
                HStack(spacing: Medida.m) {
                    Text("Boletos que buscas").font(Tipo.fila()).foregroundStyle(p.texto)
                    Spacer(minLength: 0)
                    paso("minus", activo: cantidad > 1, etiqueta: "Quitar un boleto") { cantidad -= 1 }
                    Text("\(cantidad)").font(Tipo.dato(20, relativeTo: .title3)).foregroundStyle(p.texto)
                        .frame(minWidth: 28)
                        .contentTransition(.numericText())
                        .accessibilityLabel("\(cantidad) boletos")
                    paso("plus", activo: cantidad < tope, etiqueta: "Agregar un boleto") { cantidad += 1 }
                }
                .padding(.top, Medida.l)
                if let error {
                    Text(error).font(Tipo.nota()).foregroundStyle(p.error).padding(.top, Medida.m)
                }
                BotonPrimario(texto: "Avisarme", icono: "bell", cargando: enviando) { enviar() }
                    .padding(.top, Medida.xl)
                Text("Solo usamos tu correo para este aviso.").font(Tipo.nota()).foregroundStyle(p.apagado)
                    .padding(.top, Medida.m)
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private var confirmacion: some View {
        VStack(spacing: 0) {
            Image(systemName: "checkmark.circle.fill").font(.system(size: 30, weight: .semibold)).foregroundStyle(p.exito)
                .frame(width: 64, height: 64).background(Circle().fill(p.superficie2))
                .accessibilityHidden(true)
            Text("Estás en la lista de espera").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .multilineTextAlignment(.center).padding(.top, Medida.l)
            Text("Te escribiremos a \(correo.lowercased()) si se liberan boletos.")
                .font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.center).padding(.top, Medida.s)
            BotonPrimario(texto: "Entendido") { cerrar() }.padding(.top, Medida.xl)
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.xxl)
    }

    private func enviar() {
        intento = true
        guard correoOk, !enviando else { return }
        enviando = true
        error = nil
        Task {
            do {
                try await modelo.apiDe(host).unirseListaEspera(eventId: evento.id, correo: correo, cantidad: cantidad)
                listo = true
            } catch let e as ApiError where e.status == 409 {
                // Ya estaba anotado con ese correo: para el comprador es lo mismo.
                listo = true
            } catch {
                self.error = (error as? ApiError)?.mensaje ?? "No pudimos anotarte. Inténtalo de nuevo."
            }
            enviando = false
        }
    }

    private func paso(_ sistema: String, activo: Bool, etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button {
            withAnimation(Movimiento.corto(quieto)) { accion() }
        } label: {
            Image(systemName: sistema).font(.system(size: 16, weight: .semibold))
                .foregroundStyle(activo ? p.superficie : p.apagado.opacity(0.6))
                .frame(width: Medida.toque - 4, height: Medida.toque - 4)
                .background(Circle().fill(activo ? p.texto : p.superficie2))
                .frame(width: Medida.toque, height: Medida.toque)
                .contentShape(Circle())
        }
        .buttonStyle(Presionable())
        .disabled(!activo)
        .accessibilityLabel(etiqueta)
    }
}
