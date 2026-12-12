import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { BadRequestException } from '@nestjs/common';

/**
 * Descarga una página pública sin dejar que alguien use el servidor para
 * alcanzar la red interna (SSRF): sólo http(s), puertos 80/443, el host debe
 * resolver a IPs públicas (se revisa en cada redirección), tamaño y tiempo
 * acotados.
 */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith('::ffff:')) return isPrivateAddress(v6.slice(7));
  return (
    v6 === '::' ||
    v6 === '::1' ||
    v6.startsWith('fc') ||
    v6.startsWith('fd') ||
    v6.startsWith('fe8') ||
    v6.startsWith('fe9') ||
    v6.startsWith('fea') ||
    v6.startsWith('feb')
  );
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new BadRequestException('El link no es una URL válida.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new BadRequestException('Sólo se aceptan links http o https.');
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    throw new BadRequestException('Puerto no permitido.');
  }
  if (url.username || url.password) throw new BadRequestException('El link no puede llevar usuario.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new BadRequestException('No se pudo resolver el dominio del link.');
  if (addrs.some((a) => isPrivateAddress(a.address))) {
    throw new BadRequestException('El link apunta a una dirección privada.');
  }
  return url;
}

export async function safeFetchText(
  raw: string,
  opts: { maxBytes?: number; timeoutMs?: number; accept?: string } = {},
): Promise<{ url: string; text: string; contentType: string }> {
  const maxBytes = opts.maxBytes ?? 1_500_000;
  let current = await assertPublicUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
      headers: {
        'user-agent': 'ExperienceBT-BrandStudio/1.0',
        accept: opts.accept ?? 'text/html,application/xhtml+xml,text/css;q=0.9,*/*;q=0.5',
      },
    }).catch(() => {
      throw new BadRequestException('No se pudo abrir el link.');
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = await assertPublicUrl(new URL(res.headers.get('location')!, current).toString());
      continue;
    }
    if (!res.ok) throw new BadRequestException(`El sitio respondió ${res.status}.`);
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          break;
        }
        chunks.push(value);
      }
    }
    return {
      url: current.toString(),
      text: Buffer.concat(chunks).toString('utf8'),
      contentType: res.headers.get('content-type') ?? '',
    };
  }
  throw new BadRequestException('Demasiadas redirecciones.');
}
