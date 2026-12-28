import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PosAccessService } from '../taquilla-pos/pos-access.service';
import { PrintingController } from './printing.controller';
import { PrintingService } from './printing.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [PrintingController],
  providers: [PrintingService, PosAccessService],
})
export class PrintingModule {}
