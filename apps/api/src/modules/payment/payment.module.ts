import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { CampaignExecutionModule } from '../campaign-execution/campaign-execution.module';
import { NotificationModule } from '../notification/notification.module';
import { PrismaModule } from '../prisma/prisma.module';
import { BanorteReconciliationService } from './banorte-reconciliation.service';
import { CentumPayReconcileService } from './centumpay-reconcile.service';
import { PaymentGatewayController } from './payment-gateway.controller';
import { PaymentGatewayModule } from './payment-gateway.module';
import { TenantModule } from '../tenant/tenant.module';
import { PaymentService } from './payment.service';
import { PaymentController } from './payment.controller';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AuthModule,
    NotificationModule,
    CampaignExecutionModule,
    PaymentGatewayModule,
    TenantModule,
  ],
  controllers: [PaymentController, PaymentGatewayController],
  providers: [PaymentService, BanorteReconciliationService, CentumPayReconcileService],
  exports: [PaymentService, BanorteReconciliationService, CentumPayReconcileService],
})
export class PaymentModule {}
