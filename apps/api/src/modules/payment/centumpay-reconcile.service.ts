import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PaymentService } from './payment.service';

const CADA_MS = 30_000;
/** Con mucha venta sigue revisando los cobros recientes hasta agotar este tiempo; así 1,000 pendientes no esperan minutos. */
const PRESUPUESTO_MS = 25_000;

/**
 * Conciliación de CentumPay dentro del api (no depende del worker): cada 30 s
 * pregunta a CentumPay por los cobros pendientes de las últimas 6 horas.
 */
@Injectable()
export class CentumPayReconcileService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CentumPayReconcileService.name);
  private timer: NodeJS.Timeout | null = null;
  private corriendo = false;

  constructor(private readonly payments: PaymentService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.CENTUMPAY_RECONCILE === '0') return;
    this.timer = setInterval(() => void this.vuelta(), CADA_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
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
