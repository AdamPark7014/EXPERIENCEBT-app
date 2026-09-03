import { Module } from '@nestjs/common';
import { ScanApiKeyGuard } from './scan-api-key.guard';
import { ScanController } from './scan.controller';
import { ScanService } from './scan.service';

@Module({
  controllers: [ScanController],
  providers: [ScanService, ScanApiKeyGuard],
  exports: [ScanService],
})
export class ScanModule {}
