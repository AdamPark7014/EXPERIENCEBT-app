import {
  buildSimpleXlsx,
} from './access-scan-xlsx';
import {
  resolveScanDirection,
  tenantReportSlug,
} from './access-scan-report.service';

describe('tenantReportSlug', () => {
  it('maps terror to casa-del-terror', () => {
    expect(tenantReportSlug('terror')).toBe('casa-del-terror');
    expect(tenantReportSlug('terror-2026')).toBe('casa-del-terror');
  });

  it('maps platform brands to demo', () => {
    expect(tenantReportSlug('demo')).toBe('demo');
    expect(tenantReportSlug('experiencebt')).toBe('demo');
  });
});

describe('resolveScanDirection', () => {
  it('prefers TicketScan.direction over reason', () => {
    expect(resolveScanDirection(true, 'ENTRY', null)).toBe('ENTRY');
    expect(resolveScanDirection(true, 'EXIT', null)).toBe('EXIT');
    expect(resolveScanDirection(false, 'EXIT', 'Not inside')).toBe('EXIT');
  });

  it('falls back to legacy reason when direction is null', () => {
    expect(resolveScanDirection(true, null, 'ENTRY')).toBe('ENTRY');
    expect(resolveScanDirection(true, null, 'EXIT')).toBe('EXIT');
    expect(resolveScanDirection(true, null, null)).toBe('ENTRY');
  });

  it('infers deny direction from reason text when direction missing', () => {
    expect(resolveScanDirection(false, null, 'Already used')).toBe('ENTRY');
    expect(resolveScanDirection(false, null, 'Not inside')).toBe('EXIT');
  });
});

describe('buildSimpleXlsx', () => {
  it('emits a zip starting with PK signature', () => {
    const buf = buildSimpleXlsx('Escaneos', ['a', 'b'], [['1', '2']]);
    expect(buf.length).toBeGreaterThan(100);
    expect(buf[0]).toBe(0x50); // P
    expect(buf[1]).toBe(0x4b); // K
  });
});
