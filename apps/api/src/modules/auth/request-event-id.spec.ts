import { pickEventId, pickEventIdFromHeaders, resolveRequestEventId } from './request-event-id';

describe('request-event-id', () => {
  it('pickEventId lee eventId y event_id, trimea, ignora vacios', () => {
    expect(pickEventId({ eventId: '  evt-1  ' })).toBe('evt-1');
    expect(pickEventId({ event_id: 'evt-2' })).toBe('evt-2');
    expect(pickEventId({ eventId: '   ' })).toBeNull();
    expect(pickEventId({ eventId: 12 as unknown as string })).toBeNull();
    expect(pickEventId(undefined)).toBeNull();
  });

  it('pickEventIdFromHeaders lee x-event-id / X-Event-Id', () => {
    expect(pickEventIdFromHeaders({ 'x-event-id': '  evt-h  ' })).toBe('evt-h');
    expect(pickEventIdFromHeaders({ 'X-Event-Id': 'evt-H' })).toBe('evt-H');
    expect(pickEventIdFromHeaders({ 'X-EVENT-ID': 'evt-ci' })).toBe('evt-ci');
    expect(pickEventIdFromHeaders({ 'x-event-id': ['evt-arr', 'other'] })).toBe('evt-arr');
    expect(pickEventIdFromHeaders({ 'x-event-id': '   ' })).toBeNull();
    expect(pickEventIdFromHeaders(undefined)).toBeNull();
  });

  it('resolveRequestEventId prioriza params → query → header → body', () => {
    expect(
      resolveRequestEventId({
        params: { eventId: 'from-params' },
        query: { eventId: 'from-query' },
        headers: { 'x-event-id': 'from-header' },
        body: { eventId: 'from-body' },
      }),
    ).toBe('from-params');

    expect(
      resolveRequestEventId({
        params: {},
        query: { event_id: 'from-query' },
        headers: { 'x-event-id': 'from-header' },
        body: { eventId: 'from-body' },
      }),
    ).toBe('from-query');

    expect(
      resolveRequestEventId({
        headers: { 'X-Event-Id': 'from-header' },
        body: { eventId: 'from-body' },
      }),
    ).toBe('from-header');

    expect(
      resolveRequestEventId({
        body: { event_id: 'from-body' },
      }),
    ).toBe('from-body');

    expect(resolveRequestEventId({})).toBeNull();
  });
});
