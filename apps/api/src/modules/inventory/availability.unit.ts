import { firstValueFrom } from 'rxjs';
import { InventoryService } from './inventory.service';

describe('disponibilidad de un evento', () => {
  it('manda uno por uno solo los asientos; la admisión general va contada por estado', async () => {
    const seat = { id: 't1', seatId: 's1', status: 'AVAILABLE' };
    const prisma = {
      ticket: {
        findMany: jest.fn().mockResolvedValue([seat]),
        groupBy: jest.fn().mockResolvedValue([{ status: 'AVAILABLE', _count: { _all: 20_000 } }]),
      },
      seatHold: { count: jest.fn().mockResolvedValue(4) },
    };
    const service = new InventoryService(prisma as never, ...([{}, {}, {}, {}, {}, {}] as [never, never, never, never, never, never]));
    jest.spyOn(service as never, 'requireEvent' as never).mockResolvedValue({ id: 'e1' } as never);
    jest.spyOn(service as never, 'expireStaleHolds' as never).mockResolvedValue(undefined as never);

    await expect(service.getAvailability('e1')).resolves.toEqual({
      tickets: [seat],
      activeHolds: 4,
      statusCounts: { AVAILABLE: 20_000 },
    });
    expect(prisma.ticket.findMany.mock.calls[0][0].where).toEqual({ eventId: 'e1', seatId: { not: null } });
  });

  it('quienes miran el mismo evento comparten la consulta', async () => {
    const service = new InventoryService(...([{}, {}, {}, {}, {}, {}, {}] as [never, never, never, never, never, never, never]));
    const read = jest.spyOn(service, 'getAvailability').mockResolvedValue({ tickets: [], activeHolds: 0, statusCounts: {} });
    jest.useFakeTimers();
    const both = Promise.all([1, 2].map(() => firstValueFrom(service.streamAvailability('e1'))));
    await jest.advanceTimersByTimeAsync(3_000);
    jest.useRealTimers();
    await both;
    expect(read).toHaveBeenCalledTimes(1);
  });
});
