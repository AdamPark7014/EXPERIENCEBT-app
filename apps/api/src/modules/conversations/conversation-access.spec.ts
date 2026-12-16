import {
  DEFAULT_THREADS,
  LANES,
  audienceLabel,
  canCreateTopic,
  canReadMessage,
  canReadThread,
  canWriteInternalNote,
  canWriteThread,
  cleanBody,
  cleanTitle,
  levelOf,
  visibleLanes,
  type Level,
  type ThreadFact,
  type Viewer,
} from './conversation-access';

const ORG = 'org_cliente';
const v = (role: string, userId = 'u1', organizationId: string | null = ORG): Viewer => ({ role, userId, organizationId });
const t = (patch: Partial<ThreadFact>): ThreadFact => ({ lane: 'TABLE', kind: 'TOPIC', ...patch });

describe('conversation-access', () => {
  describe('levelOf', () => {
    it('SUPER_ADMIN es ExperienceBT en cualquier evento', () => {
      expect(levelOf(v('SUPER_ADMIN', 'u', null), ORG)).toBe('ebt');
    });
    it('cada rol del cliente cae en su nivel', () => {
      expect(levelOf(v('ADMIN'), ORG)).toBe('direccion');
      expect(levelOf(v('PROMOTER'), ORG)).toBe('direccion');
      expect(levelOf(v('VENUE_MANAGER'), ORG)).toBe('supervision');
      expect(levelOf(v('TAQUILLA'), ORG)).toBe('campo');
      expect(levelOf(v('SCANNER'), ORG)).toBe('campo');
    });
    it('otra organización, sin organización o comprador no entran', () => {
      expect(levelOf(v('ADMIN', 'u', 'org_otra'), ORG)).toBe('ninguno');
      expect(levelOf(v('PROMOTER', 'u', null), ORG)).toBe('ninguno');
      expect(levelOf(v('CUSTOMER'), ORG)).toBe('ninguno');
      expect(levelOf(v('ARTIST'), ORG)).toBe('ninguno');
    });
  });

  describe('carriles', () => {
    it('cada nivel ve solo sus carriles', () => {
      expect(visibleLanes('ebt')).toEqual([...LANES]);
      expect(visibleLanes('direccion')).toEqual(['TABLE', 'PUBLIC']);
      expect(visibleLanes('supervision')).toEqual(['FIELD']);
      expect(visibleLanes('campo')).toEqual(['FIELD']);
      expect(visibleLanes('ninguno')).toEqual([]);
    });
    it('el carril interno es solo de ExperienceBT', () => {
      const internal = t({ lane: 'INTERNAL' });
      const levels: Level[] = ['direccion', 'supervision', 'campo', 'ninguno'];
      for (const level of levels) expect(canReadThread(level, v('X'), internal)).toBe(false);
      expect(canReadThread('ebt', v('SUPER_ADMIN'), internal)).toBe(true);
    });
    it('la dirección del cliente no lee los hilos privados de las estaciones', () => {
      expect(canReadThread('direccion', v('PROMOTER'), t({ lane: 'FIELD', kind: 'STATION', stationUserId: 'taq' }))).toBe(false);
      expect(canReadThread('direccion', v('PROMOTER'), t({ lane: 'FIELD', kind: 'BROADCAST' }))).toBe(false);
    });
    it('supervisión no lee la mesa del evento', () => {
      expect(canReadThread('supervision', v('VENUE_MANAGER'), t({ lane: 'TABLE' }))).toBe(false);
    });
  });

  describe('personal de campo', () => {
    const mine = t({ lane: 'FIELD', kind: 'STATION', stationUserId: 'taq1' });
    const other = t({ lane: 'FIELD', kind: 'STATION', stationUserId: 'taq2' });
    const news = t({ lane: 'FIELD', kind: 'BROADCAST' });
    const me = v('TAQUILLA', 'taq1');

    it('lee y escribe solo en su estación', () => {
      expect(canReadThread('campo', me, mine)).toBe(true);
      expect(canWriteThread('campo', me, mine)).toBe(true);
      expect(canReadThread('campo', me, other)).toBe(false);
      expect(canWriteThread('campo', me, other)).toBe(false);
    });
    it('lee los avisos pero no los escribe', () => {
      expect(canReadThread('campo', me, news)).toBe(true);
      expect(canWriteThread('campo', me, news)).toBe(false);
      expect(canWriteThread('supervision', v('VENUE_MANAGER'), news)).toBe(true);
      expect(canWriteThread('ebt', v('SUPER_ADMIN'), news)).toBe(true);
    });
    it('un hilo de estación sin dueño no se abre a nadie de campo', () => {
      expect(canReadThread('campo', me, t({ lane: 'FIELD', kind: 'STATION', stationUserId: null }))).toBe(false);
    });
  });

  it('un hilo cerrado se lee pero no admite mensajes', () => {
    const closed = t({ closedAt: new Date('2026-12-16T00:00:00Z') });
    expect(canReadThread('direccion', v('PROMOTER'), closed)).toBe(true);
    expect(canWriteThread('direccion', v('PROMOTER'), closed)).toBe(false);
  });

  it('las notas internas solo las ve y las escribe ExperienceBT', () => {
    expect(canReadMessage('ebt', { internalNote: true })).toBe(true);
    expect(canReadMessage('direccion', { internalNote: true })).toBe(false);
    expect(canReadMessage('supervision', { internalNote: true })).toBe(false);
    expect(canReadMessage('campo', { internalNote: false })).toBe(true);
    expect(canWriteInternalNote('ebt')).toBe(true);
    expect(canWriteInternalNote('direccion')).toBe(false);
  });

  it('solo se abren temas en el carril interno y en la mesa, por quien corresponde', () => {
    expect(canCreateTopic('ebt', 'INTERNAL')).toBe(true);
    expect(canCreateTopic('direccion', 'INTERNAL')).toBe(false);
    expect(canCreateTopic('direccion', 'TABLE')).toBe(true);
    expect(canCreateTopic('supervision', 'FIELD')).toBe(false);
    expect(canCreateTopic('ebt', 'FIELD')).toBe(false);
    expect(canCreateTopic('ebt', 'PUBLIC')).toBe(false);
  });

  it('cada hilo dice quién lo lee', () => {
    expect(audienceLabel(t({ lane: 'INTERNAL' }))).toBe('Solo ExperienceBT');
    expect(audienceLabel(t({ lane: 'FIELD', kind: 'STATION' }), 'Taquilla 2')).toBe('Lo ven: Taquilla 2, supervisión y ExperienceBT');
    expect(audienceLabel(t({ lane: 'FIELD', kind: 'STATION' }), '  ')).toContain('la estación');
    expect(audienceLabel(t({ lane: 'FIELD', kind: 'BROADCAST' }))).toContain('todo el campo');
  });

  it('la conversación nace con hilos en interno, mesa y campo', () => {
    expect(DEFAULT_THREADS.map((d) => d.lane)).toEqual(['INTERNAL', 'TABLE', 'TABLE', 'FIELD']);
    expect(DEFAULT_THREADS.filter((d) => d.kind === 'BROADCAST')).toHaveLength(1);
  });

  it('limpia mensajes y títulos', () => {
    expect(cleanBody('  hola\r\nmundo  ')).toBe('hola\nmundo');
    expect(cleanBody('   ')).toBeNull();
    expect(cleanBody(42)).toBeNull();
    expect(cleanBody('a'.repeat(5000))).toHaveLength(4000);
    expect(cleanBody('a\u0000b')).toBe('ab');
    expect(cleanTitle('  Pagos   y  cortes ')).toBe('Pagos y cortes');
    expect(cleanTitle('a')).toBeNull();
    expect(cleanTitle('x'.repeat(300))).toHaveLength(120);
  });
});
