import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { CampaignExecutionModule } from '../campaign-execution/campaign-execution.module';
import { ChannelManagementModule } from '../channel-management/channel-management.module';
import { FraudModule } from '../fraud/fraud.module';
import { InventoryModule } from '../inventory/inventory.module';
import { NotificationModule } from '../notification/notification.module';
import { PaymentGatewayModule } from '../payment/payment-gateway.module';
import { PaymentModule } from '../payment/payment.module';
import { PricingModule } from '../pricing/pricing.module';
import { TenantModule } from '../tenant/tenant.module';
import { OrderRecoveryService } from './order-recovery.service';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [
    AuthModule,
    BillingModule,
    CampaignExecutionModule,
    ChannelManagementModule,
    PricingModule,
    TenantModule,
    FraudModule,
    NotificationModule,
    PaymentGatewayModule,
    PaymentModule,
    forwardRef(() => InventoryModule),
  ],
  controllers: [OrdersController],
  providers: [OrdersService, OrderRecoveryService],
  exports: [OrdersService],
})
export class OrdersModule {}
