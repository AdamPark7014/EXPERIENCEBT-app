import AVFoundation
import SwiftUI

/// Lectura del código del recibo con la cámara.
///
/// Vive dentro de la pestaña de boletos, no en una ruta aparte: el taquillero
/// apunta, lee y vuelve a la lista sin cambiar de pantalla ni perder la búsqueda
/// que traía. Un solo disparo por apertura: leer dos veces el mismo código
/// dispararía dos reimpresiones.
struct PosBarcodeScanner: View {

    let title: String
    let hint: String
    let onResult: (String) -> Void
    let onClose: () -> Void

    @State private var permission: AVAuthorizationStatus = CameraPermission.status
    @State private var handled = false
    @State private var cameraError: String?

    var body: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtEyebrow(title)
            Text(hint)
                .font(.footnote)
                .foregroundStyle(EbtColors.muted)

            content

            EbtSecondaryButton("Cancelar", action: onClose)
        }
        .padding(EbtDimens.gutter)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(EbtColors.ink)
        .task {
            if permission == .notDetermined {
                _ = await CameraPermission.request()
                permission = CameraPermission.status
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        if permission != .authorized {
            EbtCard {
                Text(permission == .notDetermined
                     ? "La app necesita la cámara para leer el código del recibo."
                     : "Sin permiso de cámara no se puede leer el código. Actívalo en Ajustes › ExperienceBT › Cámara.")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.muted)
                if permission == .notDetermined {
                    EbtPrimaryButton("Conceder permiso") {
                        Task {
                            _ = await CameraPermission.request()
                            permission = CameraPermission.status
                        }
                    }
                    .padding(.top, EbtDimens.gap)
                } else {
                    EbtSecondaryButton("Abrir ajustes de la app") {
                        CameraPermission.openSettings()
                    }
                    .padding(.top, EbtDimens.gap)
                }
            }
        } else if let cameraError {
            EbtError(cameraError) { self.cameraError = nil }
        } else {
            VStack(spacing: EbtDimens.gapSmall) {
                QrCameraView(
                    isActive: !handled,
                    torch: false,
                    onCode: { code in
                        guard !handled else { return }
                        handled = true
                        onResult(code)
                    },
                    onError: { cameraError = $0 }
                )
                .aspectRatio(0.78, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous)
                        .stroke(EbtColors.borderStrong, lineWidth: 1)
                )

                Text("Apunta al código impreso en el recibo o en el boleto.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.faint)
                    .frame(maxWidth: .infinity)
                    .multilineTextAlignment(.center)
            }
        }
    }
}
