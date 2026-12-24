import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TenantModule } from '../tenant/tenant.module';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';
import { MarketplaceController } from './marketplace.controller';
import { MarketplaceService } from './marketplace.service';

@Module({
  imports: [AuthModule, TenantModule],
  controllers: [DiscoveryController, MarketplaceController],
  providers: [DiscoveryService, MarketplaceService],
  exports: [DiscoveryService],
})
export class DiscoveryModule {}


