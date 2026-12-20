import { createSign, sign as signRaw, createPrivateKey } from 'crypto';
import { connect, constants as h2 } from 'http2';

/**
 * Envío de avisos push sin SDK: FCM HTTP v1 para Android y APNs (HTTP/2 con llave .p8) para iOS.
 *
 * Variables (llegan al servidor por .env, nunca al repo):
 *   FCM_SERVICE_ACCOUNT_B64  JSON de la cuenta de servicio de Firebase, en base64
 *   APNS_KEY_B64             llave .p8 de Apple (Keys → Apple Push Notifications service), en base64
 *   APNS_KEY_ID, APNS_TEAM_ID (o APP_APPLE_TEAM_ID, el mismo de los enlaces universales)
 *   APNS_BUNDLE_ID           por omisión mx.experiencebt.boletos
 *   APNS_SANDBOX=true        solo para builds de Xcode; TestFlight y App Store usan producción
 * Sin variables, esa plataforma no envía (y se registra en el log).
 */

export type PushMessage = { title: string; body: string; data?: Record<string, string> };
export type SendResult = 'ok' | 'invalid-token' | 'error' | 'not-configured';

export function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

type ServiceAccount = { client_email: string; private_key: string; project_id: string; token_uri?: string };

export function readServiceAccount(env = process.env): ServiceAccount | null {
  const raw = (env.FCM_SERVICE_ACCOUNT_B64 ?? '').trim();
  if (!raw) return null;
  try {
    const sa = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')) as ServiceAccount;
    return sa.client_email && sa.private_key && sa.project_id ? sa : null;
  } catch {
    return null;
  }
}

/** JWT de la cuenta de servicio para pedir el token de acceso de FCM (RS256). */
export function serviceAccountAssertion(sa: ServiceAccount, nowSec: number): string {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: sa.token_uri ?? 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${b64url(signer.sign(sa.private_key))}`;
}

/** JWT de proveedor de APNs (ES256, firma en formato JOSE). Apple lo acepta hasta 1 h. */
export function apnsProviderToken(p8: string, keyId: string, teamId: string, nowSec: number): string {
  const header = b64url(JSON.stringify({ alg: 'ES256', kid: keyId }));
  const claims = b64url(JSON.stringify({ iss: teamId, iat: nowSec }));
  const sig = signRaw('sha256', Buffer.from(`${header}.${claims}`), {
    key: createPrivateKey(p8),
    dsaEncoding: 'ieee-p1363',
  });
  return `${header}.${claims}.${b64url(sig)}`;
}

/** El mensaje FCM v1 de un aviso. */
export function fcmBody(token: string, m: PushMessage) {
  return {
    message: {
      token,
      notification: { title: m.title, body: m.body },
      data: m.data ?? {},
      android: { priority: 'high', notification: { channel_id: 'avisos' } },
    },
  };
}

/** El cuerpo APNs de un aviso: los datos van junto a `aps` para que la app sepa qué abrir. */
export function apnsBody(m: PushMessage) {
  return { aps: { alert: { title: m.title, body: m.body }, sound: 'default' }, ...(m.data ?? {}) };
}

export class PushSender {
  private fcmToken: { value: string; expiresAt: number } | null = null;
  private apnsJwt: { value: string; issuedAt: number } | null = null;

  constructor(private readonly env = process.env) {}

  configured(): { android: boolean; ios: boolean } {
    return {
      android: readServiceAccount(this.env) !== null,
      ios: Boolean(this.env.APNS_KEY_B64 && this.env.APNS_KEY_ID && (this.env.APNS_TEAM_ID || this.env.APP_APPLE_TEAM_ID)),
    };
  }

  async send(platform: string, token: string, m: PushMessage): Promise<SendResult> {
    try {
      return platform === 'ios' ? await this.sendApns(token, m) : await this.sendFcm(token, m);
    } catch {
      return 'error';
    }
  }

  private async accessToken(sa: ServiceAccount): Promise<string> {
    const now = Date.now();
    if (this.fcmToken && this.fcmToken.expiresAt > now + 60_000) return this.fcmToken.value;
    const res = await fetch(sa.token_uri ?? 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: serviceAccountAssertion(sa, Math.floor(now / 1000)),
      }),
    });
    if (!res.ok) throw new Error(`token de FCM ${res.status}`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    this.fcmToken = { value: body.access_token, expiresAt: now + body.expires_in * 1000 };
    return body.access_token;
  }

  private async sendFcm(token: string, m: PushMessage): Promise<SendResult> {
    const sa = readServiceAccount(this.env);
    if (!sa) return 'not-configured';
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await this.accessToken(sa)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(fcmBody(token, m)),
    });
    if (res.ok) return 'ok';
    const text = await res.text();
    if (res.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(text)) return 'invalid-token';
    if (res.status === 400 && /INVALID_ARGUMENT/.test(text) && /token/i.test(text)) return 'invalid-token';
    return 'error';
  }

  private apnsAuth(): string | null {
    const { APNS_KEY_B64, APNS_KEY_ID } = this.env;
    const APNS_TEAM_ID = this.env.APNS_TEAM_ID || this.env.APP_APPLE_TEAM_ID;
    if (!APNS_KEY_B64 || !APNS_KEY_ID || !APNS_TEAM_ID) return null;
    const now = Math.floor(Date.now() / 1000);
    if (!this.apnsJwt || now - this.apnsJwt.issuedAt > 45 * 60) {
      const p8 = Buffer.from(APNS_KEY_B64, 'base64').toString('utf8');
      this.apnsJwt = { value: apnsProviderToken(p8, APNS_KEY_ID, APNS_TEAM_ID, now), issuedAt: now };
    }
    return this.apnsJwt.value;
  }

  private sendApns(token: string, m: PushMessage): Promise<SendResult> {
    const jwt = this.apnsAuth();
    if (!jwt) return Promise.resolve('not-configured');
    const host = this.env.APNS_SANDBOX === 'true' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com';
    return new Promise<SendResult>((resolve) => {
      const client = connect(host);
      client.on('error', () => resolve('error'));
      const req = client.request({
        [h2.HTTP2_HEADER_METHOD]: 'POST',
        [h2.HTTP2_HEADER_PATH]: `/3/device/${token}`,
        authorization: `bearer ${jwt}`,
        'apns-topic': this.env.APNS_BUNDLE_ID || 'mx.experiencebt.boletos',
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'content-type': 'application/json',
      });
      let status = 0;
      let body = '';
      req.on('response', (headers) => {
        status = Number(headers[h2.HTTP2_HEADER_STATUS] ?? 0);
      });
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => (body += chunk));
      req.on('end', () => {
        client.close();
        if (status === 200) resolve('ok');
        else if (status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(body)) resolve('invalid-token');
        else resolve('error');
      });
      req.on('error', () => {
        client.close();
        resolve('error');
      });
      req.setTimeout(10_000, () => req.close());
      req.end(JSON.stringify(apnsBody(m)));
    });
  }
}
