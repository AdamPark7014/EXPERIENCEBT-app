import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';
import { verifyOrderCapabilityToken } from '../auth/order-capability';
import type { RegisterAppDeviceDto, RegisterDeviceDto } from './push.dto';
import { PushSender, type PushMessage } from './push-sender';

const ZONA = 'America/Mexico_City';
/** «Hoy es tu evento» sale desde las 9:00 de México y nunca después de las 21:00. */
const HORA_AVISO = 9;
const HORA_LIMITE = 21;
const DEVICE_PAGE = 500;
/** Dueño de los teléfonos con la app ExperienceBT: siguen eventos de varios clientes, no de uno. */
export const APP_ORG = 'experiencebt-app';

/** Día y hora en México de un instante («2027-04-22», 9). */
export function mexicoDay(d: Date): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

/** Avisos push de la app del comprador (ronda 9 §3.3): apertura de venta de lo guardado y «Hoy es tu evento». */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  readonly sender: PushSender;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {
    this.sender = new PushSender();
  }

  async register(orgId: string, body: RegisterDeviceDto): Promise<{ ok: true; eventIds: number; orders: number }> {
    const claimedEvents = [...new Set(body.eventIds ?? [])];
    const claimedSlugs = [...new Set(body.eventSlugs ?? [])];
    const or = [
      ...(claimedEvents.length ? [{ id: { in: claimedEvents } }] : []),
      ...(claimedSlugs.length ? [{ slug: { in: claimedSlugs } }] : []),
    ];
    const events = or.length
      ? (await this.prisma.event.findMany({ where: { organizationId: orgId, OR: or }, select: { id: true } })).slice(0, 50)
      : [];
    const verified = (body.orders ?? []).filter((o) => verifyOrderCapabilityToken(o.token, o.publicId)).map((o) => o.publicId);
    const orders = verified.length
      ? await this.prisma.order.findMany({
          where: { publicId: { in: verified }, organizationId: orgId },
          select: { publicId: true },
        })
      : [];
    const data = {
      platform: body.platform,
      organizationId: orgId,
      eventIds: events.map((e) => e.id),
      publicIds: orders.map((o) => o.publicId),
      lastSeenAt: new Date(),
    };
    await this.prisma.pushDevice.upsert({ where: { token: body.token }, create: { token: body.token, ...data }, update: data });
    return { ok: true, eventIds: data.eventIds.length, orders: data.publicIds.length };
  }

  /** App ExperienceBT: los ids de evento y las llaves de compra ya son únicos entre clientes. */
  async registerApp(body: RegisterAppDeviceDto): Promise<{ ok: true; eventIds: number; orders: number }> {
    const or = (body.events ?? []).map((e) => ({
      slug: e.slug,
      organization: { OR: [{ slug: e.tenant }, { tenantTheme: { is: { subdomain: e.tenant } } }] },
    }));
    const events = or.length ? await this.prisma.event.findMany({ where: { OR: or }, select: { id: true }, take: 50 }) : [];
    const publicIds = [
      ...new Set((body.orders ?? []).filter((o) => verifyOrderCapabilityToken(o.token, o.publicId)).map((o) => o.publicId)),
    ];
    const data = {
      platform: body.platform,
      organizationId: APP_ORG,
      eventIds: events.map((e) => e.id),
      publicIds,
      lastSeenAt: new Date(),
    };
    await this.prisma.pushDevice.upsert({ where: { token: body.token }, create: { token: body.token, ...data }, update: data });
    return { ok: true, eventIds: data.eventIds.length, orders: publicIds.length };
  }

  async unregister(token: string): Promise<{ ok: true }> {
    await this.prisma.pushDevice.deleteMany({ where: { token } });
    return { ok: true };
  }

  /** El programador acaba de abrir la venta de estos eventos: avisa a quien los guardó. */
  async notifyEventOnSale(eventIds: string[]): Promise<number> {
    if (!eventIds.length) return 0;
    const events = await this.prisma.event.findMany({
      where: { id: { in: eventIds } },
      select: {
        id: true,
        slug: true,
        title: true,
        organizationId: true,
        organization: { select: { slug: true, tenantTheme: { select: { subdomain: true } } } },
      },
    });
    const root = (process.env.EVENT_ROOT_DOMAIN || 'experiencebt.com.mx').trim();
    let sent = 0;
    for (const e of events) {
      const devices = await this.prisma.pushDevice.findMany({
        where: { organizationId: { in: [e.organizationId, APP_ORG] }, eventIds: { has: e.id } },
        select: { token: true, platform: true },
      });
      sent += await this.deliver(devices, {
        title: `${e.title} ya está a la venta`,
        body: 'Lo guardaste en tus eventos. Elige tus boletos antes de que se agoten.',
        data: {
          tipo: 'venta',
          eventId: e.id,
          slug: e.slug,
          // La app ExperienceBT abre el evento en la tienda de su cliente.
          host: `${e.organization?.tenantTheme?.subdomain || e.organization?.slug || ''}.${root}`,
        },
      });
    }
    return sent;
  }

  /** Una vez al día, desde las 9:00 de México: «Hoy es {evento}» a quien tiene boletos pagados de un evento de hoy. */
  async notifyEventDay(now = new Date()): Promise<number> {
    const { day, hour } = mexicoDay(now);
    if (hour < HORA_AVISO || hour >= HORA_LIMITE) return 0;
    const from = new Date(now.getTime() - 36 * 3600_000);
    const to = new Date(now.getTime() + 36 * 3600_000);
    const candidates = await this.prisma.event.findMany({
      where: { startsAt: { gte: from, lte: to }, status: { notIn: ['DRAFT', 'CANCELLED'] } },
      select: { id: true, title: true, organizationId: true, startsAt: true },
    });
    let sent = 0;
    for (const e of candidates) {
      if (!e.startsAt || mexicoDay(e.startsAt).day !== day) continue;
      // Una sola vez por evento y día, aunque el programador corra cada minuto en varias réplicas.
      if (!(await this.redis.setHold(`push:hoy:${e.id}:${day}`, '1', 2 * 86400))) continue;
      // Se parte de los teléfonos y no de las compras: con más de 32,767 compras la consulta fallaba y nadie recibía
      // el aviso del día. La página sigue por `gt` y no por cursor: `deliver` borra los teléfonos dados de baja.
      sent += await this.notifyBuyers(e, {
        title: `Hoy es ${e.title}`,
        body: 'Tu boleto está en la app. Abre tu QR en la entrada; cambia cada pocos segundos.',
      });
    }
    return sent;
  }

  /** A cada teléfono que tiene una compra vigente del evento; al tocar el aviso se abre esa compra. */
  async notifyBuyers(
    event: { id: string; organizationId: string },
    message: { title: string; body: string },
  ): Promise<number> {
    let sent = 0;
    let after: string | undefined;
    for (;;) {
      const devices = await this.prisma.pushDevice.findMany({
        where: { organizationId: { in: [event.organizationId, APP_ORG] }, publicIds: { isEmpty: false }, token: { gt: after } },
        select: { token: true, platform: true, publicIds: true },
        orderBy: { token: 'asc' },
        take: DEVICE_PAGE,
      });
      const paid = await this.prisma.order.findMany({
        where: { eventId: event.id, status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] }, publicId: { in: [...new Set(devices.flatMap((d) => d.publicIds))] } },
        select: { publicId: true },
      });
      const paidSet = new Set(paid.map((o) => o.publicId));
      for (const d of devices) {
        const publicId = d.publicIds.find((p) => paidSet.has(p));
        if (publicId) sent += await this.deliver([d], { ...message, data: { tipo: 'boleto', publicId } });
      }
      if (devices.length < DEVICE_PAGE) return sent;
      after = devices[devices.length - 1]!.token;
    }
  }

  /** Envía y borra los tokens que la tienda de apps ya no reconoce. */
  private async deliver(devices: { token: string; platform: string }[], m: PushMessage): Promise<number> {
    let ok = 0;
    const dead: string[] = [];
    for (const d of devices) {
      const r = await this.sender.send(d.platform, d.token, m);
      if (r === 'ok') ok += 1;
      else if (r === 'invalid-token') dead.push(d.token);
      else if (r === 'not-configured') {
        this.logger.warn(`push sin configurar para ${d.platform}: falta la llave en el servidor`);
        break;
      }
    }
    if (dead.length) await this.prisma.pushDevice.deleteMany({ where: { token: { in: dead } } });
    return ok;
  }
}
