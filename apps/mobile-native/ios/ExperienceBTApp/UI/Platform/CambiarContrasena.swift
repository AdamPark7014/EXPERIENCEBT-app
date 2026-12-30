import SwiftUI

/// El botón y su hoja. Espejo de `CambiarContrasena.kt`.
struct CambiarContrasena: View {

    @State private var abierta = false
    @State private var hecho = false

    var body: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            EbtSecondaryButton("Cambiar contraseña") { hecho = false; abierta = true }
            if hecho { Text("Contraseña cambiada. Se cerraron tus otras sesiones.").font(.footnote).foregroundStyle(EbtColors.success) }
        }
        .sheet(isPresented: $abierta) {
            HojaContrasena(onCerrar: { abierta = false }) { abierta = false; hecho = true }
        }
    }
}

private struct HojaContrasena: View {

    let onCerrar: () -> Void
    let onHecho: () -> Void

    @State private var actual = ""
    @State private var nueva = ""
    @State private var otra = ""
    @State private var trabajando = false
    @State private var error: String?

    private var distinta: Bool { !otra.isEmpty && otra.count >= nueva.count && otra != nueva }

    var body: some View {
        EbtHoja(
            titulo: "Cambiar contraseña", accion: "Cambiar contraseña", activa: !actual.isEmpty && nueva.count >= 8 && nueva == otra,
            cargando: trabajando, error: error, onAccion: { Task { await cambiar() } }, onCerrar: onCerrar
        ) {
            Text("Aquí sigues dentro; en los demás equipos se cierra tu sesión.").font(.body).foregroundStyle(EbtColors.muted)
            EbtTextField("Contraseña actual", text: $actual, isSecure: true, isEnabled: !trabajando, contentType: .password)
            EbtTextField("Contraseña nueva", text: $nueva, hint: "Al menos 8 caracteres.", isSecure: true, isEnabled: !trabajando, contentType: .newPassword)
            EbtTextField(
                "Repite la nueva", text: $otra, error: distinta ? "No es igual a la nueva" : nil,
                isSecure: true, isEnabled: !trabajando, contentType: .newPassword, submitLabel: .done
            )
        }
        .presentationDetents([.large])
    }

    @MainActor
    private func cambiar() async {
        guard !trabajando else { return }
        trabajando = true
        error = nil
        defer { trabajando = false }
        do {
            let cuerpo: JsonObject = ["current": .string(actual), "password": .string(nueva)]
            _ = try await ApiClient.shared.post("auth/change-password", body: cuerpo)
            onHecho()
        } catch {
            self.error = error.toUserMessage()
        }
    }
}
