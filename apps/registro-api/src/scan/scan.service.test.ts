import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ScanService } from './scan.service';
import type { PrismaService } from '../prisma/prisma.service';

function mockPrisma(overrides: {
  findUnique?: (...args: unknown[]) => Promise<unknown>;
  findFirst?: (...args: unknown[]) => Promise<unknown>;
} = {}) {
  return {
    registration: {
      findUnique: overrides.findUnique ?? (async () => null),
      findFirst: overrides.findFirst ?? (async () => null),
      update: async () => ({}),
    },
  } as unknown as PrismaService;
}

function row(partial: Record<string, unknown>) {
  return {
    id: 'id-1',
    uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    kind: 'empresa',
    legacyNumericId: null,
    nombre: 'Ada',
    apellidoPaterno: 'Lovelace',
    confirmado: true,
    asistencias: 0,
    legacyPayload: null,
    ...partial,
  };
}

describe('ScanService.parseUuid', () => {
  const service = new ScanService(mockPrisma());

  it('extracts uuid from full validar URL', () => {
    const uuid = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    assert.equal(
      service.parseUuid(`https://example.com/validar/${uuid}`),
      uuid,
    );
  });

  it('extracts uuid from path without scheme', () => {
    const uuid = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    assert.equal(service.parseUuid(`/validar/${uuid}`), uuid);
  });

  it('returns bare uuid as-is', () => {
    const uuid = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    assert.equal(service.parseUuid(`  ${uuid}  `), uuid);
  });
});

describe('ScanService.parseLegacy', () => {
  const service = new ScanService(mockPrisma());

  it('parses EMPRESARIO-{id} as empresa', () => {
    assert.deepEqual(service.parseLegacy('EMPRESARIO-123'), {
      legacyNumericId: 123,
      kind: 'empresa',
    });
  });

  it('parses ELISA_CARRILLO-{id} as elisa (keeps underscore tag)', () => {
    assert.deepEqual(service.parseLegacy('ELISA_CARRILLO-5'), {
      legacyNumericId: 5,
      kind: 'elisa',
    });
  });

  it('parses bare digits without kind', () => {
    assert.deepEqual(service.parseLegacy('42'), {
      legacyNumericId: 42,
    });
  });

  it('returns null for empty / non-legacy codes', () => {
    assert.equal(service.parseLegacy(''), null);
    assert.equal(service.parseLegacy('not-a-legacy'), null);
  });
});

describe('ScanService.findRegistration', () => {
  it('looks up by uuid from URL first', async () => {
    const uuid = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    const expected = row({ uuid, kind: 'estudiante' });
    const calls: unknown[] = [];
    const service = new ScanService(
      mockPrisma({
        findUnique: async (args) => {
          calls.push(['findUnique', args]);
          return expected;
        },
        findFirst: async () => {
          assert.fail('should not fall through to legacy when uuid hits');
        },
      }),
    );

    const found = await service.findRegistration(
      `https://events.example/validar/${uuid}`,
    );
    assert.equal(found, expected);
    assert.deepEqual(calls[0], [
      'findUnique',
      { where: { uuid } },
    ]);
  });

  it('looks up EMPRESARIO-123 by legacyNumericId + kind empresa', async () => {
    const expected = row({ kind: 'empresa', legacyNumericId: 123 });
    const calls: unknown[] = [];
    const service = new ScanService(
      mockPrisma({
        findUnique: async () => null,
        findFirst: async (args) => {
          calls.push(args);
          return expected;
        },
      }),
    );

    const found = await service.findRegistration('EMPRESARIO-123');
    assert.equal(found, expected);
    assert.deepEqual(calls[0], {
      where: { legacyNumericId: 123, kind: 'empresa' },
    });
  });

  it('looks up ELISA_CARRILLO-5 by legacyNumericId + kind elisa', async () => {
    const expected = row({ kind: 'elisa', legacyNumericId: 5 });
    const calls: unknown[] = [];
    const service = new ScanService(
      mockPrisma({
        findUnique: async () => null,
        findFirst: async (args) => {
          calls.push(args);
          return expected;
        },
      }),
    );

    const found = await service.findRegistration('ELISA_CARRILLO-5');
    assert.equal(found, expected);
    assert.deepEqual(calls[0], {
      where: { legacyNumericId: 5, kind: 'elisa' },
    });
  });

  it('tries kind order empresa → elisa → estudiante for bare digits', async () => {
    const expected = row({ kind: 'elisa', legacyNumericId: 7 });
    const kindsTried: string[] = [];
    const service = new ScanService(
      mockPrisma({
        findUnique: async () => null,
        findFirst: async (args) => {
          const where = (args as { where: { kind: string } }).where;
          kindsTried.push(where.kind);
          if (where.kind === 'elisa') return expected;
          return null;
        },
      }),
    );

    const found = await service.findRegistration('7');
    assert.equal(found, expected);
    assert.deepEqual(kindsTried, ['empresa', 'elisa']);
  });
});

describe('ScanService.scan filtro + boletos', () => {
  it('denies when door filtro does not match kind', async () => {
    const expected = row({ kind: 'empresa', confirmado: true });
    const service = new ScanService(
      mockPrisma({
        findUnique: async () => expected,
      }),
    );
    const result = await service.scan(expected.uuid as string, 'entrada', 'ALUMNO');
    assert.equal(result.ok, false);
    assert.equal(result.message, 'Acceso denegado');
  });

  it('allows second entrada when legacyPayload.boletos is 2', async () => {
    const updates: unknown[] = [];
    const expected = row({
      kind: 'elisa',
      confirmado: true,
      asistencias: 1,
      legacyPayload: { boletos: 2 },
    });
    const service = new ScanService({
      registration: {
        findUnique: async () => expected,
        findFirst: async () => null,
        update: async (args: unknown) => {
          updates.push(args);
          return {};
        },
      },
    } as unknown as PrismaService);

    const result = await service.scan(expected.uuid as string, 'entrada', 'TODOS');
    assert.equal(result.ok, true);
    assert.equal(result.message, 'Entrada registrada');
    assert.equal(updates.length, 1);
  });
});
