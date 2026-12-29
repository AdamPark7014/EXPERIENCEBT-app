import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { mensajeEnIngles } from '@boletera/shared';
import { enEspanol } from './mensajes-es';

describe('enEspanol', () => {
  it('traduce lo que ve el comprador', () => {
    expect(enEspanol('Not enough tickets')).toMatch(/Ya no quedan tantos boletos/);
    expect(enEspanol('Invalid or expired holds')).toMatch(/apartado/);
  });
  it('dice la fila y el número, nunca el id interno', () => {
    expect(enEspanol('Seat evt-1-vip-A-12 not available')).toBe('El asiento A-12 ya no está disponible. Elige otro.');
    expect(enEspanol('Seat cmx9 not available')).not.toContain('cmx9');
  });
  it('deja igual lo que no conoce', () => {
    expect(enEspanol('Esa persona ya no está en el equipo.')).toBe('Esa persona ya no está en el equipo.');
  });
});

describe('datos que no pasan la revisión', () => {
  it.each([
    ['reason should not be empty', 'Falta el motivo.'],
    ['title must be longer than or equal to 2 characters', 'Completa el nombre: mínimo 2 letras.'],
    ['tickets.1.price must not be less than 0', 'Revisa el precio (número 2): lo mínimo es 0.'],
    ['quantity must not be greater than 250000', 'Revisa la cantidad: lo máximo es 250,000.'],
    ['email must be an email', 'Revisa el correo: debe ser como nombre@correo.com.'],
    ['tickets.0.quantity must be an integer number', 'Escribe la cantidad (número 1) con números enteros.'],
    ['startsAt must be a valid ISO 8601 date string', 'Revisa la fecha del evento.'],
    ['each value in seatIds must be a string', 'Revisa los asientos.'],
  ])('%s', (english, spanish) => expect(enEspanol(english)).toBe(spanish));

  it('un dato sin nombre en pantalla no enseña el del código', () => {
    expect(enEspanol('zThreshold must be a number')).not.toContain('zThreshold');
    expect(enEspanol('property zThreshold should not exist')).toMatch(/Vuelve a cargarla/);
  });
});

/** Errores de arranque o entre servidores: no los lee una persona. */
const INTERNAL =
  /environment variables|CORS_ORIGIN|JWT_SECRET|TICKET_QR_SECRET|webhook|X-Internal-Secret|Brevo|Idempotency-Key|legacy endpoint|clientLatencyMs|mapData|Centavos|after payment|holdIds|paid order|Held GA|order item/;

it('ningún error que lea una persona se queda en inglés', () => {
  const src = join(__dirname, '..');
  const english = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && !/\.(spec|test|unit)\.ts$/.test(file))
    .flatMap((file) =>
      [
        ...readFileSync(join(src, file), 'utf8').matchAll(
          /new \w*(?:Exception|Error)\(\s*(?:\{\s*(?:\w+:[^,]*,\s*)?message:\s*)?(['"`])((?:\\.|(?!\1).)*)\1/g,
        ),
      ].map((m) => m[2]!.replace(/\$\{[^}]*\}/g, 'x1')),
    )
    .filter((text) => !INTERNAL.test(text) && mensajeEnIngles(enEspanol(text)));
  expect([...new Set(english)]).toEqual([]);
});
