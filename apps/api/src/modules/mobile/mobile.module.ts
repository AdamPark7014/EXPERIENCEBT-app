import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { TenantModule } from '../tenant/tenant.module';
import { MobileController } from './mobile.controller';
import { MobileService } from './mobile.service';
import { MobileTeamService } from './mobile-team.service';

@Module({
  imports: [PrismaModule, AuthModule, TenantModule],
  controllers: [MobileController],
  providers: [MobileService, MobileTeamService],
})
export class MobileModule {}
