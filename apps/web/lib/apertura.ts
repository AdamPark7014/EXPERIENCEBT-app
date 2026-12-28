/** Cuentas de la apertura de venta, sin React para poder probarlas. */

const dos = (n: number) => String(n).padStart(2, '0');

/** `Faltan 18 días` · `Faltan 2 h 05 min` · `Faltan 04:09` · `Abriendo la venta…` */
export function faltaPara(ms: number): string {
  if (ms <= 0) return 'Abriendo la venta…';
  const s = Math.ceil(ms / 1000);
  const dias = Math.floor(s / 86_400);
  if (dias >= 2) return `Faltan ${dias} días`;
  const h = Math.floor(s / 3600);
  const min = Math.floor((s % 3600) / 60);
  if (h > 0) return `Faltan ${h} h ${dos(min)} min`;
  return `Faltan ${dos(min)}:${dos(s % 60)}`;
}

const INTENTOS = 25;

/** Cuánto esperar para volver a preguntar si ya abrió: de 3 a 18 s. `null` cuando ya no vale la pena (unos 5 min). */
export function esperaTrasApertura(intento: number, azar: number): number | null {
  if (intento >= INTENTOS) return null;
  return Math.min(3000 + intento * 1500, 12_000) * (1 + azar / 2);
}
