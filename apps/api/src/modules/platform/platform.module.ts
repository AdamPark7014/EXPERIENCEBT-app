import { Module } from '@nestjs/common';
import { AiStudioModule } from '../ai-studio/ai-studio.module';
import { AuthModule } from '../auth/auth.module';
import { PaymentGatewayModule } from '../payment/payment-gateway.module';
import { TenantModule } from '../tenant/tenant.module';
import { NotificationModule } from '../notification/notification.module';
import { LaunchService } from './launch.service';
import { PlatformController } from './platform.controller';
import { PlatformService } from './platform.service';

@Module({
  imports: [AuthModule, AiStudioModule, TenantModule, PaymentGatewayModule, NotificationModule],
  controllers: [PlatformController],
  providers: [PlatformService, LaunchService],
})
export class PlatformModule {}
