import { Injectable, Logger } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { createHash } from 'crypto';
import { RedisService } from '../../common/redis.service';
import { NotificationService } from '../notification/notification.service';
import { PrismaService } from '../prisma/prisma.service';

/** Compras que lista el correo como máximo (las más recientes). */
export const RECOVER_MAX_ORDERS = 10;
/** Un mismo correo recibe sus enlaces una vez cada 15 min, venga de la IP que venga. */
export const RECOVER_EMAIL_COOLDOWN_SEC = 15 * 60;
/** Y como mucho 3 veces al día: el límite por IP es laxo (NAT de operador) y este manda. */
export const RECOVER_EMAIL_DAILY_MAX = 3;
const DAY_SEC = 86_400;
/** Correos de relleno de taquilla: nunca se escriben. */
const POS_PLACEHOLDER_DOMAIN = '@pos.boletera.local';
const MEMORY_MAX_ENTRIES = 20_000;
/** INCR + EXPIRE en un solo paso: el contador nunca queda sin caducidad. */
const DAILY_COUNT_LUA =
  "local n = redis.call('INCR', KEYS[1]) if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return n";

/** Nombre del error y código de Prisma, nunca el mensaje (puede llevar el correo). */
function errorTag(error: unknown): string {
  if (!(error instanceof Error)) return typeof error;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? `${error.name} ${code}` : error.name;
}

/**
 * «Recuperar mis boletos»: manda al comprador un solo correo con el enlace «Ver mis
 * boletos» (y una llave nueva) de cada compra completada con ese correo en la
 * organización del host. Nunca dice si hubo compras: el que pide solo sabe que, si
 * las hay, llegan al buzón de quien compró.
 */
@Injectable()
export class OrderRecoveryService {
  private readonly logger = new Logger(OrderRecoveryService.name);
  /** Respaldo de la espera por correo si Redis no está (una sola instancia). */
  private readonly memory = new Map<string, number>();
  /** Respaldo del tope diario si Redis no está. */
  private readonly memoryDaily = new Map<string, { count: number; until: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Arranca el reenvío sin hacer esperar la respuesta: así el tiempo de respuesta no
   * revela si el correo tiene compras.
   */
  request(organizationId: string | null, rawEmail: string): void {
    void this.recover(organizationId, rawEmail).catch((error: unknown) => {
      this.logger.error(`Recover failed for org ${organizationId ?? 'app'}: ${errorTag(error)}`);
    });
  }

  /**
   * Devuelve cuántas compras lleva el correo encolado (solo para pruebas y registro). Sin organización (la app
   * ExperienceBT) junta las compras de todos los clientes: el correo solo le llega a quien compró.
   */
  async recover(orgId: string | null, rawEmail: string): Promise<number> {
    const organizationId = orgId ?? 'app';
    const email = rawEmail.trim().toLowerCase();
    if (!email || email.endsWith(POS_PLACEHOLDER_DOMAIN)) return 0;

    const hash = createHash('sha256').update(`${organizationId}:${email}`).digest('hex');
    if (!(await this.claimCooldown(hash))) {
      this.logger.log(`Recover skipped for org ${organizationId}: cooldown`);
      return 0;
    }
    if (!(await this.claimDaily(hash))) {
      this.logger.log(`Recover skipped for org ${organizationId}: daily cap`);
      return 0;
    }

    const orders = await this.prisma.order.findMany({
      where: {
        ...(orgId ? { organizationId: orgId } : {}),
        buyerEmail: { equals: email, mode: 'insensitive' },
        // Reembolso parcial: los boletos que quedan siguen entrando.
        status: { in: [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED] },
        // El titular ya entró: el correo está cerrado (el procesador también lo salta).
        emailDeliveryBlocked: false,
      },
      orderBy: { createdAt: 'desc' },
      take: RECOVER_MAX_ORDERS,
      select: { id: true, buyerEmail: true, buyerName: true },
    });
    if (orders.length === 0) {
      this.logger.log(`Recover for org ${organizationId}: no orders`);
      return 0;
    }

    // Un solo correo, a la dirección tal como la escribió el comprador en su compra más reciente.
    const name = orders.find((o) => o.buyerName?.trim())?.buyerName?.trim() || 'Cliente';
    await this.notifications.enqueueOrderRecovery(
      orders.map((o) => o.id),
      orders[0].buyerEmail.trim(),
      name,
    );
    this.logger.log(`Recover for org ${organizationId}: 1 email with ${orders.length} order(s) queued`);
    return orders.length;
  }

  /** true si este correo puede pedir sus enlaces ahora (y deja corriendo la espera). */
  private async claimCooldown(hash: string): Promise<boolean> {
    const key = `orders:recover:${hash}`;
    if (this.redis.isReady) {
      try {
        const ok = await this.redis.setHold(key, '1', RECOVER_EMAIL_COOLDOWN_SEC);
        if (ok) return true;
        // `false` con Redis arriba es «ya hay espera». Si Redis se cayó entre la
        // comprobación y la llamada, setHold también da false: entonces manda la memoria.
        if (this.redis.isReady) return false;
      } catch {
        // Redis falló a media petición: sigue con la memoria.
      }
    }
    const now = Date.now();
    const until = this.memory.get(key);
    if (until && until > now) return false;
    this.pruneMemory(now);
    this.memory.set(key, now + RECOVER_EMAIL_COOLDOWN_SEC * 1000);
    return true;
  }

  /** true mientras este correo no haya pasado de [RECOVER_EMAIL_DAILY_MAX] envíos en 24 h. */
  private async claimDaily(hash: string): Promise<boolean> {
    const key = `orders:recover:day:${hash}`;
    if (this.redis.isReady) {
      try {
        const n = await this.redis.eval(DAILY_COUNT_LUA, [key], [String(DAY_SEC)]);
        if (typeof n === 'number') return n <= RECOVER_EMAIL_DAILY_MAX;
      } catch {
        // Redis falló a media petición: sigue con la memoria.
      }
    }
    const now = Date.now();
    const entry = this.memoryDaily.get(key);
    if (entry && entry.until > now) {
      entry.count += 1;
      return entry.count <= RECOVER_EMAIL_DAILY_MAX;
    }
    this.pruneMemory(now);
    this.memoryDaily.set(key, { count: 1, until: now + DAY_SEC * 1000 });
    return true;
  }

  private pruneMemory(now: number): void {
    if (this.memory.size >= MEMORY_MAX_ENTRIES) {
      for (const [key, until] of this.memory) {
        if (until <= now) this.memory.delete(key);
      }
      if (this.memory.size >= MEMORY_MAX_ENTRIES) this.memory.clear();
    }
    if (this.memoryDaily.size >= MEMORY_MAX_ENTRIES) {
      for (const [key, entry] of this.memoryDaily) {
        if (entry.until <= now) this.memoryDaily.delete(key);
      }
      if (this.memoryDaily.size >= MEMORY_MAX_ENTRIES) this.memoryDaily.clear();
    }
  }
}
