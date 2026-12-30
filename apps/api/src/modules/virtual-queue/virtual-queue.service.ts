import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { SalePhaseStatus, SalesChannel } from '@prisma/client';
import { resolveSaleStatus, type SaleWindowInput } from '@boletera/shared';
import { RedisService } from '../../common/redis.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { etaSeconds, parseQueueConfig, type QueueConfig } from './queue-config';
import { signQueueToken, verifyQueueToken, type QueuePass, type QueueTicket } from './queue-token';

/**
 * Libera turnos al ritmo configurado y devuelve [último turno emitido, último turno liberado].
 *
 * El ritmo se cobra sólo mientras hay gente esperando: con la fila vacía no se
 * acumula «crédito» y la siguiente persona entra casi de inmediato.
 */
const RELEASE_LUA = `
local now = tonumber(ARGV[1])
local rate = tonumber(ARGV[2])
local seq = tonumber(redis.call('GET', KEYS[1]) or '0')
local rel = tonumber(redis.call('GET', KEYS[2]) or '0')
local last = tonumber(redis.call('GET', KEYS[3]) or ARGV[1])
if rel >= seq then
  redis.call('SET', KEYS[3], now)
  return {seq, rel}
end
local step = 60000 / rate
local add = math.floor((now - last) / step)
if add > 0 then
  rel = math.min(seq, rel + add)
  redis.call('SET', KEYS[2], rel)
  if rel >= seq then
    redis.call('SET', KEYS[3], now)
  else
    redis.call('SET', KEYS[3], last + add * step)
  end
elseif redis.call('EXISTS', KEYS[3]) == 0 then
  redis.call('SET', KEYS[3], now)
end
return {seq, rel}
`;

const STAFF_ROLES = new Set(['TAQUILLA', 'PROMOTER', 'VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN']);
/** Las llaves viven dos días; una preventa no dura más. */
const KEY_TTL_SECONDS = 2 * 24 * 60 * 60;

export type QueueStatus =
  | { state: 'open' }
  | { state: 'waiting'; ticket: string; turn: number; ahead: number; etaSeconds: number; admitPerMinute: number }
  | { state: 'admitted'; ticket: string; turn: number; pass: string; passExpiresAt: string }
  | { state: 'expired'; turn: number };

/** Apartados que permite un mismo pase de la fila (agregar y cambiar boletos en el carrito). */
export const MAX_HOLDS_PER_PASS = 8;

@Injectable()
export class VirtualQueueService {
  private readonly logger = new Logger('VirtualQueue');
  private readonly configCache = new Map<string, { at: number; config: QueueConfig; sale: SaleWindowInput | null }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async config(eventId: string): Promise<QueueConfig> {
    return (await this.load(eventId)).config;
  }

  /** Ritmo y fechas de venta del evento, leídos hace menos de 15 s. */
  private async load(eventId: string) {
    const hit = this.configCache.get(eventId);
    if (hit && Date.now() - hit.at < 15_000) return hit;
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        metadata: true,
        status: true,
        startsAt: true,
        endsAt: true,
        announceAt: true,
        publishAt: true,
        salesStartAt: true,
        salesEndAt: true,
        salePhases: { where: { status: { not: SalePhaseStatus.CANCELLED } }, orderBy: { priority: 'asc' } },
      },
    });
    const fresh = {
      at: Date.now(),
      config: parseQueueConfig(event?.metadata),
      sale: event ? { ...event, phases: event.salePhases } : null,
    };
    this.configCache.set(eventId, fresh);
    return fresh;
  }

  /**
   * Antes de abrir la venta nadie toma turno: quien llega temprano recibe un lugar sin número (turno 0) y se forma
   * de verdad al abrir. Si no, un programa que se formara antes de la hora tendría su pase listo y se saltaría la fila.
   */
  private beforeOpening(eventId: string, sale: SaleWindowInput | null, config: QueueConfig): QueueStatus | null {
    if (!sale) return null;
    const now = Date.now();
    const status = resolveSaleStatus(sale, new Date(now));
    // Una preventa con código ya es venta: ahí la fila corre.
    if (status.canPurchase || status.gatedPhases.length || status.reason !== 'NOT_YET_ON_SALE') return null;
    const opensAt = status.nextChangeAt ? +new Date(status.nextChangeAt) : now + 60_000;
    return {
      state: 'waiting',
      ticket: signQueueToken({ k: 't', e: eventId, s: 0, i: now } satisfies QueueTicket),
      turn: 0,
      ahead: 0,
      etaSeconds: Math.max(1, Math.ceil((opensAt - now) / 1000)),
      admitPerMinute: config.admitPerMinute,
    };
  }

  private keys(eventId: string) {
    const base = `vq:${eventId}`;
    return { seq: `${base}:seq`, rel: `${base}:rel`, last: `${base}:last`, adm: `${base}:adm` };
  }

  /** [emitidos, liberados] o null si Redis no responde. */
  private async release(eventId: string, config: QueueConfig): Promise<[number, number] | null> {
    const k = this.keys(eventId);
    const out = await this.redis.eval(RELEASE_LUA, [k.seq, k.rel, k.last], [String(Date.now()), String(config.admitPerMinute)]);
    if (!Array.isArray(out)) return null;
    return [Number(out[0]), Number(out[1])];
  }

  /** Formarse: entrega un turno firmado. Si el evento no tiene fila, responde `open`. */
  async join(eventId: string): Promise<QueueStatus> {
    const { config, sale } = await this.load(eventId);
    if (!config.enabled) return { state: 'open' };
    const early = this.beforeOpening(eventId, sale, config);
    if (early) return early;
    const k = this.keys(eventId);
    const seqRaw = await this.redis.eval(
      `local s = redis.call('INCR', KEYS[1]); redis.call('EXPIRE', KEYS[1], ARGV[1]);
       redis.call('EXPIRE', KEYS[2], ARGV[1]); redis.call('EXPIRE', KEYS[3], ARGV[1]); redis.call('EXPIRE', KEYS[4], ARGV[1]); return s`,
      [k.seq, k.rel, k.last, k.adm],
      [String(KEY_TTL_SECONDS)],
    );
    if (seqRaw === null || seqRaw === undefined) {
      // Sin Redis la venta sigue abierta: mejor vender que tirar la preventa.
      this.logger.warn(`Redis no disponible: fila de ${eventId} abierta`);
      return { state: 'open' };
    }
    const turn = Number(seqRaw);
    const ticket = signQueueToken({ k: 't', e: eventId, s: turn, i: Date.now() } satisfies QueueTicket);
    return this.statusFor(eventId, config, ticket, turn);
  }

  /** Lugar en la fila; cuando toca, entrega el pase para apartar boletos. */
  async status(eventId: string, ticket: string | undefined): Promise<QueueStatus> {
    const config = await this.config(eventId);
    if (!config.enabled) return { state: 'open' };
    const t = verifyQueueToken<QueueTicket>(ticket, 't');
    // El turno 0 se dio antes de abrir: al abrir, toma su número.
    if (!t || t.e !== eventId || t.s < 1) return this.join(eventId);
    return this.statusFor(eventId, config, ticket!, t.s);
  }

  private async statusFor(eventId: string, config: QueueConfig, ticket: string, turn: number): Promise<QueueStatus> {
    const counts = await this.release(eventId, config);
    if (!counts) return { state: 'open' };
    const [, released] = counts;
    if (turn > released) {
      const ahead = turn - released - 1;
      return {
        state: 'waiting',
        ticket,
        turn,
        ahead,
        etaSeconds: etaSeconds(ahead + 1, config.admitPerMinute),
        admitPerMinute: config.admitPerMinute,
      };
    }
    // Primera vez que se ve admitido: fija la hora para que el pase no se renueve solo.
    const k = this.keys(eventId);
    const admittedRaw = await this.redis.eval(
      `redis.call('HSETNX', KEYS[1], ARGV[1], ARGV[2]); return redis.call('HGET', KEYS[1], ARGV[1])`,
      [k.adm],
      [String(turn), String(Date.now())],
    );
    const admittedAt = Number(admittedRaw ?? Date.now());
    const expiresAt = admittedAt + config.passMinutes * 60_000;
    if (expiresAt <= Date.now()) return { state: 'expired', turn };
    const pass = signQueueToken({ k: 'p', e: eventId, s: turn, x: expiresAt } satisfies QueuePass);
    return { state: 'admitted', ticket, turn, pass, passExpiresAt: new Date(expiresAt).toISOString() };
  }

  /**
   * Compuerta de los apartados en línea. El personal (taquilla, promotor, admin) no hace
   * fila; el header `x-channel: TAQUILLA` sin sesión de personal no la salta.
   */
  async assertCanHold(
    eventId: string,
    pass: string | undefined,
    _channel: SalesChannel,
    user?: Pick<AuthenticatedUser, 'role'>,
  ): Promise<void> {
    if (user?.role && STAFF_ROLES.has(user.role)) return;
    const config = await this.config(eventId);
    if (!config.enabled) return;
    const p = verifyQueueToken<QueuePass>(pass, 'p');
    if (!p || p.e !== eventId) {
      throw new ForbiddenException({
        code: 'QUEUE_REQUIRED',
        message: 'Hay mucha demanda: entra a la fila virtual para comprar.',
      });
    }
    if (p.x <= Date.now()) {
      throw new ForbiddenException({
        code: 'QUEUE_PASS_EXPIRED',
        message: 'Tu turno para comprar venció. Vuelve a formarte en la fila.',
      });
    }
    // Un pase es de una persona: antes servía para apartados ilimitados mientras durara, así
    // que un solo turno alcanzaba para muchos bots. Se cuentan los apartados de cada turno.
    const used = await this.redis.eval(
      `local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('PEXPIREAT', KEYS[1], ARGV[1]) end; return n`,
      [`${this.keys(eventId).adm}:uses:${p.s}`],
      [String(p.x + 60_000)],
    );
    if (typeof used === 'number' && used > MAX_HOLDS_PER_PASS) {
      throw new ForbiddenException({
        code: 'QUEUE_PASS_USED',
        message: 'Ya usaste tu turno. Vuelve a formarte en la fila para apartar más boletos.',
      });
    }
  }
}
