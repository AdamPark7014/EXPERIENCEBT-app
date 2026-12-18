import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PaymentService } from './payment.service';

const CADA_MS = 30_000;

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

  private async vuelta() {
    if (this.corriendo) return;
    this.corriendo = true;
    try {
      const r = await this.payments.reconcileCentumPay();
      if (r.completed || r.failed) {
        this.logger.log(`CentumPay: ${r.completed} pagadas, ${r.failed} rechazadas de ${r.checked}`);
      }
    } catch (error) {
      this.logger.warn(`CentumPay conciliación: ${error instanceof Error ? error.message : error}`);
    } finally {
      this.corriendo = false;
    }
  }
}
