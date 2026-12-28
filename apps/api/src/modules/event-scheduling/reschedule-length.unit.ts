import { EventStatus } from '@prisma/client';
import { EventSchedulingService } from './event-scheduling.service';

function svc(over: Record<string, unknown> = {}) {
  const event = {
    id: 'e',
    venueId: 'v',
    status: EventStatus.SCHEDULED,
    startsAt: new Date('2027-04-22T16:00:00Z'),
    endsAt: new Date('2027-05-10T08:00:00Z'),
    durationMinutes: null,
    doorsAt: null,
    salesStartAt: new Date('2027-01-15T16:00:00Z'),
    salesEndAt: null,
    rescheduledFrom: null,
    ...over,
  };
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const service = Object.create(EventSchedulingService.prototype) as EventSchedulingService;
  Object.assign(service, {
    prisma: { event: { updateMany, findFirst: async () => event } },
    audit: { log: jest.fn() },
    organizationOf: async () => 'o',
    assertEvent: async () => event,
    bookedSlots: async () => ({ events: [], blackouts: [] }),
    actorUserId: () => 'u',
  });
  return { service, updateMany };
}

describe('Cambiar la fecha de un evento', () => {
  it('una feria de 18 días sigue durando lo mismo', async () => {
    const { service, updateMany } = svc();
    await service.rescheduleEvent('o', 'u', 'e', { startsAt: '2027-05-22T16:00:00Z', reason: 'cambio' });
    expect(updateMany.mock.calls[0][0].data.endsAt.toISOString()).toBe('2027-06-09T08:00:00.000Z');
  });

  it('no deja una fecha que termine antes de que abra la venta', async () => {
    const { service, updateMany } = svc();
    await expect(
      service.rescheduleEvent('o', 'u', 'e', { startsAt: '2026-12-20T16:00:00Z', reason: 'cambio' }),
    ).rejects.toThrow('La venta abriría cuando el evento ya terminó');
    expect(updateMany).not.toHaveBeenCalled();
  });
});
