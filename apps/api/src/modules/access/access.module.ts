import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AccessController } from './access.controller';
import { AccessService } from './access.service';
import { AccessZonesController } from './access-zones.controller';
import { AccessZonesService } from './access-zones.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AccessController, AccessZonesController],
  providers: [AccessService, AccessZonesService],
  exports: [AccessService, AccessZonesService],
})
export class AccessModule {}
