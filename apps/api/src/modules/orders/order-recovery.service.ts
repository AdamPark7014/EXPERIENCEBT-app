import { Injectable, Logger } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { createHash } from 'crypto';
import { RedisService } from '../../common/redis.service';
import { NotificationService } from '../notification/notification.service';
import { PrismaService } from '../prisma/prisma.service';

/** Compras que se reenvían como máximo por petición (las más recientes). */
export const RECOVER_MAX_ORDERS = 10;
/** Un mismo correo recibe sus enlaces una vez cada 15 min, venga de la IP que venga. */
export const RECOVER_EMAIL_COOLDOWN_SEC = 15 * 60;
/** Correos de relleno de taquilla: nunca se escriben. */
const POS_PLACEHOLDER_DOMAIN = '@pos.boletera.local';
const MEMORY_MAX_ENTRIES = 20_000;

/**
 * «Recuperar mis boletos»: reenvía al comprador el correo de compra (con su enlace
 * «Ver mis boletos» y una llave nueva) de cada compra completada con ese correo en
 * la organización del host. Nunca dice si hubo compras: el que pide solo sabe que,
 * si las hay, llegan al buzón de quien compró.
 */
@Injectable()
export class OrderRecoveryService {
  private readonly logger = new Logger(OrderRecoveryService.name);
  /** Respaldo de la espera por correo si Redis no está (una sola instancia). */
  private readonly memory = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Arranca el reenvío sin hacer esperar la respuesta: así el tiempo de respuesta no
   * revela si el correo tiene compras.
   */
  request(organizationId: string, rawEmail: string): void {
    void this.recover(organizationId, rawEmail).catch((error: unknown) => {
      this.logger.error(
        `Recover failed for org ${organizationId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  /** Devuelve cuántas compras se encolaron (solo para pruebas y registro). */
  async recover(organizationId: string, rawEmail: string): Promise<number> {
    const email = rawEmail.trim().toLowerCase();
    if (!email || email.endsWith(POS_PLACEHOLDER_DOMAIN)) return 0;

    if (!(await this.claimCooldown(organizationId, email))) {
      this.logger.log(`Recover skipped for org ${organizationId}: cooldown`);
      return 0;
    }

    const orders = await this.prisma.order.findMany({
      where: {
        organizationId,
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

    for (const order of orders) {
      await this.notifications.enqueueOrderConfirmation(
        order.id,
        order.buyerEmail.trim(),
        order.buyerName || 'Cliente',
      );
    }
    this.logger.log(`Recover for org ${organizationId}: ${orders.length} order email(s) queued`);
    return orders.length;
  }

  /** true si este correo puede pedir sus enlaces ahora (y deja corriendo la espera). */
  private async claimCooldown(organizationId: string, email: string): Promise<boolean> {
    const key = `orders:recover:${createHash('sha256').update(`${organizationId}:${email}`).digest('hex')}`;
    if (this.redis.isReady) {
      try {
        return await this.redis.setHold(key, '1', RECOVER_EMAIL_COOLDOWN_SEC);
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

  private pruneMemory(now: number): void {
    if (this.memory.size < MEMORY_MAX_ENTRIES) return;
    for (const [key, until] of this.memory) {
      if (until <= now) this.memory.delete(key);
    }
    if (this.memory.size >= MEMORY_MAX_ENTRIES) this.memory.clear();
  }
}
