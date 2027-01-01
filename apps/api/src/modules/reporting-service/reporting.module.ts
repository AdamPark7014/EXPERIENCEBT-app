import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationModule } from '../notification/notification.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ReportScheduleController } from './report-schedule.controller';
import { ReportScheduleService } from './report-schedule.service';
import { ReportingController } from './reporting.controller';
import { ReportingService } from './reporting.service';

@Module({
  imports: [PrismaModule, AuthModule, NotificationModule],
  controllers: [ReportScheduleController, ReportingController],
  providers: [ReportingService, ReportScheduleService],
  exports: [ReportingService],
})
export class ReportingModule {}
