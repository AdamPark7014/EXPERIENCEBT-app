import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { buildSimpleXlsx } from './access-scan-xlsx';

const MAX_ROWS = 50_000;
const TZ = 'America/Mexico_City';

export type ScanReportDirection = 'ENTRY' | 'EXIT';
export type ScanReportFormat = 'csv' | 'xlsx';

export type ScanReportFilters = {
  organizationId: string;
  from?: Date;
  to?: Date;
  zoneId?: string;
  direction?: ScanReportDirection;
  eventId?: string;
  format: ScanReportFormat;
};

export type ScanReportRow = {
  timestamp: string;
  direction: ScanReportDirection | '';
  ticketCode: string;
  buyer: string;
  zone: string;
  device: string;
  result: 'OK' | 'DENY';
  reason: string;
  eventTitle: string;
};

const HEADERS = [
  'timestamp',
  'direction',
  'ticket_code',
  'buyer',
  'zone',
  'device',
  'result',
  'reason',
] as const;

const EXIT_DENY_RE = /not inside|valid for exit|salida|exit lost|no est[aá] dentro/i;

/** Map org / brand slug → download filename tenant segment. */
export function tenantReportSlug(orgSlug: string | null | undefined): string {
  const raw = (orgSlug ?? 'demo').trim().toLowerCase();
  if (raw === 'terror' || raw.startsWith('terror-') || raw === 'casa-del-terror') {
    return 'casa-del-terror';
  }
  if (raw === 'demo' || raw === 'experiencebt' || raw === 'platform' || raw === 'corporate') {
    return 'demo';
  }
  const safe = raw.replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
  return safe || 'demo';
}

function formatTimestamp(value: Date): string {
  return value.toLocaleString('es-MX', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

/**
 * Prefer TicketScan.direction. Legacy rows may lack direction and (wrongly) stored
 * ENTRY/EXIT in reason on success; denies keep a message in reason.
 */
export function resolveScanDirection(
  success: boolean,
  direction: ScanReportDirection | null | undefined,
  reason: string | null = null,
): ScanReportDirection | '' {
  if (direction === 'ENTRY' || direction === 'EXIT') return direction;
  if (reason === 'ENTRY' || reason === 'EXIT') return reason;
  if (success && (reason == null || reason === '')) return 'ENTRY';
  if (!success) {
    if (reason && EXIT_DENY_RE.test(reason)) return 'EXIT';
    return 'ENTRY';
  }
  return '';
}

function resolveResult(success: boolean): 'OK' | 'DENY' {
  return success ? 'OK' : 'DENY';
}

function resolveReason(success: boolean, reason: string | null): string {
  if (success) return '';
  if (!reason || reason === 'ENTRY' || reason === 'EXIT') return 'Denied';
  return reason;
}

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function toCsv(rows: ScanReportRow[]): string {
  const lines = [
    HEADERS.join(','),
    ...rows.map((r) =>
      [
        r.timestamp,
        r.direction,
        r.ticketCode,
        r.buyer,
        r.zone,
        r.device,
        r.result,
        r.reason,
      ]
        .map(csvCell)
        .join(','),
    ),
  ];
  return `\uFEFF${lines.join('\n')}`;
}

@Injectable()
export class AccessScanReportService {
  constructor(private readonly prisma: PrismaService) {}

  async getFilterOptions(organizationId: string) {
    const [events, zones, org] = await Promise.all([
      this.prisma.event.findMany({
        where: { organizationId },
        select: { id: true, title: true, startsAt: true },
        orderBy: { startsAt: 'desc' },
        take: 100,
      }),
      this.prisma.accessZone.findMany({
        where: { venue: { organizationId } },
        select: { id: true, name: true, venue: { select: { name: true } } },
        orderBy: { name: 'asc' },
        take: 200,
      }),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { slug: true, name: true },
      }),
    ]);

    return {
      organizationId,
      tenantSlug: tenantReportSlug(org?.slug),
      organizationName: org?.name ?? null,
      events: events.map((e) => ({
        id: e.id,
        title: e.title,
        startsAt: e.startsAt.toISOString(),
      })),
      zones: zones.map((z) => ({
        id: z.id,
        name: z.name,
        venueName: z.venue.name,
      })),
    };
  }

  async exportScans(filters: ScanReportFilters): Promise<{
    filename: string;
    contentType: string;
    body: Buffer;
    rowCount: number;
  }> {
    const org = await this.prisma.organization.findUnique({
      where: { id: filters.organizationId },
      select: { slug: true },
    });
    if (!org) throw new BadRequestException('Organization not found');

    const range = this.resolveRange(filters.from, filters.to);
    const rows = await this.loadRows(filters, range);
    const tenant = tenantReportSlug(org.slug);
    const stamp = range.from.toISOString().slice(0, 10);
    const base = `${tenant}-escaneos-${stamp}`;

    if (filters.format === 'xlsx') {
      const xlsx = buildSimpleXlsx(
        'Escaneos',
        [...HEADERS],
        rows.map((r) => [
          r.timestamp,
          r.direction,
          r.ticketCode,
          r.buyer,
          r.zone,
          r.device,
          r.result,
          r.reason,
        ]),
      );
      return {
        filename: `${base}.xlsx`,
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: xlsx,
        rowCount: rows.length,
      };
    }

    return {
      filename: `${base}.csv`,
      contentType: 'text/csv; charset=utf-8',
      body: Buffer.from(toCsv(rows), 'utf8'),
      rowCount: rows.length,
    };
  }

  private resolveRange(from?: Date, to?: Date): { from: Date; to: Date } {
    const end = to && !Number.isNaN(to.getTime()) ? to : new Date();
    const start =
      from && !Number.isNaN(from.getTime())
        ? from
        : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    if (start >= end) {
      throw new BadRequestException('from must be before to');
    }
    return { from: start, to: end };
  }

  private async loadRows(
    filters: ScanReportFilters,
    range: { from: Date; to: Date },
  ): Promise<ScanReportRow[]> {
    const where: Prisma.TicketScanWhereInput = {
      scannedAt: { gte: range.from, lt: range.to },
      ...(filters.zoneId ? { zoneId: filters.zoneId } : {}),
      ticket: {
        event: {
          organizationId: filters.organizationId,
          ...(filters.eventId ? { id: filters.eventId } : {}),
        },
      },
    };

    const scans = await this.prisma.ticketScan.findMany({
      where,
      select: {
        scannedAt: true,
        success: true,
        direction: true,
        reason: true,
        scannedBy: true,
        channel: true,
        zone: { select: { name: true } },
        ticket: {
          select: {
            code: true,
            buyerName: true,
            event: { select: { title: true } },
          },
        },
      },
      orderBy: { scannedAt: 'desc' },
      take: MAX_ROWS,
    });

    const userIds = [...new Set(scans.map((s) => s.scannedBy).filter(Boolean))];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, firstName: true, lastName: true, email: true },
        })
      : [];
    const userLabel = new Map(
      users.map((u) => {
        const name = `${u.firstName} ${u.lastName}`.trim();
        return [u.id, name || u.email] as const;
      }),
    );

    const mapped = scans.map((s): ScanReportRow => {
      const direction = resolveScanDirection(s.success, s.direction, s.reason);
      const device =
        userLabel.get(s.scannedBy) ||
        (s.channel ? String(s.channel) : '') ||
        s.scannedBy ||
        '';
      return {
        timestamp: formatTimestamp(s.scannedAt),
        direction,
        ticketCode: s.ticket.code,
        buyer: s.ticket.buyerName?.trim() || '',
        zone: s.zone?.name ?? '',
        device,
        result: resolveResult(s.success),
        reason: resolveReason(s.success, s.reason),
        eventTitle: s.ticket.event.title,
      };
    });

    if (!filters.direction) return mapped;
    return mapped.filter((r) => r.direction === filters.direction);
  }
}
