import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { TenantAssetsService } from './tenant-assets.service';
import { TenantAssetsController } from './tenant-assets.controller';
import { TenantController } from './tenant.controller';
import { TenantScopeService } from './tenant-scope.service';
import { TenantService } from './tenant.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [TenantController, TenantAssetsController],
  providers: [TenantService, TenantScopeService, TenantAssetsService],
  exports: [TenantService, TenantScopeService, TenantAssetsService],
})
export class TenantModule {}
