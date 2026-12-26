import SwiftUI

/// El unico login de la plataforma.
///
/// Quien entra aqui puede ser el operador de ExperienceBT, un organizador, un
/// cajero o la persona de la puerta: la app decide despues a donde va cada uno
/// (`SurfaceResolver`).
struct LoginView: View {

    let onLoggedIn: () -> Void

    @ObservedObject private var network = NetworkMonitor.shared

    @State private var email = ""
    @State private var password = ""
    @State private var errorMessage: String?
    @State private var isLoading = false
    @State private var recentEmails: [String] = []

    @FocusState private var emailFocused: Bool
    @FocusState private var passwordFocused: Bool

    private var canSubmit: Bool {
        !isLoading
            && email.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3
            && password.count >= 4
    }

    var body: some View {
        EbtScreen {
            ScrollView {
                VStack(spacing: 0) {
                    Spacer(minLength: 48)
                    header
                    Spacer(minLength: 24)
                    if recentEmails.count > 1 { recentChips }
                    form
                    footer
                    Spacer(minLength: 32)
                }
                .frame(maxWidth: 420)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, EbtDimens.gutter)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .task { recentEmails = AuthRepository.shared.recentEmails() }
    }

    private var header: some View {
        VStack(spacing: EbtDimens.gapSmall) {
            EbtMark(size: 56)
            Text("ExperienceBT")
                .font(.largeTitle.weight(.semibold))
                .foregroundStyle(EbtColors.paper)
            Text("Operación de eventos")
                .font(.subheadline)
                .foregroundStyle(EbtColors.muted)
        }
    }

    /// En una tablet compartida se turnan varias personas: un toque rellena el
    /// correo y solo queda escribir la contraseña.
    private var recentChips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: EbtDimens.gapSmall) {
                ForEach(Array(recentEmails.prefix(3)), id: \.self) { recent in
                    Button {
                        email = recent
                        passwordFocused = true
                    } label: {
                        EbtChip(Self.shortName(recent), tone: recent == email ? .brand : .neutral)
                    }
                    .buttonStyle(.plain)
                    .disabled(isLoading)
                    .accessibilityLabel("Usar el correo \(recent)")
                }
            }
            .padding(.vertical, 2)
        }
        .padding(.bottom, EbtDimens.gap)
    }

    private var form: some View {
        VStack(spacing: EbtDimens.gap) {
            EbtTextField(
                "Correo",
                text: $email,
                isEnabled: !isLoading,
                keyboard: .emailAddress,
                contentType: .username,
                submitLabel: .next,
                focused: $emailFocused,
                onSubmit: { passwordFocused = true }
            )

            EbtTextField(
                "Contraseña",
                text: $password,
                error: errorMessage,
                isSecure: true,
                isEnabled: !isLoading,
                contentType: .password,
                submitLabel: .go,
                focused: $passwordFocused,
                onSubmit: submit
            )

            if !network.isOnline {
                EbtSyncBar("Sin conexión. No se puede entrar hasta que vuelva la red.", tone: .warning)
                    .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
            }

            EbtPrimaryButton("Entrar", isEnabled: canSubmit, isLoading: isLoading, action: submit)
                .padding(.top, 4)
        }
    }

    private var footer: some View {
        Text("Un solo acceso para plataforma, organizadores, taquilla y control de acceso.")
            .font(.footnote)
            .foregroundStyle(EbtColors.faint)
            .multilineTextAlignment(.center)
            .padding(.top, 24)
    }

    private static func shortName(_ email: String) -> String {
        let name = email.split(separator: "@").first.map(String.init) ?? email
        return name.isEmpty ? email : name
    }

    private func submit() {
        guard canSubmit else { return }
        emailFocused = false
        passwordFocused = false
        Task { await performLogin() }
    }

    @MainActor
    private func performLogin() async {
        isLoading = true
        errorMessage = nil
        do {
            try await AuthRepository.shared.login(email: email, password: password)
            isLoading = false
            password = ""
            recentEmails = AuthRepository.shared.recentEmails()
            onLoggedIn()
        } catch {
            isLoading = false
            // Con credenciales malas la API contesta 401, y ahí su mensaje
            // genérico de sesión no aplica: aquí nunca hubo sesión.
            if let api = error as? ApiError, api.httpCode == 401 {
                errorMessage = "Correo o contraseña incorrectos."
            } else {
                errorMessage = error.toUserMessage(fallback: "No se pudo iniciar sesión.")
            }
        }
    }
}
