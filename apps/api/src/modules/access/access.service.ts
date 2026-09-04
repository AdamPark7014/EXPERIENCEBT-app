import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ScanDirection, TicketStatus, TransferStatus, UserRole } from '@prisma/client';
import type { SalesChannel } from '@prisma/client';
import { buildQrPayload, verifyTicketSignature } from '@boletera/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { requireJwtSecret } from '../auth/jwt-secret';
import {
  canAdmitEntry,
  canAdmitExit,
  entryDenialFor,
  exitDenialFor,
  type ScanDirection as GateDirection,
} from './access-presence';

const SCAN_ACTION = 'ticket.scan';
const SCAN_DENIED_ACTION = 'ticket.scan.denied';
const QR_ISSUED_ACTION = 'ticket.qr.issued';

/** Roles allowed to mint an entry QR for a ticket they do not personally hold. */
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
  idempotencyKey?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface ScanTicketResult {
  success: true;
  direction: GateDirection;
  ticket: {
    code: string;
    section: string | null;
    row: string | null;
    seatNumber: string | null;
    eventTitle: string;
  };
  /** True when an idempotency key replayed an admission that was already granted. */
  replayed?: boolean;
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

    if (envelope) {
      await this.verifyQrEnvelope(envelope, ticket, command, direction);
    }
    const zoneId = await this.resolveZone(ticket, command.zoneId);

    if (command.idempotencyKey) {
      const alreadyHandled = await this.hasAdmissionWithKey(ticket.id, command.idempotencyKey);
      if (alreadyHandled) return { ...this.buildResult(ticket, direction), replayed: true };
    }

    if (direction === 'EXIT') {
      return this.checkoutTicket(ticket, command, zoneId);
    }
    return this.admitTicket(ticket, command, zoneId);
  }

  /**
   * Gate ENTRY: only if never entered or last successful scan was EXIT
   * (`currentlyInside` false / SOLD). Sets USED + currentlyInside.
   */
  private async admitTicket(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
  ): Promise<ScanTicketResult> {
<<<<<<< HEAD
    if (!canAdmitEntry(ticket)) {
      const denial = entryDenialFor(ticket);
      await this.rejectScan(ticket, command, zoneId, 'ENTRY', denial.reason, denial.message);
=======
    if (ticket.status === TicketStatus.USED) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        'Already used',
        'Ya dentro — registra SALIDA primero',
      );
    }
    if (ticket.status !== TicketStatus.SOLD) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        `Invalid status: ${ticket.status}`,
        'Ticket not valid for entry',
      );
>>>>>>> cursor/scanner-terror-ux
    }

    await this.assertZoneCapacity(ticket, command, zoneId);

    const admittedAt = new Date();
    const admission = await this.prisma.ticket.updateMany({
      where: { id: ticket.id, currentlyInside: false, status: TicketStatus.SOLD },
      data: {
        currentlyInside: true,
        status: TicketStatus.USED,
        usedAt: admittedAt,
        checkedInAt: admittedAt,
      },
    });
    if (admission.count === 0) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        'ENTRY',
        'Concurrent scan lost the admission race',
        ENTRY_RACE_ES,
      );
    }

    await this.recordScan(ticket.id, command, zoneId, true, 'ENTRY');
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
        ...(command.idempotencyKey ? { idempotencyKey: command.idempotencyKey } : {}),
      },
    });

    return this.buildResult(ticket, 'ENTRY');
  }

  /** Gate EXIT: only after ENTRY. Clears presence and returns ticket to SOLD for re-entry. */
  private async checkoutTicket(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
  ): Promise<ScanTicketResult> {
<<<<<<< HEAD
    if (!canAdmitExit(ticket)) {
      const denial = exitDenialFor(ticket);
      await this.rejectScan(ticket, command, zoneId, 'EXIT', denial.reason, denial.message);
=======
    if (ticket.status === TicketStatus.SOLD) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        'Not inside',
        'No está dentro — no hay SALIDA que registrar',
      );
    }
    if (ticket.status !== TicketStatus.USED) {
      await this.rejectScan(
        ticket,
        command,
        zoneId,
        `Invalid status: ${ticket.status}`,
        'Ticket not valid for exit',
      );
>>>>>>> cursor/scanner-terror-ux
    }

    // Match on USED so pre-migration rows (flag still false) can still EXIT.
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
      );
    }

    await this.recordScan(ticket.id, command, zoneId, true, 'EXIT');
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
      },
    });

    return this.buildResult(ticket, 'EXIT');
  }

  async getQrForTicket(ticketId: string, actor: QrActor): Promise<{ payload: string }> {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id: ticketId },
      select: {
        id: true,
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
  ): Promise<void> {
    const signed = verifyTicketSignature(
      envelope.ticketId,
      envelope.eventId,
      envelope.signature,
      this.qrSecret(),
    );
    if (signed && envelope.eventId === ticket.eventId) return;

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
  ): Promise<string | undefined> {
    if (!zoneId) return undefined;
    const zone = await this.prisma.accessZone.findFirst({
      where: { id: zoneId, venueId: ticket.event.venueId },
      select: { id: true },
    });
    if (!zone) throw new BadRequestException('La zona de acceso no pertenece al venue del evento');
    return zone.id;
  }

  /**
   * When AccessZone.capacity is set, deny ENTRY if net successful
   * ENTRY−EXIT scans for that zone already fill the cupo.
   * Null/undefined capacity = no limit (legacy zones).
   */
  private async assertZoneCapacity(
    ticket: ScannableTicket,
    command: ScanTicketCommand,
    zoneId: string | undefined,
  ): Promise<void> {
    if (!zoneId) return;

    const zone = await this.prisma.accessZone.findFirst({
      where: { id: zoneId },
      select: { id: true, name: true, capacity: true },
    });
    if (!zone || zone.capacity == null) return;

    const [entries, exits] = await Promise.all([
      this.prisma.ticketScan.count({
        where: { zoneId: zone.id, success: true, reason: 'ENTRY' },
      }),
      this.prisma.ticketScan.count({
        where: { zoneId: zone.id, success: true, reason: 'EXIT' },
      }),
    ]);
    const occupancy = Math.max(0, entries - exits);
    if (occupancy < zone.capacity) return;

    await this.rejectScan(
      ticket,
      command,
      zoneId,
      `Zone at capacity (${occupancy}/${zone.capacity})`,
      `Zona llena (${occupancy}/${zone.capacity}) — espera salidas antes de entrar`,
    );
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
    direction: GateDirection,
    reason: string,
    message: string,
  ): Promise<never> {
    await this.recordScan(ticket.id, command, zoneId, false, direction, reason);
    await this.auditDenial(command, ticket.id, ticket.event.organizationId, reason, direction);
    throw new BadRequestException(message);
  }

  private buildResult(
    ticket: ScannableTicket,
    direction: GateDirection,
  ): ScanTicketResult {
    return {
      success: true,
      direction,
      ticket: {
        code: ticket.code,
        section: ticket.section,
        row: ticket.row,
        seatNumber: ticket.seatNumber,
        eventTitle: ticket.event.title,
      },
    };
  }

  private async recordScan(
    ticketId: string,
    command: ScanTicketCommand,
    zoneId: string | undefined,
    success: boolean,
    direction: GateDirection,
    reason?: string,
  ): Promise<void> {
    await this.prisma.ticketScan.create({
      data: {
        ticketId,
        zoneId,
        scannedBy: command.scannedByUserId,
        channel: command.channel,
        direction: direction as ScanDirection,
        success,
        reason: reason ?? null,
      },
    });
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

const ENTRY_RACE_ES =
  'Entrada denegada: el boleto ya fue admitido por otra estación. Registra salida antes de reingresar.';
const EXIT_RACE_ES =
  'Salida denegada: el boleto ya no figura como dentro (otra estación pudo haber registrado la salida).';
