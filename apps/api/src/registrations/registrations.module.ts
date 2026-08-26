import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { ScanApiKeyGuard } from '../scan/scan-api-key.guard';
import { RegistrationsController } from './registrations.controller';
import { RegistrationsService } from './registrations.service';

@Module({
  imports: [MailModule],
  controllers: [RegistrationsController],
  providers: [RegistrationsService, ScanApiKeyGuard],
  exports: [RegistrationsService],
})
export class RegistrationsModule {}
