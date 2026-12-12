import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { VirtualQueueController } from './virtual-queue.controller';
import { VirtualQueueService } from './virtual-queue.service';

@Module({
  imports: [PrismaModule],
  controllers: [VirtualQueueController],
  providers: [VirtualQueueService],
  exports: [VirtualQueueService],
})
export class VirtualQueueModule {}
