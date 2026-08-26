import { Module } from '@nestjs/common';
import { BadgeService } from '../badges/badge.service';
import { MailService } from './mail.service';

@Module({
  providers: [MailService, BadgeService],
  exports: [MailService, BadgeService],
})
export class MailModule {}
