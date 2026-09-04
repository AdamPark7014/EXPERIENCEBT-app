import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AccessController } from './access.controller';
import { AccessScanReportService } from './access-scan-report.service';
import { AccessService } from './access.service';
import { AccessZonesController } from './access-zones.controller';
import { AccessZonesService } from './access-zones.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AccessController, AccessZonesController],
  providers: [AccessService, AccessZonesService, AccessScanReportService],
  exports: [AccessService, AccessZonesService, AccessScanReportService],
})
export class AccessModule {}
