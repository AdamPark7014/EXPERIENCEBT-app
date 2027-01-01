import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ChannelManagementModule } from '../channel-management/channel-management.module';
import { FraudModule } from '../fraud/fraud.module';
import { InventoryModule } from '../inventory/inventory.module';
import { OrdersModule } from '../orders/orders.module';
import { PaymentGatewayModule } from '../payment/payment-gateway.module';
import { PricingModule } from '../pricing/pricing.module';
import { PrismaModule } from '../prisma/prisma.module';
import { TenantModule } from '../tenant/tenant.module';
import { VirtualQueueModule } from '../virtual-queue/virtual-queue.module';
import { SeasonController } from './season.controller';
import { SeasonOnlineService } from './season-online.service';
import { SeasonService } from './season.service';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    TenantModule,
    InventoryModule,
    VirtualQueueModule,
    ChannelManagementModule,
    FraudModule,
    PricingModule,
    OrdersModule,
    PaymentGatewayModule,
  ],
  controllers: [SeasonController],
  providers: [SeasonService, SeasonOnlineService],
  exports: [SeasonService],
})
export class SeasonModule {}
