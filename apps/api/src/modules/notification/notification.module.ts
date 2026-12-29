import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { BUYER_NOTICE_QUEUE } from '../event-scheduling/buyer-notice.service';
import { MailService } from './mail.service';
import { NOTIFICATION_QUEUE, NotificationService } from './notification.service';
import { NotificationProcessor } from './notification.processor';
import { TicketPdfService } from './ticket-pdf.service';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    // Todas las filas en un solo registro: con dos, @nestjs/bull conecta dos veces cada procesador y la API no arranca.
    BullModule.registerQueue({ name: NOTIFICATION_QUEUE }, { name: BUYER_NOTICE_QUEUE }),
  ],
  providers: [NotificationService, NotificationProcessor, MailService, TicketPdfService],
  exports: [BullModule, NotificationService, TicketPdfService, MailService],
})
export class NotificationModule {}


