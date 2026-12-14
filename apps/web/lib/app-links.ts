/**
 * Enlaces verificados de la app pública (comprador): con esto, `https://{feria}/orders/<id>?token=…` del correo
 * abre la app en lugar del navegador. Sin la huella de firma (Android) o el Team ID (Apple) en el entorno, las
 * rutas responden 404 y nada cambia para la web.
 *
 * - APP_ANDROID_SHA256: huellas SHA-256 del certificado de firma de Play, separadas por coma
 *   (Play Console → Integridad de la app → Certificado de la clave de firma de apps).
 * - APP_APPLE_TEAM_ID: Team ID de la cuenta de Apple Developer (10 caracteres).
 */
export const APP_ID = 'mx.experiencebt.boletos';

/** Rutas que abre la app: solo el boleto del correo (la tienda sigue en la web). */
export const APP_PATHS = ['/orders/*'];

export function androidFingerprints(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.APP_ANDROID_SHA256 ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
}

export function appleTeamId(env: NodeJS.ProcessEnv = process.env): string | null {
  const id = (env.APP_APPLE_TEAM_ID ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{10}$/.test(id) ? id : null;
}

export function assetLinks(env: NodeJS.ProcessEnv = process.env) {
  const fingerprints = androidFingerprints(env);
  if (!fingerprints.length) return null;
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: fingerprints },
    },
  ];
}

export function appleAppSiteAssociation(env: NodeJS.ProcessEnv = process.env) {
  const team = appleTeamId(env);
  if (!team) return null;
  return {
    applinks: {
      details: [{ appIDs: [`${team}.${APP_ID}`], components: APP_PATHS.map((p) => ({ '/': p })) }],
    },
  };
}
