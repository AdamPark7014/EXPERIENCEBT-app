/**
 * Corrector de correos (Adam, 16-12-2026: «por algo existe el corrector de texto»). Si el dominio se parece a uno
 * común pero con un error de dedo («gmial.com», «hotmail.con»), propone el correcto. Nunca corrige solo: sugiere.
 */

const COMMON = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.com.mx', 'icloud.com', 'live.com', 'live.com.mx', 'prodigy.net.mx', 'hotmail.es', 'outlook.es', 'me.com', 'proton.me'];

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = row[j]!;
      // Dos letras volteadas («gmial») cuentan como un solo error.
      const swap = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1), swap ? (row[j - 2] ?? 99) : 99);
      prev = tmp;
    }
  }
  return row[b.length]!;
}

/** Correo corregido si el dominio parece un error de dedo; `null` si está bien o no se parece a nada común. */
export function suggestEmail(raw: string): string | null {
  const email = raw.trim();
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1 || /\s/.test(email)) return null;
  const user = email.slice(0, at);
  const domain = email.slice(at + 1).toLowerCase();
  if (COMMON.includes(domain)) return domain === email.slice(at + 1) ? null : `${user}@${domain}`;
  let best: string | null = null;
  let bestD = 3;
  for (const c of COMMON) {
    const d = distance(domain, c);
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  // Un dominio propio corto («arta.mx») no se toca: solo se sugiere si casi es uno común.
  if (!best || bestD > 2 || domain.length < 6) return null;
  return `${user}@${best}`;
}
