/**
 * Cortesías por lista (idea del comparativo con Palco4: allá son invitaciones con plantilla,
 * categoría y lote de códigos). Aquí se pega una lista tal cual sale de Excel, WhatsApp o un
 * correo y cada renglón válido se vuelve una cortesía con sus boletos enviados por correo.
 *
 * Acepta por renglón, en cualquier orden: nombre, correo y cantidad, separados por coma,
 * punto y coma, tabulador o «|». Solo el correo es obligatorio.
 */

export interface CompRecipient {
  name: string;
  email: string;
  quantity: number;
  /** Renglón original (1 = primero), para señalar errores en su lugar. */
  line: number;
}

export interface CompListError {
  line: number;
  text: string;
  message: string;
}

export const COMP_LIST_LIMITS = { recipients: 200, perRecipient: 10 } as const;

const EMAIL_RE = /[^\s<>,;|"']+@[^\s<>,;|"']+\.[A-Za-z]{2,}/;

export function parseCompList(text: string): {
  recipients: CompRecipient[];
  errors: CompListError[];
  totalTickets: number;
} {
  const recipients: CompRecipient[] = [];
  const errors: CompListError[] = [];
  const seen = new Map<string, CompRecipient>();
  const lines = String(text ?? '').split(/\r?\n/);

  lines.forEach((raw, i) => {
    const line = i + 1;
    const textLine = raw.trim();
    if (!textLine) return;
    const emailMatch = textLine.match(EMAIL_RE);
    if (!emailMatch) {
      // Encabezados de Excel («Nombre, Correo, Boletos») no son error.
      if (i === 0 && /correo|email|mail/i.test(textLine)) return;
      errors.push({ line, text: textLine, message: 'Falta un correo válido.' });
      return;
    }
    const email = emailMatch[0].toLowerCase().replace(/^mailto:/, '');
    const rest = textLine.replace(emailMatch[0], ' ');
    const parts = rest.split(/[,;\t|]+/).map((p) => p.trim()).filter(Boolean);
    let quantity = 1;
    const nameParts: string[] = [];
    for (const p of parts) {
      const n = p.match(/^(\d{1,3})\s*(boletos?|bol\.?|x|pases?|entradas?)?$/i);
      if (n) quantity = Number(n[1]);
      else nameParts.push(p.replace(/[<>()"]/g, '').trim());
    }
    const name = nameParts.filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 120);
    if (quantity < 1 || quantity > COMP_LIST_LIMITS.perRecipient) {
      errors.push({ line, text: textLine, message: `La cantidad va de 1 a ${COMP_LIST_LIMITS.perRecipient}.` });
      return;
    }
    const dup = seen.get(email);
    if (dup) {
      // El mismo correo dos veces suma boletos en vez de mandar dos correos.
      dup.quantity = Math.min(COMP_LIST_LIMITS.perRecipient, dup.quantity + quantity);
      if (!dup.name && name) dup.name = name;
      return;
    }
    const r: CompRecipient = { name, email, quantity, line };
    seen.set(email, r);
    recipients.push(r);
  });

  if (recipients.length > COMP_LIST_LIMITS.recipients) {
    errors.push({
      line: recipients[COMP_LIST_LIMITS.recipients].line,
      text: '',
      message: `Máximo ${COMP_LIST_LIMITS.recipients} personas por envío; mande el resto en otro.`,
    });
  }
  const kept = recipients.slice(0, COMP_LIST_LIMITS.recipients);
  return { recipients: kept, errors, totalTickets: kept.reduce((s, r) => s + r.quantity, 0) };
}

/** Nombre a mostrar en el boleto cuando la lista no lo trae. */
export function compDisplayName(r: Pick<CompRecipient, 'name' | 'email'>): string {
  return r.name || r.email.split('@')[0];
}
