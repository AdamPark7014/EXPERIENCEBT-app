import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SalesChannel, ScanDirection, TicketStatus, TransferStatus, UserRole } from '@prisma/client';
import { buildTicketQr, verifyTicketQr, verifyTicketSignature } from '@boletera/crypto';
import { ticketQrKey } from './ticket-qr-key';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { requireJwtSecret } from '../auth/jwt-secret';
import {
  canAdmitEntry,
  canAdmitExit,
  ENTRY_REFUND_PENDING_ES,
  entryDenialFor,
  entryOpensAt,
  exitDenialFor,
  REENTRY_DISABLED_ES,
  reentryAllowed,
  type ScanDirection as GateDirection,
  tooEarlyMessage,
} from './access-presence';
import { fullRefundPending } from '../../common/refund-policy';
import { markEmailDeliveryBlockedAfterEntry } from './email-delivery-block';
import { LATER_MOVEMENT_ES, offlineReadAt, offlineScanNote } from './offline-scan';

const SCAN_ACTION = 'ticket.scan';
const SCAN_DENIED_ACTION = 'ticket.scan.denied';
const QR_ISSUED_ACTION = 'ticket.qr.issued';

/** Roles allowed to mint an entry QR for a ticket they do not personally hold (internal ops). */
const VENUE_STAFF_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.SCANNER,
  UserRole.TAQUILLA,
  UserRole.VENUE_MANAGER,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN,
]);

export interface ScanTicketCommand {
  ticketCode?: string;
  qrPayload?: string;
  zoneId?: string;
  /** Station label supplied by the client; never used as an identity. */
  station?: string;
  /** ENTRY admits (outside→inside). EXIT checks out so the same QR can re-enter. */
  direction?: GateDirection;
  channel: SalesChannel;
  scannedByUserId: string;
  /** Optional client RTT if already known (rare); normally PATCHed after the response. */
  clientLatencyMs?: number;
  idempotencyKey?: string;
  /** Solo en envíos de la cola: hora (ISO) en que el escáner leyó el boleto sin conexión. */
  offlineScannedAt?: string;
  /** La fija `scanTicket` cuando la firma del QR comprueba esa hora; el cliente nunca la manda. */
  provenReadAt?: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface ScanTicketResult {
  success: true;
  direction: GateDirection;
  /** TicketScan row id — scanners PATCH client latency onto this. Absent on idempotent replay. */
  scanId?: string;
  ticket: {
    code: string;
    section: string | null;
    row: string | null;
    seatNumber: string | null;
    eventTitle: string;
  };
  /** True when an idempotency key replayed an admission that was already granted. */
  replayed?: boolean;
  /** Server processing time for this decision, ms. */
  serverMs?: number;
}

export interface QrActor {
  userId: string;
  role: UserRole;
}

/** Scanner zone picker payload (compatible with AccessZones listForEvent). */
export type EventAccessZonesPayload = {
  eventId: string;
  eventTitle: string;
  venueId: string;
  venueName: string;
  zones: Array<{
    id: string;
    venueId: string;
    name: string;
    slug: string;
    capacity: number | null;
    restricted: boolean;
    createdAt: Date;
  }>;
};

const ticketSelection = {
  id: true,
  code: true,
  status: true,
  currentlyInside: true,
  eventId: true,
  section: true,
  row: true,
  seatNumber: true,
  offerId: true,
  offer: {
    select: {
      name: true,
      accessZones: { where: { restricted: true }, select: { id: true, name: true, gateLabels: true }, orderBy: { name: 'asc' } },
    },
  },
  event: {
    select: { id: true, title: true, organizationId: true, venueId: true, startsAt: true, doorsAt: true },
  },
  orderItem: {
    select: {
      order: {
        select: {
          channel: true,
          posOps: true,
          createdAt: true,
          totalAmount: true,
          fees: true,
          refunds: { select: { amount: true, status: true, reason: true } },
        },
      },
    },
  },
} satisfies Prisma.TicketSelect;

/**
 * Adam, 19-12-2026: los boletos vendidos en línea entran solo con el QR dinámico.
 * El código fijo sigue valiendo para papel: ventas de taquilla, cortesías del
 * panel y compras en línea que se recogieron impresas en taquilla.
 */
export function staticCodeAllowed(ticket: {
  orderItem?: { order?: { channel: SalesChannel; posOps: Prisma.JsonValue } | null } | null;
}): boolean {
  const order = ticket.orderItem?.order;
  if (!order) return true;
  if (order.channel === SalesChannel.TAQUILLA || order.channel === SalesChannel.ADMIN) return true;
  const ops = order.posOps;
  return Boolean(ops && typeof ops === 'object' && !Array.isArray(ops) && (ops as Record<string, unknown>).pickedUpAt);
}

type ScannableTicket = Prisma.TicketGetPayload<{ select: typeof ticketSelection }>;

interface QrEnvelope {
  ticketId: string;
  eventId: string;
  signature: string;
}

@Injectable()
export class AccessService {
  private readonly logger = new Logger(AccessService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tenant: TenantContextService,
  ) {}

  /** Access zones for venues owned by the caller org. */
  async listZones(organizationId?: string) {
    const orgId = this.tenant.resolveOrganization(organizationId);
    const zones = await this.prisma.accessZone.findMany({
      where: { venue: { organizationId: orgId } },
      orderBy: [{ venue: { name: 'asc' } }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        capacity: true,
        createdAt: true,
        venue: { select: { id: true, name: true, slug: true } },
        _count: { select: { scans: true } },
      },
    });
    return {
      organizationId: orgId,
      zones: zones.map((z) => ({
        id: z.id,
        name: z.name,
        slug: z.slug,
        capacity: z.capacity,
        createdAt: z.createdAt.toISOString(),
        venueId: z.venue.id,
        venueName: z.venue.name,
        venueSlug: z.venue.slug,
        scanCount: z._count.scans,
      })),
    };
  }

  async createZone(
    input: { venueId: string; name: string; slug?: string; capacity?: number },
    organizationId?: string,
  ) {
    const orgId = this.tenant.resolveOrganization(organizationId);
    const venue = await this.prisma.venue.findFirst({
      where: { id: input.venueId, organizationId: orgId },
      select: { id: true, name: true, slug: true },
    });
    if (!venue) throw new NotFoundException('Venue not found for this organization');

    const slug =
      (input.slug?.trim() ||
        input.name
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 80)) || `zona-${Date.now().toString(36)}`;

    try {
      const zone = await this.prisma.accessZone.create({
        data: {
          venueId: venue.id,
          name: input.name.trim(),
          slug,
          capacity: input.capacity != null && Number.isFinite(input.capacity) ? Math.max(0, Math.floor(input.capacity)) : null,
        },
        select: {
          id: true,
          name: true,
          slug: true,
          capacity: true,
          createdAt: true,
          venueId: true,
        },
      });
      await this.audit.log({
        action: 'access.zone.create',
        entityType: 'AccessZone',
        entityId: zone.id,
        organizationId: orgId,
        userId: this.tenant.current().userId,
        metadata: { venueId: venue.id, slug: zone.slug },
      });
      return {
        id: zone.id,
        name: zone.name,
        slug: zone.slug,
        capacity: zone.capacity,
        createdAt: zone.createdAt.toISOString(),
        venueId: zone.venueId,
        venueName: venue.name,
        venueSlug: venue.slug,
        scanCount: 0,
      };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new BadRequestException('Ya existe una zona con ese slug en el venue');
      }
      throw err;
    }
  }

  /** Recent TicketScan rows for the validation log. */
  async listScans(options: { eventId?: string; limit?: number; organizationId?: string }) {
    // El equipo de ExperienceBT entra al evento sin nombrar cliente: el evento dice de quién es.
    let requested = options.organizationId;
    if (!requested && options.eventId && this.tenant.current().privileged) {
      const event = await this.prisma.event.findUnique({
        where: { id: options.eventId },
        select: { organizationId: true },
      });
      requested = event?.organizationId ?? undefined;
    }
    const orgId = this.tenant.resolveOrganization(requested);
    const take = Math.min(200, Math.max(1, options.limit ?? 50));
    const scans = await this.prisma.ticketScan.findMany({
      where: {
        ticket: {
          event: {
            organizationId: orgId,
            ...(options.eventId ? { id: options.eventId } : {}),
          },
        },
      },
      orderBy: { scannedAt: 'desc' },
      take,
      select: {
        id: true,
        success: true,
        direction: true,
        reason: true,
        scannedBy: true,
        channel: true,
        scannedAt: true,
        zone: { select: { id: true, name: true, slug: true } },
        ticket: {
          select: {
            code: true,
            event: { select: { id: true, title: true } },
          },
        },
      },
    });

    // `scannedBy` guarda el id de la cuenta: quien lee la lista necesita el nombre.
    const userIds = [...new Set(scans.map((s) => s.scannedBy).filter(Boolean))];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const names = new Map(users.map((u) => [u.id, `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim()]));

    return {
      organizationId: orgId,
      scans: scans.map((s) => {
        const direction =
          s.direction === 'ENTRY' || s.direction === 'EXIT'
            ? s.direction
            : s.reason === 'ENTRY' || s.reason === 'EXIT'
              ? s.reason
              : null;
        return {
          id: s.id,
          success: s.success,
          direction,
          reason: s.reason,
          scannedBy: s.scannedBy,
          scannedByName: names.get(s.scannedBy) || null,
          channel: s.channel,
          scannedAt: s.scannedAt.toISOString(),
          zoneId: s.zone?.id ?? null,
          zoneName: s.zone?.name ?? null,
          ticketCode: s.ticket.code,
          eventId: s.ticket.event.id,
          eventTitle: s.ticket.event.title,
        };
      }),
    };
  }

  /**
   * POS terminals (real) + note that browser/Zebra scanner stations are
   * local-only until a ScannerDevice model exists.
   */
  async listDevices(organizationId?: string) {
    const orgId = this.tenant.resolveOrganization(organizationId);
    const terminals = await this.prisma.posTerminal.findMany({
      where: { organizationId: orgId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        name: true,
        locationName: true,
        status: true,
        offlineMode: true,
        lastSyncAt: true,
        updatedAt: true,
        createdAt: true,
      },
    });
    return {
      organizationId: orgId,
      devices: terminals.map((t) => ({
        id: t.id,
        kind: 'pos_terminal' as const,
        name: t.name,
        locationName: t.locationName,
        status: t.status,
        offlineMode: t.offlineMode,
        lastHeartbeatAt: (t.lastSyncAt ?? t.updatedAt).toISOString(),
        createdAt: t.createdAt.toISOString(),
      })),
      /** Honest stub: no ScannerDevice table yet — stations live in browser localStorage. */
      scannerStationsSupported: false,
      note:
        'Las estaciones del escáner web (nombre de puerta) viven en el navegador. No hay modelo ScannerDevice; solo PosTerminal de taquilla aparece aquí.',
    };
  }

  async scanTicket(input: ScanTicketCommand): Promise<ScanTicketResult> {
    let command: ScanTicketCommand = { ...input, provenReadAt: undefined };
    const startedAt = Date.now();
    const direction: GateDirection = command.direction === 'EXIT' ? 'EXIT' : 'ENTRY';
    const envelope = command.qrPayload ? this.parseQrPayload(command.qrPayload) : undefined;
    if (!envelope && !command.ticketCode) {
      throw new BadRequestException('Se requiere ticketCode o qrPayload');
    }

    const ticket = await this.findScannableTicket(envelope?.ticketId, command.ticketCode);
    if (!ticket) {
      await this.auditDenial(command, undefined, undefined, 'Ticket not found', direction);
      throw new NotFoundException('Boleto no encontrado');
    }
    this.tenant.assertOrganization(ticket.event.organizationId);
    await this.assertGateEvent(ticket, command, direction);

    if (envelope) {
      command = { ...command, provenReadAt: await this.verifyQrEnvelope(envelope, ticket, command, direction) };
    } else if (direction === 'ENTRY' && !staticCodeAllowed(ticket)) {
      const reason = 'Compra en línea: solo QR dinámico';
      await this.recordScan(ticket.id, command, undefined, false, direction, reason);
      await this.auditDenial(command, ticket.id, ticket.event.organizationId, reason, direction);
      throw new ForbiddenException(
        'Este boleto se compró en línea: muestra el QR que cambia desde «Ver mis boletos», o recógelo impreso en taquilla.',
      );
    }
    const zone = await this.resolveZone(ticket, command.zoneId);
    const zoneId = zone?.id;
    await this.assertZoneRequired(ticket, command, zoneId, direction, startedAt);

    if (command.idempotencyKey) {
      const alreadyHandled = await this.hasAdmissionWithKey(ticket.id, command.idempotencyKey);
      if (alreadyHandled) return { ...this.buildResult(ticket, direction), replayed: true };
    }

    // Una lectura vieja no puede deshacer lo que la puerta registró después de ella.
    if (command.provenReadAt && (await this.hasLaterMovement(ticket.id, command.provenReadAt))) {
      await this.rejectScan(ticket, command, zoneId, direction, 'Later movement recorded', LATER_MOVEMENT_ES, startedAt);
    }

    // Solo al entrar: a nadie se le impide salir por la puerta que tenga más cerca.
    if (direction === 'ENTRY' && zone?.restricted && !ticket.offer.accessZones.some((z) => z.id === zone.id)) {
      await this.rejectScan(
        ticket, command, zoneId, direction, 'Ticket type not admitted in zone', wrongZoneMessage(ticket, zone.name), startedAt,
      );
    }

    if (direction === 'EXIT') {
      return this.checkoutTicket(ticket, command, zoneId, startedAt);
    }
    return this.admitTicket(ticket, command, zoneId, startedAt);
  }

  /** Puerta limitada a ciertos eventos: un boleto de otro evento no entra, y el intento queda registrado. */
  private async assertGateEvent(
    ticket: { id: string; eventId: string; event: { organizationId: string } },
    command: ScanTicketCommand,
    direction: GateDirection,
  ): Promise<void> {
    const allowed = this.tenant.allowedEventIds();
    if (!allowed || allowed.includes(ticket.eventId)) return;
    const reason = 'Boleto de otro evento';
    await this.auditDenial(command, ticket.id, ticket.event.organizationId, reason, direction);
    throw new ForbiddenException('Este boleto es de otro evento, no del que tienes asignado.');
  }

  /**
   * Attach measured client RTT after the scanner receives the scan response.
   * Ops roles only (controller); must be the same operator who recorded the scan.
   */
  async reportClientLatency(
    scanId: string,
    scannedByUserId: string,
    clientLatencyMs: number,
  ): Promise<{ ok: true; scanId: string }> {
    const ms = Math.round(clientLatencyMs);
    if (!Number.isFinite(ms) || ms < 0 || ms > 120_000) {
      throw new BadRequestException('clientLatencyMs out of range');
    }

    const updated = await this.prisma.ticketScan.updateMany({
      where: {
        id: scanId,
        scannedBy: scannedByUserId,
        clientLatencyMs: null,
      },
      data: { clientLatencyMs: ms },
    });
    if (updated.count === 0) {
      const existing = await this.prisma.ticketScan.findFirst({
        where: { id: scanId, scannedBy: scannedByUserId },
        select: { id: true, clientLatencyMs: true },
      });
      if (!existing) throw new NotFoundException('Scan not found');
      return { ok: true, scanId };
    }
    return { ok: true, scanId };
  }

  /**
   * Gate ENTRY: only if never entered or last successful scan was EXIT
   * (`currentlyInside` false / SOLD). Sets USED + currentlyInside.
   * Capacity + ticket flip + TicketScan run in one transaction (zone row locked)
   * to close the TOCTOU between occupancy read and admission.
   */
  private async admitTicket(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
    startedAt: number,
  ): Promise<ScanTicketResult> {
    if (!canAdmitEntry(ticket)) {
      const denial = entryDenialFor(ticket, await this.allowsReentry(ticket.eventId));
      await this.rejectScan(ticket, command, zoneId, 'ENTRY', denial.reason, denial.message, startedAt);
    }

    // Una lectura de práctica meses antes gastaba el boleto, y donde no hay reingreso ya no volvía a entrar.
    const opensAt = entryOpensAt(ticket.event);
    if (opensAt && (command.provenReadAt ?? new Date()) < opensAt) {
      await this.rejectScan(ticket, command, zoneId, 'ENTRY', 'Too early', tooEarlyMessage(ticket.event), startedAt);
    }

    // CentumPay devuelve a mano en su portal: entre pedir la devolución y hacerla, el mismo boleto entraba y se devolvía.
    const order = ticket.orderItem?.order;
    if (order?.refunds?.length && fullRefundPending(order)) {
      await this.rejectScan(ticket, command, zoneId, 'ENTRY', 'Refund pending', ENTRY_REFUND_PENDING_ES, startedAt);
    }

    if (await this.reentryBlocked(ticket.id, ticket.eventId, order?.createdAt)) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        'ENTRY',
        'Re-entry disabled for event',
        REENTRY_DISABLED_ES,
        startedAt,
      );
    }

    type AdmitOutcome =
      | { ok: true; scanId: string; serverMs: number }
      | { ok: false; kind: 'capacity'; occupancy: number; capacity: number }
      | { ok: false; kind: 'race' };

    const outcome = await this.prisma.$transaction(async (tx): Promise<AdmitOutcome> => {
      if (zoneId) {
        const locked = await tx.$queryRaw<
          Array<{ id: string; capacity: number | null; name: string }>
        >`
          SELECT id, capacity, name
          FROM "AccessZone"
          WHERE id = ${zoneId}
          FOR UPDATE
        `;
        const zone = locked[0];
        if (zone?.capacity != null) {
          const [entries, exits] = await Promise.all([
            tx.ticketScan.count({ where: successfulEntryWhere(zone.id) }),
            tx.ticketScan.count({ where: successfulExitWhere(zone.id) }),
          ]);
          const occupancy = Math.max(0, entries - exits);
          if (occupancy >= zone.capacity) {
            return {
              ok: false,
              kind: 'capacity',
              occupancy,
              capacity: zone.capacity,
            };
          }
        }
      }

      const admittedAt = command.provenReadAt ?? new Date();
      const admission = await tx.ticket.updateMany({
        where: { id: ticket.id, currentlyInside: false, status: TicketStatus.SOLD },
        data: {
          currentlyInside: true,
          status: TicketStatus.USED,
          usedAt: admittedAt,
          checkedInAt: admittedAt,
          // Sticky: EXIT must never clear this (see markEmailDeliveryBlockedAfterEntry).
          emailDeliveryBlocked: true,
        },
      });
      if (admission.count === 0) {
        return { ok: false, kind: 'race' };
      }

      const serverMs = Math.max(0, Math.round(Date.now() - startedAt));
      const clientLatencyMs = normalizeClientLatencyMs(command.clientLatencyMs);
      const row = await tx.ticketScan.create({
        data: {
          ticketId: ticket.id,
          zoneId,
          scannedBy: command.scannedByUserId,
          channel: command.channel,
          direction: ScanDirection.ENTRY,
          success: true,
          reason: this.offlineNote(command),
          serverMs,
          ...(command.provenReadAt ? { scannedAt: command.provenReadAt } : {}),
          ...(clientLatencyMs !== undefined ? { clientLatencyMs } : {}),
          ...(command.idempotencyKey ? { idempotencyKey: command.idempotencyKey } : {}),
        },
        select: { id: true },
      });
      return { ok: true, scanId: row.id, serverMs };
    });

    if (!outcome.ok) {
      // Sin strictNullChecks TypeScript no estrecha la unión por `ok`; se nombra el caso a mano.
      const failed = outcome as Extract<AdmitOutcome, { ok: false; kind: 'capacity' }> | Extract<AdmitOutcome, { kind: 'race' }>;
      if (failed.kind === 'capacity') {
        await this.rejectScan(
          ticket,
          command,
          zoneId,
          'ENTRY',
          `Zone at capacity (${failed.occupancy}/${failed.capacity})`,
          `Zona llena (${failed.occupancy}/${failed.capacity}) — espera salidas antes de entrar`,
          startedAt,
        );
      } else {
        await this.rejectScan(
          ticket,
          command,
          zoneId,
          'ENTRY',
          'Concurrent scan lost the admission race',
          ENTRY_RACE_ES,
          startedAt,
        );
      }
    }

    const { scanId, serverMs } = outcome as Extract<AdmitOutcome, { ok: true }>;
    // Order-level flag + rotate ticketsEmailToken (EXIT must not clear).
    await markEmailDeliveryBlockedAfterEntry(this.prisma, ticket.id);
    await this.audit.log({
      action: SCAN_ACTION,
      entityType: 'Ticket',
      entityId: ticket.id,
      organizationId: ticket.event.organizationId,
      userId: command.scannedByUserId,
      ipAddress: command.ipAddress,
      userAgent: command.userAgent,
      metadata: {
        direction: 'ENTRY',
        currentlyInside: true,
        zoneId,
        channel: command.channel,
        station: command.station,
        eventId: ticket.eventId,
        emailDeliveryBlocked: true,
        ...(command.idempotencyKey ? { idempotencyKey: command.idempotencyKey } : {}),
        ...this.offlineMetadata(command),
        serverMs,
      },
    });

    return this.buildResult(ticket, 'ENTRY', scanId, serverMs);
  }

  /** Gate EXIT: only after ENTRY. Clears presence and returns ticket to SOLD for re-entry. */
  private async checkoutTicket(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
    startedAt: number,
  ): Promise<ScanTicketResult> {
    if (!canAdmitExit(ticket)) {
      const denial = exitDenialFor(ticket);
      await this.rejectScan(ticket, command, zoneId, 'EXIT', denial.reason, denial.message, startedAt);
    }

    // Match on USED so pre-migration rows (flag still false) can still EXIT.
    // Do NOT clear emailDeliveryBlocked — inbox/PDF stay revoked after first ENTRY.
    const checkout = await this.prisma.ticket.updateMany({
      where: { id: ticket.id, status: TicketStatus.USED },
      data: {
        currentlyInside: false,
        status: TicketStatus.SOLD,
        usedAt: null,
        checkedInAt: null,
      },
    });
    if (checkout.count === 0) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        'EXIT',
        'Concurrent exit lost the race',
        EXIT_RACE_ES,
        startedAt,
      );
    }

    const { scanId, serverMs } = await this.recordScan(
      ticket.id,
      command,
      zoneId,
      true,
      'EXIT',
      undefined,
      startedAt,
    );
    await this.audit.log({
      action: SCAN_ACTION,
      entityType: 'Ticket',
      entityId: ticket.id,
      organizationId: ticket.event.organizationId,
      userId: command.scannedByUserId,
      ipAddress: command.ipAddress,
      userAgent: command.userAgent,
      metadata: {
        direction: 'EXIT',
        currentlyInside: false,
        zoneId,
        channel: command.channel,
        station: command.station,
        eventId: ticket.eventId,
        ...(command.idempotencyKey ? { idempotencyKey: command.idempotencyKey } : {}),
        ...this.offlineMetadata(command),
        serverMs,
      },
    });

    return this.buildResult(ticket, 'EXIT', scanId, serverMs);
  }

  async getQrForTicket(ticketId: string, actor: QrActor): Promise<{ payload: string }> {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id: ticketId },
      select: {
        id: true,
        code: true,
        status: true,
        currentlyInside: true,
        eventId: true,
        event: { select: { organizationId: true } },
        orderItem: { select: { order: { select: { userId: true } } } },
      },
    });
    if (!ticket) throw new NotFoundException('Boleto no encontrado');

    await this.assertMayIssueQr(ticket.id, ticket.event.organizationId, ticket.orderItem?.order.userId, actor);

    // Entry QR only when outside and admit-eligible (after EXIT, status is SOLD again).
    if (ticket.currentlyInside || ticket.status !== TicketStatus.SOLD) {
      throw new BadRequestException(
        ticket.currentlyInside
          ? 'El boleto está dentro; no se emite QR de entrada hasta registrar salida'
          : 'Solo los boletos activos (fuera del venue) tienen QR de entrada',
      );
    }

    const payload = buildTicketQr(ticket.id, ticket.eventId, ticketQrKey(ticket));
    await this.audit.log({
      action: QR_ISSUED_ACTION,
      entityType: 'Ticket',
      entityId: ticket.id,
      organizationId: ticket.event.organizationId,
      userId: actor.userId,
      metadata: { eventId: ticket.eventId, role: actor.role },
    });

    return { payload };
  }

  // ==================== INTERNALS ====================

  /** Sin reingreso: el evento lo apaga y el boleto ya tiene una salida registrada. */
  private async allowsReentry(eventId: string): Promise<boolean> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { metadata: true },
    });
    return reentryAllowed(event?.metadata);
  }

  /** `soldAt`: un boleto devuelto se vuelve a vender, y las salidas del dueño anterior no cuentan para el nuevo. */
  private async reentryBlocked(ticketId: string, eventId: string, soldAt?: Date): Promise<boolean> {
    if (await this.allowsReentry(eventId)) return false;
    const exits = await this.prisma.ticketScan.count({
      where: { ticketId, direction: ScanDirection.EXIT, success: true, ...(soldAt ? { scannedAt: { gte: soldAt } } : {}) },
    });
    return exits > 0;
  }

  private qrSecret(): string {
    return process.env.TICKET_QR_SECRET || requireJwtSecret();
  }

  /** Non-privileged callers only ever see tickets of their own organization. */
  private tenantEventFilter(): Prisma.EventWhereInput | undefined {
    if (this.tenant.current().privileged) return undefined;
    return { organizationId: this.tenant.requireOrganization() };
  }

  private async findScannableTicket(
    ticketId: string | undefined,
    ticketCode: string | undefined,
  ): Promise<ScannableTicket | null> {
    const eventFilter = this.tenantEventFilter();
    const identity: Prisma.TicketWhereInput = ticketCode ? { code: ticketCode } : { id: ticketId };
    return this.prisma.ticket.findFirst({
      where: { ...identity, ...(eventFilter ? { event: eventFilter } : {}) },
      select: ticketSelection,
    });
  }

  private parseQrPayload(raw: string): QrEnvelope {
    let decoded: unknown;
    try {
      decoded = JSON.parse(raw);
    } catch {
      throw new BadRequestException('QR mal formado');
    }
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      throw new BadRequestException('QR mal formado');
    }
    const { t, e, s } = decoded as Record<string, unknown>;
    if (typeof t !== 'string' || typeof e !== 'string' || typeof s !== 'string') {
      throw new BadRequestException('QR mal formado');
    }
    return { ticketId: t, eventId: e, signature: s };
  }

  private async verifyQrEnvelope(
    envelope: QrEnvelope,
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    direction: GateDirection,
  ): Promise<Date | undefined> {
    // Leído sin conexión: la firma se comprueba contra la hora de lectura. Solo v2, cuya llave muere al
    // transferir; la v1 no caduca así y sigue exigiendo la hora actual.
    const readAt = offlineReadAt(command.offlineScannedAt);
    if (
      readAt &&
      envelope.eventId === ticket.eventId &&
      verifyTicketQr(
        envelope.ticketId,
        envelope.eventId,
        envelope.signature,
        ticketQrKey(ticket),
        readAt.getTime(),
      )
    ) {
      return readAt;
    }

    // v2: llave por boleto (atada a su código vigente); v1: firma con la maestra.
    const signed =
      verifyTicketQr(envelope.ticketId, envelope.eventId, envelope.signature, ticketQrKey(ticket)) ||
      verifyTicketSignature(envelope.ticketId, envelope.eventId, envelope.signature, this.qrSecret());
    if (signed && envelope.eventId === ticket.eventId) return undefined;

    this.logger.warn(`Rejected QR for ticket ${ticket.id} at ${command.station ?? 'unknown station'}`);
    await this.recordScan(ticket.id, command, undefined, false, direction, 'Invalid rotating signature');
    await this.auditDenial(
      command,
      ticket.id,
      ticket.event.organizationId,
      'Invalid rotating signature',
      direction,
    );
    throw new BadRequestException('QR inválido o expirado');
  }

  private async resolveZone(
    ticket: ScannableTicket,
    zoneId: string | undefined,
  ): Promise<{ id: string; name: string; restricted: boolean } | undefined> {
    const select = { id: true, name: true, restricted: true } as const;
    if (!zoneId) {
      // Recinto con una sola zona: no hay nada que elegir en la puerta.
      const zones = await this.prisma.accessZone.findMany({
        where: { venueId: ticket.event.venueId },
        select,
        take: 2,
      });
      return zones.length === 1 ? zones[0]! : undefined;
    }
    const zone = await this.prisma.accessZone.findFirst({
      where: { id: zoneId, venueId: ticket.event.venueId },
      select,
    });
    if (!zone) throw new BadRequestException('La zona de esta puerta es de otro recinto. Elige la del evento.');
    return zone;
  }

  /**
   * Con cupo o con boletos limitados en alguna zona, la puerta tiene que decir cuál es: si no, el cupo no se
   * cuenta y un boleto General entraría por una puerta VIP con solo no elegirla.
   */
  private async assertZoneRequired(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
    direction: GateDirection,
    startedAt: number,
  ): Promise<void> {
    if (zoneId) return;
    const ruled = await this.prisma.accessZone.count({
      where: { venueId: ticket.event.venueId, OR: [{ capacity: { not: null } }, { restricted: true }] },
    });
    if (ruled === 0) return;

    await this.rejectScan(
      ticket,
      command,
      undefined,
      direction,
      'Zone required when venue has capacity-limited or restricted zones',
      'Elige la zona de esta puerta antes de leer boletos.',
      startedAt,
    );
  }

  /**
   * A replayed request carries the key of an admission that already succeeded,
   * so it is answered with the original outcome instead of a duplicate entry.
   * Only successful TicketScan rows store idempotencyKey (failed retries may reuse it).
   */
  private async hasAdmissionWithKey(ticketId: string, idempotencyKey: string): Promise<boolean> {
    const previous = await this.prisma.ticketScan.findUnique({
      where: { idempotencyKey },
      select: { id: true, ticketId: true, success: true },
    });
    return previous !== null && previous.ticketId === ticketId && previous.success;
  }

  private async hasLaterMovement(ticketId: string, readAt: Date): Promise<boolean> {
    const later = await this.prisma.ticketScan.findFirst({
      where: { ticketId, success: true, scannedAt: { gt: readAt } },
      select: { id: true },
    });
    return later !== null;
  }

  private offlineNote(command: ScanTicketCommand): string | null {
    const readAt = command.provenReadAt ?? offlineReadAt(command.offlineScannedAt);
    return readAt ? offlineScanNote(readAt) : null;
  }

  private offlineMetadata(command: ScanTicketCommand): Prisma.InputJsonObject {
    if (!command.offlineScannedAt) return {};
    return {
      offline: true,
      offlineScannedAt: command.offlineScannedAt,
      offlineTimeVerified: Boolean(command.provenReadAt),
    };
  }

  private async rejectScan(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
    direction: GateDirection,
    reason: string,
    message: string,
    startedAt = Date.now(),
  ): Promise<never> {
    await this.recordScan(ticket.id, command, zoneId, false, direction, reason, startedAt);
    await this.auditDenial(command, ticket.id, ticket.event.organizationId, reason, direction);
    throw new BadRequestException(message);
  }

  private buildResult(
    ticket: ScannableTicket,
    direction: GateDirection,
    scanId?: string,
    serverMs?: number,
  ): ScanTicketResult {
    return {
      success: true,
      direction,
      ...(scanId ? { scanId } : {}),
      ticket: {
        code: ticket.code,
        section: ticket.section,
        row: ticket.row,
        seatNumber: ticket.seatNumber,
        eventTitle: ticket.event.title,
      },
      ...(typeof serverMs === 'number' ? { serverMs } : {}),
    };
  }

  private async recordScan(
    ticketId: string,
    command: ScanTicketCommand,
    zoneId: string | undefined,
    success: boolean,
    direction: GateDirection,
    reason?: string,
    startedAt = Date.now(),
  ): Promise<{ scanId: string; serverMs: number }> {
    const serverMs = Math.max(0, Math.round(Date.now() - startedAt));
    const clientLatencyMs = normalizeClientLatencyMs(command.clientLatencyMs);

    const row = await this.prisma.ticketScan.create({
      data: {
        ticketId,
        zoneId,
        scannedBy: command.scannedByUserId,
        channel: command.channel,
        direction: direction as ScanDirection,
        success,
        reason: reason ?? (success ? this.offlineNote(command) : null),
        serverMs,
        ...(command.provenReadAt ? { scannedAt: command.provenReadAt } : {}),
        ...(clientLatencyMs !== undefined ? { clientLatencyMs } : {}),
        // Only successful scans claim the key so a failed attempt does not block retry.
        ...(success && command.idempotencyKey ? { idempotencyKey: command.idempotencyKey } : {}),
      },
      select: { id: true },
    });
    return { scanId: row.id, serverMs };
  }

  private async auditDenial(
    command: ScanTicketCommand,
    ticketId: string | undefined,
    organizationId: string | undefined,
    reason: string,
    direction?: GateDirection,
  ): Promise<void> {
    await this.audit.log({
      action: SCAN_DENIED_ACTION,
      entityType: 'Ticket',
      entityId: ticketId,
      organizationId,
      userId: command.scannedByUserId,
      ipAddress: command.ipAddress,
      userAgent: command.userAgent,
      metadata: {
        reason,
        direction: direction ?? (command.direction === 'EXIT' ? 'EXIT' : 'ENTRY'),
        channel: command.channel,
        station: command.station,
        zoneId: command.zoneId,
        ...this.offlineMetadata(command),
      },
    });
  }

  private async assertMayIssueQr(
    ticketId: string,
    organizationId: string,
    orderUserId: string | undefined,
    actor: QrActor,
  ): Promise<void> {
    const context = this.tenant.current();
    const isVenueStaff =
      VENUE_STAFF_ROLES.has(actor.role) &&
      (context.privileged || context.organizationId === organizationId);
    if (isVenueStaff) return;

    const holderId = await this.resolveHolder(ticketId, orderUserId);
    if (holderId && holderId === actor.userId) return;

    throw new ForbiddenException('No puedes acceder al QR de este boleto');
  }

  /** The holder is the buyer of the order unless an accepted transfer moved the ticket. */
  private async resolveHolder(
    ticketId: string,
    orderUserId: string | undefined,
  ): Promise<string | undefined> {
    const transfer = await this.prisma.ticketTransfer.findFirst({
      where: { ticketId, status: TransferStatus.ACCEPTED, toUserId: { not: null } },
      orderBy: { acceptedAt: 'desc' },
      select: { toUserId: true },
    });
    return transfer?.toUserId ?? orderUserId;
  }

  /**
   * Thin read for the admin scanner zone picker.
   * Full CRUD (+ gateLabels) lives in AccessZonesService (sibling branch).
   */
  async listZonesForEvent(
    eventId: string,
    actor: QrActor,
  ): Promise<EventAccessZonesPayload> {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        organizationId: true,
        venueId: true,
        venue: { select: { id: true, name: true } },
      },
    });
    if (!event) throw new NotFoundException('Evento no encontrado');

    const context = this.tenant.current();
    const isVenueStaff =
      VENUE_STAFF_ROLES.has(actor.role) &&
      (context.privileged || context.organizationId === event.organizationId);
    if (!isVenueStaff) {
      throw new ForbiddenException('No puedes listar zonas de este evento');
    }
    this.tenant.assertOrganization(event.organizationId);

    const zones = await this.prisma.accessZone.findMany({
      where: { venueId: event.venueId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        venueId: true,
        name: true,
        slug: true,
        capacity: true,
        restricted: true,
        createdAt: true,
      },
    });

    return {
      eventId: event.id,
      eventTitle: event.title,
      venueId: event.venueId,
      venueName: event.venue.name,
      zones,
    };
  }
}

/** «Entrada denegada: …» es como las apps instaladas reconocen que el servidor dijo que no. */
function wrongZoneMessage(ticket: ScannableTicket, zoneName: string): string {
  const own = ticket.offer.accessZones.map((z) => (z.gateLabels.length ? `${z.name} (${z.gateLabels.join(', ')})` : z.name));
  const where = own.length ? ` Su entrada es por ${own.join(' o ')}.` : '';
  return `Entrada denegada: el boleto «${ticket.offer.name}» no entra por «${zoneName}».${where}`;
}

const ENTRY_RACE_ES =
  'Entrada denegada: el boleto ya fue admitido por otra estación. Registra salida antes de reingresar.';
const EXIT_RACE_ES =
  'Salida denegada: el boleto ya no figura como dentro (otra estación pudo haber registrado la salida).';

/** Occupancy uses TicketScan.direction (not reason). Legacy null direction ≈ ENTRY unless reason=EXIT. */
function successfulEntryWhere(zoneId: string): Prisma.TicketScanWhereInput {
  return {
    zoneId,
    success: true,
    OR: [{ direction: ScanDirection.ENTRY }, { direction: null, NOT: { reason: 'EXIT' } }],
  };
}

function successfulExitWhere(zoneId: string): Prisma.TicketScanWhereInput {
  return {
    zoneId,
    success: true,
    OR: [{ direction: ScanDirection.EXIT }, { direction: null, reason: 'EXIT' }],
  };
}

function normalizeClientLatencyMs(value: number | undefined): number | undefined {
  if (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 120_000
  ) {
    return Math.round(value);
  }
  return undefined;
}
