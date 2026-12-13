import { Module } from '@nestjs/common';
import { PaymentGatewayService } from './payment-gateway.service';

/** Aparte de PaymentModule para que órdenes y pagos la usen sin ciclos. */
@Module({
  providers: [PaymentGatewayService],
  exports: [PaymentGatewayService],
})
export class PaymentGatewayModule {}
