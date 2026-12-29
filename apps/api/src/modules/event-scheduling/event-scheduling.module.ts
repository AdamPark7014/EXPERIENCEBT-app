import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationModule } from '../notification/notification.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PushModule } from '../push/push.module';
import { BuyerNoticeProcessor } from './buyer-notice.processor';
import { BuyerNoticeService } from './buyer-notice.service';
import { EventSchedulingController } from './event-scheduling.controller';
import { EventSchedulingService } from './event-scheduling.service';
import { SaleWindowService } from './sale-window.service';

@Module({
  imports: [PrismaModule, AuthModule, PushModule, NotificationModule],
  controllers: [EventSchedulingController],
  providers: [EventSchedulingService, SaleWindowService, BuyerNoticeService, BuyerNoticeProcessor],
  exports: [EventSchedulingService, SaleWindowService],
})
export class EventSchedulingModule {}
