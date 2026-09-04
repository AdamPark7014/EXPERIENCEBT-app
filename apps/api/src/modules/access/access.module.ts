import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AccessController } from './access.controller';
import { AccessScanReportService } from './access-scan-report.service';
import { AccessService } from './access.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AccessController],
  providers: [AccessService, AccessScanReportService],
  exports: [AccessService, AccessScanReportService],
})
export class AccessModule {}
