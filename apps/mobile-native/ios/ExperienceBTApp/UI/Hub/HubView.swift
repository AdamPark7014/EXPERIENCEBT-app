import SwiftUI

/// Aterrizaje tras el login para quien tiene mas de un sitio a donde ir: el
/// operador de plataforma (consola + cualquier evento) y el organizador con
/// varios eventos. Un cajero o escaner de un solo evento no pasa por aqui:
/// `SurfaceResolver` lo manda directo a su oficio.
struct HubView: View {

    let onOpenPlatform: () -> Void
    let onOpenEvent: (String) -> Void
    let onOpenAccess: (String) -> Void
    let onOpenPos: (String) -> Void
    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var network = NetworkMonitor.shared

    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var isForbidden = false

    var body: some View {
        EbtModuleScaffold(
            title: auth.bootstrap?.events.isEmpty == false ? "Mis eventos" : "ExperienceBT",
            showBack: false
        ) {
            content
        }
        .actions {
            if let verPublico = EquipoPuente.verPublico {
                Button(action: verPublico) {
                    Image(systemName: "ticket")
                        .foregroundStyle(EbtColors.muted)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Ver como comprador")
            }
            Button(action: onLogout) {
                Image(systemName: "rectangle.portrait.and.arrow.right")
                    .foregroundStyle(EbtColors.muted)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Cerrar sesión")
        }
        .task {
            if auth.bootstrap == nil {
                await reload()
            } else {
                await auth.refreshBootstrapQuietly()
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        if let bootstrap = auth.bootstrap {
            loaded(bootstrap)
        } else if isForbidden {
            EbtForbidden("tu espacio de trabajo")
        } else if isLoading {
            EbtLoading("Preparando tu espacio…")
        } else if !network.isOnline {
            EbtOffline(onRetry: { Task { await reload() } })
        } else if let errorMessage {
            EbtError(errorMessage, onRetry: { Task { await reload() } })
        } else {
            EbtEmpty(
                "Sin datos",
                body: "No se pudo cargar tu perfil.",
                actionLabel: "Reintentar",
                onAction: { Task { await reload() } }
            )
        }
    }

    private func loaded(_ bootstrap: BootstrapResponse) -> some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap, desdeTableta: true) {
                if bootstrap.isPlatformOperator {
                    platformCard
                }
                if SurfaceResolver.isPublic(bootstrap) {
                    EbtEmpty(
                        "Esta app es para el equipo",
                        body: "Con tu cuenta, tus boletos están en la app ExperienceBT. Si trabajas en un evento, pide a tu encargado una cuenta de equipo."
                    )
                    EbtSecondaryButton("Cerrar sesión", action: onLogout)
                        .padding(.horizontal, EbtDimens.gutter)
                } else if bootstrap.events.isEmpty {
                    EbtEmpty(
                        "Sin eventos asignados",
                        body: bootstrap.user.eventScoped
                            ? "Tu cuenta está limitada a eventos concretos y todavía no tienes ninguno. Pídele a quien administra que te asigne uno."
                            : "Tu organización aún no tiene eventos."
                    )
                    EbtSecondaryButton("Cerrar sesión", action: onLogout)
                        .padding(.horizontal, EbtDimens.gutter)
                } else {
                    ForEach(EventCard.porCercania(bootstrap.events)) { event in
                        eventCard(event, showOrganization: bootstrap.isPlatformOperator)
                    }
                }
            }
            .padding(.vertical, EbtDimens.gap)
            .padding(.bottom, 24)
        }
        .refreshable { await reload() }
    }

    private var platformCard: some View {
        Button(action: onOpenPlatform) {
            HStack(spacing: EbtDimens.gap) {
                EbtMark(size: 44)
                Text(Surface.platform.title)
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(EbtColors.faint)
            }
            .frame(minHeight: 56)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.horizontal, EbtDimens.gutter)
    }

    private func eventCard(_ event: EventCard, showOrganization: Bool) -> some View {
        let canScan = event.can("ticket:scan")
        let canSell = event.can("order:write")
        let linea = [
            EbtFormat.eventDate(event.startsAt, en: event.timezone),
            event.venue?.name,
            showOrganization ? event.organization.name : event.station.map { "Estación \($0)" }
        ].joinedNonEmpty()
        return VStack(spacing: 10) {
            Button { onOpenEvent(event.id) } label: {
                EbtPortada(
                    url: event.image,
                    titulo: event.title,
                    linea: linea,
                    estado: EbtFormat.eventStatusLabel(event),
                    tono: EbtFormat.eventTone(event)
                )
            }
            .buttonStyle(.plain)

            if event.status.uppercased() == "DRAFT" {
                // Un borrador ni vende ni recibe gente: lo que falta es terminarlo.
                EbtSecondaryButton("Terminar de configurar", icon: "mod-ajustes") { onOpenEvent(event.id) }
            } else if canScan || canSell {
                HStack(spacing: EbtDimens.gapSmall) {
                    if canSell { EbtSecondaryButton("Taquilla", icon: "mod-taquilla") { onOpenPos(event.id) } }
                    if canScan { EbtSecondaryButton("Acceso", icon: "mod-accesos") { onOpenAccess(event.id) } }
                }
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.bottom, EbtDimens.gapSmall)
        .celda()
    }

    @MainActor
    private func reload() async {
        isLoading = true
        errorMessage = nil
        isForbidden = false
        do {
            try await auth.loadBootstrap()
        } catch {
            // Con un bootstrap ya en pantalla, un refresco fallido no borra lo
            // que el operador está mirando: se queda con lo de disco.
            if auth.bootstrap == nil {
                isForbidden = error.isForbidden
                errorMessage = error.toUserMessage()
            }
        }
        isLoading = false
    }
}
