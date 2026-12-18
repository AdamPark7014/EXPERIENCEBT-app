import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { VenueCatalogModule } from '../venue-catalog/venue-catalog.module';
import { TenantAssetsService } from './tenant-assets.service';
import { TenantAssetsController } from './tenant-assets.controller';
import { ClientEventsController } from './client-events.controller';
import { TenantController } from './tenant.controller';
import { TenantScopeService } from './tenant-scope.service';
import { TenantService } from './tenant.service';
import { StorefrontPageService } from './storefront-page.service';

@Module({
  imports: [PrismaModule, AuthModule, VenueCatalogModule],
  controllers: [TenantController, TenantAssetsController, ClientEventsController],
  providers: [TenantService, TenantScopeService, TenantAssetsService, StorefrontPageService],
  exports: [TenantService, TenantScopeService, TenantAssetsService, StorefrontPageService],
})
export class TenantModule {}
