import { pickEventId, resolveRequestEventId } from './request-event-id';

describe('request-event-id', () => {
  it('pickEventId lee eventId y event_id, trimea, ignora vacios', () => {
    expect(pickEventId({ eventId: '  evt-1  ' })).toBe('evt-1');
    expect(pickEventId({ event_id: 'evt-2' })).toBe('evt-2');
    expect(pickEventId({ eventId: '   ' })).toBeNull();
    expect(pickEventId({ eventId: 12 as unknown as string })).toBeNull();
    expect(pickEventId(undefined)).toBeNull();
  });

  it('resolveRequestEventId prioriza params → query → body', () => {
    expect(
      resolveRequestEventId({
        params: { eventId: 'from-params' },
        query: { eventId: 'from-query' },
        body: { eventId: 'from-body' },
      }),
    ).toBe('from-params');

    expect(
      resolveRequestEventId({
        params: {},
        query: { event_id: 'from-query' },
        body: { eventId: 'from-body' },
      }),
    ).toBe('from-query');

    expect(
      resolveRequestEventId({
        body: { event_id: 'from-body' },
      }),
    ).toBe('from-body');

    expect(resolveRequestEventId({})).toBeNull();
  });
});
