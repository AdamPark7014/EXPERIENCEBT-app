import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { EventStatus, SalesChannel } from '@prisma/client';
import type { Job } from 'bull';
import { RedisService } from '../../common/redis.service';
import { MailService } from '../notification/mail.service';
import { boton, colorBoton, datos, esc, fechaEvento, parrafo, titulo } from '../notification/correo-plantilla';
import { orderPassesUrl } from '../notification/notification.processor';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from '../push/push.service';
import {
  BUYER_NOTICE_QUEUE,
  type BuyerNotice,
  BuyerNoticeService,
  buyersWhere,
  MAIL_RESERVE,
  MAX_WAITS,
} from './buyer-notice.service';

const PEOPLE_PER_PAGE = 100;
const AT_ONCE = 5;
const REMEMBER_SECONDS = 7 * 86_400;

export type NoticeOrder = { channel: SalesChannel; totalAmount: unknown; passesUrl: string | null };
type NoticeEvent = {
  title: string;
  timezone: string;
  startsAt: Date;
  endsAt: Date | null;
  venue: { name: string } | null;
  organization: { tenantTheme: { accentColor: string | null; primaryColor: string | null } | null } | null;
};

export function noticeText(notice: BuyerNotice, event: NoticeEvent) {
  return notice.kind === 'date'
    ? {
        title: `${event.title} cambió de fecha`,
        body: `${fechaEvento(event.startsAt, event.endsAt, event.timezone)}. Tus boletos siguen sirviendo.`,
      }
    : { title: `${event.title} se canceló`, body: notice.reason };
}

/** Un solo correo por persona, con todas sus compras del evento. */
export function noticeHtml(notice: BuyerNotice, event: NoticeEvent, orders: readonly NoticeOrder[]): string {
  const theme = event.organization?.tenantTheme;
  const before = fechaEvento(notice.from, notice.fromEnds, event.timezone);
  if (notice.kind === 'date') {
    const links = orders.flatMap((o) => (o.passesUrl ? [o.passesUrl] : []));
    return [
      titulo('Cambió la fecha de tu evento'),
      parrafo(`<strong>${esc(event.title)}</strong> tiene nueva fecha. Tus boletos siguen sirviendo: no tienes que hacer nada.`),
      datos([
        ['Nueva fecha', fechaEvento(event.startsAt, event.endsAt, event.timezone)],
        ['Antes', before],
        ['Lugar', event.venue?.name],
        ['Motivo', notice.reason],
      ]),
      ...links.map((url, i) =>
        boton(`Ver mis boletos${links.length > 1 ? ` (compra ${i + 1})` : ''}`, url, colorBoton(theme?.accentColor, theme?.primaryColor)),
      ),
    ].join('');
  }
  const paid = orders.filter((o) => Number(o.totalAmount) > 0);
  return [
    titulo('Tu evento se canceló'),
    parrafo(`<strong>${esc(event.title)}</strong> ya no se va a realizar.`),
    datos([
      ['Era', before],
      ['Lugar', event.venue?.name],
      ['Motivo', notice.reason],
    ]),
    paid.some((o) => o.channel !== SalesChannel.TAQUILLA)
      ? parrafo('Lo que pagaste en línea se te devuelve. No tienes que hacer nada: te escribimos cuando quede hecho.')
      : '',
    paid.some((o) => o.channel === SalesChannel.TAQUILLA)
      ? parrafo('Lo que compraste en taquilla se devuelve ahí mismo. Lleva tus boletos.')
      : '',
  ].join('');
}

@Processor(BUYER_NOTICE_QUEUE)
export class BuyerNoticeProcessor {
  private readonly logger = new Logger(BuyerNoticeProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly redis: RedisService,
    private readonly push: PushService,
    private readonly notices: BuyerNoticeService,
  ) {}

  @Process('page')
  async page(job: Pick<Job<BuyerNotice>, 'data'>): Promise<void> {
    const notice = job.data;
    // Sin Redis no se sabe a quién ya se le mandó: mejor reintentar después.
    if (!this.redis.isReady) throw new Error('Redis no está disponible');
    const event = await this.prisma.event.findUnique({
      where: { id: notice.eventId },
      select: {
        id: true,
        title: true,
        timezone: true,
        status: true,
        startsAt: true,
        endsAt: true,
        organizationId: true,
        venue: { select: { name: true } },
        organization: { select: { tenantTheme: { select: { displayName: true, accentColor: true, primaryColor: true, subdomain: true, customDomain: true } } } },
      },
    });
    // La fecha volvió a cambiar o el evento se canceló mientras se repartía: manda el aviso nuevo, no este.
    const current =
      notice.kind === 'date'
        ? event?.startsAt.toISOString() === notice.to && event.status !== EventStatus.CANCELLED
        : event?.status === EventStatus.CANCELLED;
    if (!event || !current) return;

    const left = await this.mail.remaining();
    if (left !== null && left < PEOPLE_PER_PAGE + MAIL_RESERVE) {
      const waits = (notice.waits ?? 0) + 1;
      if (waits > MAX_WAITS) {
        this.logger.error(`Aviso de ${notice.eventId} sin terminar: el plan de correo no tuvo envíos en tres días`);
        return;
      }
      await this.notices.enqueue({ ...notice, waits });
      return;
    }

    const people = await this.prisma.order.groupBy({
      by: ['buyerEmail'],
      where: { AND: [buyersWhere(event.id), notice.after ? { buyerEmail: { gt: notice.after } } : {}] },
      orderBy: { buyerEmail: 'asc' },
      take: PEOPLE_PER_PAGE,
    });
    const emails = people.map((p) => p.buyerEmail);
    if (emails.length === PEOPLE_PER_PAGE) {
      await this.notices.enqueue({ ...notice, waits: undefined, after: emails[emails.length - 1] });
    }

    const text = noticeText(notice, event);
    if (!notice.after && (await this.redis.setHold(`aviso:${notice.id}:app`, '1', REMEMBER_SECONDS))) {
      await this.push
        .notifyBuyers(event, text)
        .catch((error: unknown) => this.logger.warn(`Aviso en la app de ${event.id}: ${String(error)}`));
    }

    const orders = await this.prisma.order.findMany({
      where: { AND: [buyersWhere(event.id), { buyerEmail: { in: emails } }] },
      select: { id: true, publicId: true, buyerEmail: true, channel: true, totalAmount: true, emailDeliveryBlocked: true },
      orderBy: { createdAt: 'asc' },
    });
    const byEmail = new Map<string, NoticeOrder[]>();
    for (const order of orders) {
      const mine = byEmail.get(order.buyerEmail) ?? [];
      // A quien ya entró no se le vuelve a mandar el acceso a sus boletos.
      const passesUrl = order.emailDeliveryBlocked ? null : orderPassesUrl({ ...order, event });
      mine.push({ channel: order.channel, totalAmount: order.totalAmount, passesUrl });
      byEmail.set(order.buyerEmail, mine);
    }

    let failed = 0;
    const pending = [...byEmail];
    const send = async () => {
      for (let next = pending.pop(); next; next = pending.pop()) {
        const [to, mine] = next;
        const key = `aviso:${notice.id}:${to.toLowerCase()}`;
        if (!(await this.redis.setHold(key, '1', REMEMBER_SECONDS))) continue;
        try {
          await this.mail.send({
            to,
            subject: text.title,
            marca: event.organization?.tenantTheme?.displayName,
            avance: text.body,
            html: noticeHtml(notice, event, mine),
          });
        } catch {
          // Se suelta para que el reintento de la página se lo mande solo a quien faltó.
          await this.redis.del(key);
          failed += 1;
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, send));
    if (failed) throw new Error(`Faltaron ${failed} correos de ${byEmail.size}`);
  }
}
