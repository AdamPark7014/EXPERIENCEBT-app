import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TicketStatus, TransferStatus, UserRole } from '@prisma/client';
import type { SalesChannel } from '@prisma/client';
import { buildQrPayload, verifyTicketSignature } from '@boletera/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { requireJwtSecret } from '../auth/jwt-secret';

const SCAN_ACTION = 'ticket.scan';
const SCAN_DENIED_ACTION = 'ticket.scan.denied';
const QR_ISSUED_ACTION = 'ticket.qr.issued';

/** Roles allowed to mint an entry QR for a ticket they do not personally hold. */
const VENUE_STAFF_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.SCANNER,
  UserRole.TAQUILLA,
  UserRole.VENUE_MANAGER,
  UserRole.PROMOTER,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN,
]);

export interface ScanTicketCommand {
  ticketCode?: string;
  qrPayload?: string;
  zoneId?: string;
  /** Station label supplied by the client; never used as an identity. */
  station?: string;
  /** ENTRY admits (SOLD→USED). EXIT checks out (USED→SOLD) so the ticket can re-enter. */
  direction?: 'ENTRY' | 'EXIT';
  channel: SalesChannel;
  scannedByUserId: string;
  /** Optional client RTT if already known (rare); normally PATCHed after the response. */
  clientLatencyMs?: number;
  idempotencyKey?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface ScanTicketResult {
  success: true;
  direction: 'ENTRY' | 'EXIT';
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

const ticketSelection = {
  id: true,
  code: true,
  status: true,
  eventId: true,
  section: true,
  row: true,
  seatNumber: true,
  event: { select: { id: true, title: true, organizationId: true, venueId: true } },
} satisfies Prisma.TicketSelect;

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

  async scanTicket(command: ScanTicketCommand): Promise<ScanTicketResult> {
    const startedAt = Date.now();
    const direction = command.direction === 'EXIT' ? 'EXIT' : 'ENTRY';
    const envelope = command.qrPayload ? this.parseQrPayload(command.qrPayload) : undefined;
    if (!envelope && !command.ticketCode) {
      throw new BadRequestException('ticketCode or qrPayload is required');
    }

    const ticket = await this.findScannableTicket(envelope?.ticketId, command.ticketCode);
    if (!ticket) {
      await this.auditDenial(command, undefined, undefined, 'Ticket not found');
      throw new NotFoundException('Ticket not found');
    }
    this.tenant.assertOrganization(ticket.event.organizationId);

    if (envelope) {
      await this.verifyQrEnvelope(envelope, ticket, command, startedAt);
    }
    const zoneId = await this.resolveZone(ticket, command.zoneId);

    if (command.idempotencyKey) {
      const alreadyHandled = await this.hasAdmissionWithKey(ticket.id, command.idempotencyKey);
      if (alreadyHandled) {
        return {
          ...this.buildResult(ticket, direction, undefined, Math.max(0, Date.now() - startedAt)),
          replayed: true,
        };
      }
    }

    if (direction === 'EXIT') {
      return this.checkoutTicket(ticket, command, zoneId, startedAt);
    }
    return this.admitTicket(ticket, command, zoneId, startedAt);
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
      // Already reported — idempotent success.
      return { ok: true, scanId };
    }
    return { ok: true, scanId };
  }

  /** Gate entry: SOLD → USED. Second entry without EXIT is rejected. */
  private async admitTicket(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
    startedAt: number,
  ): Promise<ScanTicketResult> {
    if (ticket.status === TicketStatus.USED) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        'Already used',
        'Boleto ya usado — escanea salida para permitir reingreso',
        startedAt,
      );
    }
    if (ticket.status !== TicketStatus.SOLD) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        `Invalid status: ${ticket.status}`,
        'Ticket not valid for entry',
        startedAt,
      );
    }

    const admittedAt = new Date();
    const admission = await this.prisma.ticket.updateMany({
      where: { id: ticket.id, status: TicketStatus.SOLD },
      data: { status: TicketStatus.USED, usedAt: admittedAt, checkedInAt: admittedAt },
    });
    if (admission.count === 0) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        'Concurrent scan lost the admission race',
        'Ticket already scanned',
        startedAt,
      );
    }

    const { scanId, serverMs } = await this.recordScan(
      ticket.id,
      command,
      zoneId,
      true,
      'ENTRY',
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
        direction: 'ENTRY',
        zoneId,
        channel: command.channel,
        station: command.station,
        eventId: ticket.eventId,
        scanId,
        serverMs,
        ...(command.idempotencyKey ? { idempotencyKey: command.idempotencyKey } : {}),
      },
    });

    return this.buildResult(ticket, 'ENTRY', scanId, serverMs);
  }

  /** Gate exit: USED → SOLD so the same QR can enter again later. */
  private async checkoutTicket(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
    startedAt: number,
  ): Promise<ScanTicketResult> {
    if (ticket.status === TicketStatus.SOLD) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        'Not inside',
        'Boleto no está dentro — no hay salida que registrar',
        startedAt,
      );
    }
    if (ticket.status !== TicketStatus.USED) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        `Invalid status: ${ticket.status}`,
        'Ticket not valid for exit',
        startedAt,
      );
    }

    const checkout = await this.prisma.ticket.updateMany({
      where: { id: ticket.id, status: TicketStatus.USED },
      data: { status: TicketStatus.SOLD, usedAt: null, checkedInAt: null },
    });
    if (checkout.count === 0) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        'Concurrent exit lost the race',
        'Boleto ya no está marcado como dentro',
        startedAt,
      );
    }

    const { scanId, serverMs } = await this.recordScan(
      ticket.id,
      command,
      zoneId,
      true,
      'EXIT',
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
        zoneId,
        channel: command.channel,
        station: command.station,
        eventId: ticket.eventId,
        scanId,
        serverMs,
        ...(command.idempotencyKey ? { idempotencyKey: command.idempotencyKey } : {}),
      },
    });

    return this.buildResult(ticket, 'EXIT', scanId, serverMs);
  }

  async getQrForTicket(ticketId: string, actor: QrActor): Promise<{ payload: string }> {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id: ticketId },
      select: {
        id: true,
        status: true,
        eventId: true,
        event: { select: { organizationId: true } },
        orderItem: { select: { order: { select: { userId: true } } } },
      },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');

    await this.assertMayIssueQr(ticket.id, ticket.event.organizationId, ticket.orderItem?.order.userId, actor);

    if (ticket.status !== TicketStatus.SOLD) {
      throw new BadRequestException('Only active tickets have an entry QR');
    }

    const payload = buildQrPayload(ticket.id, ticket.eventId, this.qrSecret());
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
      throw new BadRequestException('Malformed QR payload');
    }
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      throw new BadRequestException('Malformed QR payload');
    }
    const { t, e, s } = decoded as Record<string, unknown>;
    if (typeof t !== 'string' || typeof e !== 'string' || typeof s !== 'string') {
      throw new BadRequestException('Malformed QR payload');
    }
    return { ticketId: t, eventId: e, signature: s };
  }

  private async verifyQrEnvelope(
    envelope: QrEnvelope,
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    startedAt: number,
  ): Promise<void> {
    const signed = verifyTicketSignature(
      envelope.ticketId,
      envelope.eventId,
      envelope.signature,
      this.qrSecret(),
    );
    if (signed && envelope.eventId === ticket.eventId) return;

    this.logger.warn(`Rejected QR for ticket ${ticket.id} at ${command.station ?? 'unknown station'}`);
    const { scanId } = await this.recordScan(
      ticket.id,
      command,
      undefined,
      false,
      'Invalid rotating signature',
      startedAt,
    );
    await this.auditDenial(
      command,
      ticket.id,
      ticket.event.organizationId,
      'Invalid rotating signature',
    );
    throw new BadRequestException({
      message: 'Invalid or expired QR',
      scanId,
    });
  }

  private async resolveZone(
    ticket: ScannableTicket,
    zoneId: string | undefined,
  ): Promise<string | undefined> {
    if (!zoneId) return undefined;
    const zone = await this.prisma.accessZone.findFirst({
      where: { id: zoneId, venueId: ticket.event.venueId },
      select: { id: true },
    });
    if (!zone) throw new BadRequestException('Access zone does not belong to this event venue');
    return zone.id;
  }

  /**
   * A replayed request carries the key of an admission that already succeeded,
   * so it is answered with the original outcome instead of a duplicate entry.
   */
  private async hasAdmissionWithKey(ticketId: string, idempotencyKey: string): Promise<boolean> {
    const previous = await this.prisma.auditEvent.findFirst({
      where: {
        entityType: 'Ticket',
        entityId: ticketId,
        action: SCAN_ACTION,
        metadata: { path: ['idempotencyKey'], equals: idempotencyKey },
      },
      select: { id: true },
    });
    return previous !== null;
  }

  private async rejectScan(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
    reason: string,
    message: string,
    startedAt: number,
  ): Promise<never> {
    const { scanId } = await this.recordScan(
      ticket.id,
      command,
      zoneId,
      false,
      reason,
      startedAt,
    );
    await this.auditDenial(command, ticket.id, ticket.event.organizationId, reason);
    throw new BadRequestException({ message, scanId });
  }

  private buildResult(
    ticket: ScannableTicket,
    direction: 'ENTRY' | 'EXIT',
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
    reason: string | undefined,
    startedAt: number,
  ): Promise<{ scanId: string; serverMs: number }> {
    const serverMs = Math.max(0, Math.round(Date.now() - startedAt));
    const clientLatencyMs =
      typeof command.clientLatencyMs === 'number' &&
      Number.isFinite(command.clientLatencyMs) &&
      command.clientLatencyMs >= 0 &&
      command.clientLatencyMs <= 120_000
        ? Math.round(command.clientLatencyMs)
        : undefined;

    const row = await this.prisma.ticketScan.create({
      data: {
        ticketId,
        zoneId,
        scannedBy: command.scannedByUserId,
        channel: command.channel,
        success,
        reason: reason ?? null,
        serverMs,
        ...(clientLatencyMs !== undefined ? { clientLatencyMs } : {}),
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
        channel: command.channel,
        station: command.station,
        zoneId: command.zoneId,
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

    throw new ForbiddenException('You cannot access the QR of this ticket');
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
}
