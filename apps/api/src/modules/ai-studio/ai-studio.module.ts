import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { TenantModule } from '../tenant/tenant.module';
import { VenueLayoutModule } from '../venue-layout/venue-layout.module';
import { AiStudioController } from './ai-studio.controller';
import { AltaArteService } from './alta/alta-arte.service';
import { BrandStudioService } from './brand/brand-studio.service';
import { DomainAutomationService } from './domains/domain-automation.service';
import { LlmClientService } from './llm/llm-client.service';
import { EventMapController } from './map/event-map.controller';
import { EventMapStudioService } from './map/event-map-studio.service';
import { MapStudioService } from './map/map-studio.service';
import { PageStudioService } from './page/page-studio.service';

/**
 * Estudio con IA: mapas desde texto/imagen, branding desde link/imagen y
 * dominios automáticos (DNS + rutas + vigencia + compra).
 */
@Module({
  imports: [PrismaModule, AuthModule, TenantModule, VenueLayoutModule],
  controllers: [AiStudioController, EventMapController],
  providers: [LlmClientService, AltaArteService, MapStudioService, EventMapStudioService, BrandStudioService, DomainAutomationService, PageStudioService],
  exports: [LlmClientService, DomainAutomationService],
})
export class AiStudioModule {}
