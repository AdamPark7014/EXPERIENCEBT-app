import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PaymentService } from './payment.service';

const CADA_MS = 30_000;
/** Con mucha venta sigue revisando los cobros recientes hasta agotar este tiempo; así 1,000 pendientes no esperan minutos. */
const PRESUPUESTO_MS = 25_000;
/** Compradores esperando en pantalla: consultas a la vez, y menos durante un minuto si CentumPay está fallando. */
const ESPERANDO_A_LA_VEZ = 20;
const ESPERANDO_CON_FALLAS = 5;
const CALMA_TRAS_FALLA_MS = 60_000;
/** Cada cuánto se repite la de una misma compra: quien no ha pagado va cediendo el lugar a quien acaba de volver. */
const ESPERANDO_CADA_MS = [8_000, 8_000, 15_000, 30_000];
const ESPERANDO_TRAS_ERROR_MS = 30_000;

/**
 * Conciliación de CentumPay dentro del api (no depende del worker): cada 30 s
 * pregunta a CentumPay por los cobros pendientes de las últimas 6 horas.
 *
 * Quien ya volvió del banco no espera su turno entre los carritos abandonados: su pantalla pregunta por su compra y esa
 * se revisa aparte, de inmediato, llegue o no el aviso de CentumPay.
 */
@Injectable()
export class CentumPayReconcileService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CentumPayReconcileService.name);
  private timer: NodeJS.Timeout | null = null;
  private corriendo = false;
  private filaTimer: NodeJS.Timeout | null = null;
  private atendiendo = 0;
  private readonly fila = new Set<string>();
  private ultimaFalla = -Infinity;
  /** Desde cuándo se puede volver a preguntar por cada compra, y cuántas veces se ha preguntado. */
  private readonly proxima = new Map<string, { at: number; veces: number }>();

  constructor(private readonly payments: PaymentService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.CENTUMPAY_RECONCILE === '0') return;
    this.timer = setInterval(() => void this.vuelta(), CADA_MS);
    this.timer.unref?.();
    // La fila se atiende desde aquí y no desde la petición del comprador, que trae el contexto de su tienda.
    this.filaTimer = setInterval(() => this.atenderFila(), 500);
    this.filaTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.filaTimer) clearInterval(this.filaTimer);
  }

  /** La pantalla del comprador preguntó por una compra que sigue pendiente. */
  esperando(publicId: string) {
    if ((this.proxima.get(publicId)?.at ?? 0) <= Date.now()) this.fila.add(publicId);
  }

  atenderFila() {
    const now = Date.now();
    if (this.proxima.size > 5_000) {
      for (const [id, { at }] of this.proxima) if (at <= now) this.proxima.delete(id);
    }
    for (const publicId of this.fila) {
      const cupo = now - this.ultimaFalla < CALMA_TRAS_FALLA_MS ? ESPERANDO_CON_FALLAS : ESPERANDO_A_LA_VEZ;
      if (this.atendiendo >= cupo) return;
      const veces = this.proxima.get(publicId)?.veces ?? 0;
      this.fila.delete(publicId);
      this.proxima.set(publicId, { at: Infinity, veces });
      this.atendiendo += 1;
      void this.payments
        .reconcileCentumPayOrder(publicId)
        .catch(() => 'error' as const)
        .then((outcome) => {
          this.atendiendo -= 1;
          if (outcome === 'error') this.ultimaFalla = Date.now();
          const pausa = outcome === 'error' ? ESPERANDO_TRAS_ERROR_MS : ESPERANDO_CADA_MS[Math.min(veces, ESPERANDO_CADA_MS.length - 1)];
          this.proxima.set(publicId, { at: Date.now() + pausa, veces: veces + 1 });
          this.atenderFila();
        });
    }
  }

  async vuelta() {
    if (this.corriendo) return;
    this.corriendo = true;
    try {
      const inicio = new Date();
      let r = await this.payments.reconcileCentumPay();
      const total = { checked: r.checked, completed: r.completed, failed: r.failed };
      while (r.more && Date.now() - inicio.getTime() < PRESUPUESTO_MS) {
        r = await this.payments.reconcileCentumPay(60, { onlyFresh: true, uncheckedSince: inicio });
        total.checked += r.checked;
        total.completed += r.completed;
        total.failed += r.failed;
      }
      if (total.completed || total.failed) {
        this.logger.log(`CentumPay: ${total.completed} pagadas, ${total.failed} rechazadas de ${total.checked}`);
      }
    } catch (error) {
      this.logger.warn(`CentumPay conciliación: ${error instanceof Error ? error.message : error}`);
    } finally {
      this.corriendo = false;
    }
  }
}
