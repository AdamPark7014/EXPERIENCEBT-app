import { TicketPdfService } from './ticket-pdf.service';

describe('Horario en el PDF de boletos', () => {
  const pdf = new TicketPdfService({ get: () => undefined } as never);
  const start = '2027-01-15T16:00:00Z';

  it('dice la hora del evento aunque el servidor corra en UTC', () => {
    expect(pdf.formatSlot(start)).toContain('10:00');
    expect(pdf.formatSlot(start, null, null, 'America/Tijuana')).toContain('08:00');
  });

  it('una función de noche conserva su día', () => {
    expect(pdf.formatSlot('2027-01-16T03:00:00Z')).toMatch(/15.*ene.*09:00/);
  });
});
