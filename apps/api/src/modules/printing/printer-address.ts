import { isIPv4 } from 'net';

/**
 * Solo direcciones de la red local: a esa impresora van los nombres y los códigos de los boletos, y una
 * dirección de internet los sacaría de la taquilla.
 */
export function isLocalPrinterHost(host: string): boolean {
  if (isIPv4(host)) {
    const [a, b] = host.split('.').map(Number) as [number, number];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?\.local$/i.test(host);
}
