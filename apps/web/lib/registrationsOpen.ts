/**
 * Client/build flag for registration forms.
 * Default CLOSED (false) so production never accidentally opens inserts.
 * Re-enable: set NEXT_PUBLIC_ALLOW_NEW_REGISTRATIONS=true at web image build
 * AND ALLOW_NEW_REGISTRATIONS=true on API.
 */
export function allowNewRegistrations(): boolean {
  const raw = (process.env.NEXT_PUBLIC_ALLOW_NEW_REGISTRATIONS ?? 'false')
    .trim()
    .toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

export const REGISTRATION_CLOSED_MESSAGE =
  'Registro cerrado temporalmente. Solo estamos coordinando boletos existentes (reenvío de QR / aforo).';
