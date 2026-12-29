import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationModule } from '../notification/notification.module';
import { PaymentModule } from '../payment/payment.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { EventRefundsService } from './event-refunds.service';
import { EventSourcesService } from './event-sources.service';

@Module({
  imports: [AuthModule, PaymentModule, NotificationModule],
  controllers: [AdminController],
  providers: [AdminService, EventRefundsService, EventSourcesService],
  exports: [AdminService],
})
export class AdminModule {}
