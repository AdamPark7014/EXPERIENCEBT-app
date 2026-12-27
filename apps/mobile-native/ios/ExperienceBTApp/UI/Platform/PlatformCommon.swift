import SwiftUI

/*
 * Piezas que repiten las siete pantallas de la consola de plataforma. Espejo de
 * `PlatformCommon.kt`. Nada de esto declara color propio.
 */

/// Estado de fallo a pantalla completa: 403, sin red, o el mensaje del servidor.
struct PlatformFailure: View {

    let error: Error
    let what: String
    let onRetry: () -> Void

    var body: some View {
        if error.isForbidden {
            EbtForbidden(what)
        } else if error.isOffline {
            EbtOffline(onRetry: onRetry)
        } else {
            EbtError(error.toUserMessage(), onRetry: onRetry)
        }
    }
}

/// El mismo fallo, pero dentro de una tarjeta: una tarjeta rota no puede tumbar
/// el resto del tablero, así que se explica en su sitio y ofrece reintentar.
struct PlatformCardFailure: View {

    let error: Error
    let what: String
    var onRetry: (() -> Void)?

    var body: some View {
        Text(message)
            .font(.footnote)
            .foregroundStyle(EbtColors.muted)
        if let onRetry, !error.isForbidden {
            EbtSecondaryButton("Reintentar", action: onRetry)
                .padding(.top, EbtDimens.gapSmall)
        }
    }

    private var message: String {
        if error.isForbidden { return "Tu cuenta no puede ver \(what)." }
        if error.isOffline { return "Sin conexión. No se pudo traer \(what)." }
        return error.toUserMessage()
    }
}

/// Aviso de tarjeta sin datos, sin salir del tablero.
struct PlatformCardEmpty: View {

    let text: String

    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .font(.footnote)
            .foregroundStyle(EbtColors.muted)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Fila etiqueta / valor de las pantallas de detalle.
struct PlatformField: View {

    let label: String
    let value: String?

    init(_ label: String, _ value: String?) {
        self.label = label
        self.value = value
    }

    /// Un dato que no existe se omite: una lista de guiones no dice nada.
    @ViewBuilder
    var body: some View {
        if let value, !value.isEmpty, value != "—" { fila(value) }
    }

    private func fila(_ value: String) -> some View {
        HStack(alignment: .top, spacing: EbtDimens.gapSmall) {
            Text(label)
                .font(.footnote)
                .foregroundStyle(EbtColors.faint)
                .fixedSize()
            Text(value)
                .font(.subheadline)
                .foregroundStyle(EbtColors.paper)
                .multilineTextAlignment(.trailing)
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 5)
    }
}

// MARK: - Etiquetas

func severityTone(_ severity: String?) -> EbtTone {
    switch (severity ?? "").lowercased() {
    case "critical": return .danger
    case "warning": return .warning
    case "info": return .info
    default: return .neutral
    }
}

func severityLabel(_ severity: String?) -> String {
    switch (severity ?? "").lowercased() {
    case "critical": return "Crítica"
    case "warning": return "Atención"
    case "info": return "Informativa"
    default: return "—"
    }
}

func platformRiskTone(_ risk: String?) -> EbtTone {
    switch (risk ?? "").lowercased() {
    case "critical": return .danger
    case "at_risk": return .warning
    case "watch": return .info
    case "on_track": return .success
    default: return .neutral
    }
}

func platformRiskLabel(_ risk: String?) -> String {
    switch (risk ?? "").lowercased() {
    case "critical": return "Crítico"
    case "at_risk": return "En riesgo"
    case "watch": return "Vigilar"
    case "on_track": return "En ritmo"
    default: return "—"
    }
}

/// Canal de venta tal y como lo guarda la API, en palabras. La consola de
/// plataforma ve más variantes que la de un evento (socios, cortesías), por eso
/// tiene su propia tabla.
func platformChannelLabel(_ channel: String?) -> String {
    let raw = (channel ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    guard !raw.isEmpty else { return "—" }
    switch raw.uppercased() {
    case "WEB", "ONLINE": return "Web"
    case "TAQUILLA", "BOXOFFICE", "POS": return "Taquilla"
    case "PHONE": return "Teléfono"
    case "ADMIN": return "Administración"
    case "PARTNER": return "Socio"
    case "COMP", "CORTESIA": return "Cortesía"
    default: return prettifyKey(raw)
    }
}

/// Las acciones llegan en mayúsculas con guiones bajos; así se leen mejor.
func platformAuditActionLabel(_ action: String) -> String {
    switch action.uppercased() {
    case "ORDER_REFUND_REQUESTED": return "Reembolso solicitado"
    case "ORDER_CANCELLED": return "Orden cancelada"
    case "PLATFORM_CLIENT_UPDATED": return "Cliente actualizado"
    case "PLATFORM_CLIENT_CREATED": return "Cliente creado"
    default: return EbtFormat.auditActionLabel(action)
    }
}

/// La API responde 400 cuando una cuenta que opera varios clientes no nombra
/// ninguno. No es un fallo del usuario: es la señal de que hay que elegir
/// cliente.
func needsClient(_ error: Error) -> Bool {
    (error as? ApiError)?.httpCode == 400
}

func filterEvents(_ events: [EventCard], query: String, status: String?, organizationId: String?) -> [EventCard] {
    let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    return events.filter { event in
        let matchesText = needle.isEmpty
            || event.title.lowercased().contains(needle)
            || event.organization.name.lowercased().contains(needle)
            || (event.venue?.name.lowercased().contains(needle) ?? false)
            || (event.venue?.city?.lowercased().contains(needle) ?? false)
            || event.slug.lowercased().contains(needle)
        let matchesStatus = status == nil || event.status == status
        let matchesOrg = organizationId == nil || event.organization.id == organizationId
        return matchesText && matchesStatus && matchesOrg
    }
}
