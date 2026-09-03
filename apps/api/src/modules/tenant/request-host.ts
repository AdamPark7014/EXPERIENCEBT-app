export type PublicHostHeaders = {
  host?: string;
  ['x-forwarded-host']?: string | string[];
};

export function requestPublicHost(headers: PublicHostHeaders): string {
  const xf = headers['x-forwarded-host'];
  const forwarded = Array.isArray(xf) ? xf[0] : xf;
  const first = (forwarded ?? headers.host ?? 'localhost').split(',')[0].trim();
  return first || 'localhost';
}
