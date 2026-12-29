import SwiftUI

/// El unico login de la plataforma.
///
/// Quien entra aqui puede ser el operador de ExperienceBT, un organizador, un
/// cajero o la persona de la puerta: la app decide despues a donde va cada uno
/// (`SurfaceResolver`).
struct LoginView: View {

    let onLoggedIn: () -> Void

    @ObservedObject private var network = NetworkMonitor.shared
    @Environment(\.ancho) private var ancho
    @Environment(\.colorScheme) private var tema

    @State private var email = ""
    @State private var password = ""
    @State private var errorMessage: String?
    @State private var isLoading = false
    /// La cuenta tiene verificación en dos pasos: falta su código.
    @State private var pideCodigo = false
    @State private var codigo = ""
    @State private var recentEmails: [String] = []

    @FocusState private var emailFocused: Bool
    @FocusState private var passwordFocused: Bool
    @FocusState private var codigoFocused: Bool

    private var canSubmit: Bool {
        !isLoading
            && email.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3
            && password.count >= 4
            && (!pideCodigo || !codigo.trimmingCharacters(in: .whitespaces).isEmpty)
    }

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                VStack(spacing: 0) {
                    Spacer(minLength: 32)
                    header
                    VStack(spacing: 0) {
                        if recentEmails.count > 1 { recentChips }
                        form
                    }
                    .padding(.horizontal, 20)
                    .padding(.vertical, 24)
                    .frame(maxWidth: ancho.grande ? 460 : .infinity)
                    .background { hoja }
                    if ancho.grande { Spacer(minLength: 32) }
                }
                .frame(maxWidth: .infinity, minHeight: geo.size.height)
            }
            .scrollDismissesKeyboard(.interactively)
            .scrollBounceBehavior(.basedOnSize)
        }
        .background { fondo }
        .statusBarHidden(tema == .light)
        .task { recentEmails = AuthRepository.shared.recentEmails() }
        .onChange(of: email) { olvidarCodigo() }
        .onChange(of: password) { olvidarCodigo() }
    }

    private var fondo: some View {
        Color.black
            .overlay(alignment: .top) { Image("acceso_fondo").resizable().scaledToFill() }
            .overlay {
                LinearGradient(
                    stops: [
                        .init(color: .black.opacity(0.25), location: 0),
                        .init(color: .black.opacity(0.55), location: 0.35),
                        .init(color: .black.opacity(0.9), location: 1)
                    ],
                    startPoint: .top, endPoint: .bottom
                )
            }
            .clipped()
            .ignoresSafeArea()
            .accessibilityHidden(true)
    }

    /// En teléfono el formulario es una hoja pegada abajo; en tableta, una tarjeta al centro.
    @ViewBuilder
    private var hoja: some View {
        if ancho.grande {
            RoundedRectangle(cornerRadius: 26, style: .continuous).fill(EbtColors.ink)
        } else {
            UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous)
                .fill(EbtColors.ink)
                // El scroll no deja pasar el área segura al fondo: se alarga para cubrir la barra de inicio.
                .padding(.bottom, -80)
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            EbtMark(size: 52)
            Text("Tus eventos,\nen tu mano")
                .font(.largeTitle.weight(.bold))
                .padding(.top, EbtDimens.gapSmall)
            Text("Ventas, taquilla y puerta con un solo acceso.")
                .font(.subheadline)
        }
        .foregroundStyle(.white)
        .frame(maxWidth: ancho.grande ? 460 : .infinity, alignment: .leading)
        .padding(.horizontal, 20)
        .padding(.bottom, 22)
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
                error: pideCodigo ? nil : errorMessage,
                isSecure: true,
                isEnabled: !isLoading,
                contentType: .password,
                submitLabel: pideCodigo ? .next : .go,
                focused: $passwordFocused,
                onSubmit: { if pideCodigo { codigoFocused = true } else { submit() } }
            )

            if pideCodigo {
                EbtTextField(
                    "Código de verificación",
                    text: $codigo,
                    error: errorMessage,
                    isEnabled: !isLoading,
                    contentType: .oneTimeCode,
                    submitLabel: .go,
                    focused: $codigoFocused,
                    onSubmit: submit
                )
                Text("El de tu app de autenticación o uno de respaldo")
                    .font(.footnote).foregroundStyle(EbtColors.faint)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }

            if !network.isOnline {
                EbtSyncBar("Sin conexión. No se puede entrar hasta que vuelva la red.", tone: .warning)
                    .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
            }

            EbtPrimaryButton("Entrar", isEnabled: canSubmit, isLoading: isLoading, action: submit)
                .padding(.top, 4)
        }
    }

    private static func shortName(_ email: String) -> String {
        let name = email.split(separator: "@").first.map(String.init) ?? email
        return name.isEmpty ? email : name
    }

    private func submit() {
        guard canSubmit else { return }
        emailFocused = false
        passwordFocused = false
        codigoFocused = false
        Task { await performLogin() }
    }

    /// Con otro correo u otra contraseña, el código se vuelve a pedir solo si hace falta.
    private func olvidarCodigo() {
        guard !isLoading else { return }
        pideCodigo = false
        codigo = ""
    }

    @MainActor
    private func performLogin() async {
        isLoading = true
        errorMessage = nil
        do {
            try await AuthRepository.shared.login(email: email, password: password,
                                                    code: pideCodigo ? codigo.trimmingCharacters(in: .whitespaces) : nil)
            isLoading = false
            password = ""
            recentEmails = AuthRepository.shared.recentEmails()
            onLoggedIn()
        } catch {
            isLoading = false
            // Con credenciales malas la API contesta 401, y ahí su mensaje
            // genérico de sesión no aplica: aquí nunca hubo sesión.
            if let api = error as? ApiError, api.httpCode == 401 {
                switch api.codigo {
                case "TWO_FACTOR_REQUIRED", "TWO_FACTOR_INVALID":
                    errorMessage = api.codigo == "TWO_FACTOR_INVALID" ? api.mensajeServidor ?? "Ese código no es válido." : nil
                    pideCodigo = true
                    codigo = ""
                    codigoFocused = true
                case "TWO_FACTOR_BROKEN":
                    errorMessage = api.mensajeServidor ?? "No se pudo iniciar sesión."
                default:
                    errorMessage = "Correo o contraseña incorrectos."
                }
            } else {
                errorMessage = error.toUserMessage(fallback: "No se pudo iniciar sesión.")
            }
        }
    }
}
