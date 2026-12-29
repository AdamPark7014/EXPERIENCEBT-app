import { InjectQueue } from '@nestjs/bull';
import { Injectable } from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import type { Queue } from 'bull';
import { MailService } from '../notification/mail.service';
import { PrismaService } from '../prisma/prisma.service';

export const BUYER_NOTICE_QUEUE = 'buyer-notices';

/** Correos inventados por la taquilla o por un registro importado cuando la persona no dio el suyo. */
export const INTERNAL_EMAIL = '.local';

/** Envíos que un aviso nunca toca: son para boletos y contraseñas. */
export const MAIL_RESERVE = 1_000;
const WAIT_MS = 60 * 60_000;
/** Tres días: después el aviso ya no sirve o alguien tiene que ampliar el plan. */
export const MAX_WAITS = 72;

export type BuyerNotice = {
  /** Distingue un aviso de otro del mismo evento: nadie recibe dos veces el mismo. */
  id: string;
  eventId: string;
  reason: string;
  /** La fecha que las personas tenían. */
  from: string;
  fromEnds?: string;
  /** Último correo ya repartido: cada trabajo manda una página y deja lista la que sigue. */
  after?: string;
  /** Veces que esperó a que hubiera envíos en el plan de correo. */
  waits?: number;
} & ({ kind: 'date'; to: string } | { kind: 'cancelled'; to?: undefined });

type NewNotice = { eventId: string; reason: string; from: string; fromEnds?: string } & (
  | { kind: 'date'; to: string }
  | { kind: 'cancelled' }
);

export const buyersWhere = (eventId: string): Prisma.OrderWhereInput => ({
  eventId,
  status: { in: [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED] },
  NOT: { buyerEmail: { endsWith: INTERNAL_EMAIL } },
});

/** Avisa a quienes ya compraron que el evento se canceló o cambió de fecha. */
@Injectable()
export class BuyerNoticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    @InjectQueue(BUYER_NOTICE_QUEUE) private readonly queue: Queue<BuyerNotice>,
  ) {}

  async count(eventId: string): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ people: number }[]>`
      SELECT COUNT(DISTINCT "buyerEmail")::int AS people
      FROM "Order"
      WHERE "eventId" = ${eventId}
        AND "status" IN ('COMPLETED', 'PARTIALLY_REFUNDED')
        AND "buyerEmail" NOT LIKE ${`%${INTERNAL_EMAIL}`}`;
    return row?.people ?? 0;
  }

  /** Si el plan de correo no alcanza hoy para tanta gente: el aviso sale por partes. */
  async willWait(people: number): Promise<boolean> {
    const left = await this.mail.remaining();
    return left !== null && left < people + MAIL_RESERVE;
  }

  async announce(notice: NewNotice): Promise<void> {
    await this.enqueue({ ...notice, id: `${notice.eventId}:${Date.now()}` });
  }

  /** El mismo trabajo no entra dos veces a la fila aunque una página se repita por un error de envío. */
  async enqueue(notice: BuyerNotice): Promise<void> {
    await this.queue.add('page', notice, {
      jobId: [notice.id, notice.after ?? '', notice.waits ?? 0].join(':'),
      delay: notice.waits ? WAIT_MS : 0,
      attempts: 8,
      backoff: { type: 'exponential', delay: 60_000 },
      removeOnComplete: 1_000,
    });
  }
}
