import { TicketStatus } from '@prisma/client';
import {
  ENTRY_DOUBLE_DENIED_ES,
  EXIT_NOT_INSIDE_ES,
  canAdmitEntry,
  canAdmitExit,
  entryDenialFor,
  exitDenialFor,
  isCurrentlyInside,
} from './access-presence';

describe('access presence / same-QR ENTRY↔EXIT', () => {
  const soldOutside = { currentlyInside: false, status: TicketStatus.SOLD };
  const usedInside = { currentlyInside: true, status: TicketStatus.USED };
  const legacyUsed = { currentlyInside: false, status: TicketStatus.USED };
  const refunded = { currentlyInside: false, status: TicketStatus.REFUNDED };

  it('treats never-entered SOLD as outside (ENTRY allowed)', () => {
    expect(isCurrentlyInside(soldOutside)).toBe(false);
    expect(canAdmitEntry(soldOutside)).toBe(true);
    expect(canAdmitExit(soldOutside)).toBe(false);
  });

  it('blocks second ENTRY while currentlyInside / USED', () => {
    expect(isCurrentlyInside(usedInside)).toBe(true);
    expect(canAdmitEntry(usedInside)).toBe(false);
    expect(canAdmitExit(usedInside)).toBe(true);
    expect(entryDenialFor(usedInside).message).toBe(ENTRY_DOUBLE_DENIED_ES);
  });

  it('sin reingreso no pide marcar la salida', () => {
    expect(entryDenialFor(usedInside, false).message).toContain('no permite reingreso');
  });

  it('allows ENTRY again after EXIT (SOLD + not inside)', () => {
    expect(canAdmitEntry(soldOutside)).toBe(true);
    expect(exitDenialFor(soldOutside).message).toBe(EXIT_NOT_INSIDE_ES);
  });

  it('derives inside from legacy USED when currentlyInside was not set', () => {
    expect(isCurrentlyInside(legacyUsed)).toBe(true);
    expect(canAdmitEntry(legacyUsed)).toBe(false);
    // exit gate requires status USED + inside; flag may lag until first write
    expect(canAdmitExit({ currentlyInside: true, status: TicketStatus.USED })).toBe(true);
  });

  it('rejects ENTRY/EXIT for non-admit statuses', () => {
    expect(canAdmitEntry(refunded)).toBe(false);
    expect(canAdmitExit(refunded)).toBe(false);
    expect(entryDenialFor(refunded).reason).toContain('REFUNDED');
  });
});

describe('reingreso por evento', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { reentryAllowed } = require('./access-presence') as typeof import('./access-presence');
  it('permitido por omisión', () => {
    expect(reentryAllowed(null)).toBe(true);
    expect(reentryAllowed({ access: {} })).toBe(true);
  });
  it('la feria lo apaga con access.allowReentry=false', () => {
    expect(reentryAllowed({ access: { allowReentry: false } })).toBe(false);
  });
});
