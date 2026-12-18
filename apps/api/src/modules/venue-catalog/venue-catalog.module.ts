import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { VenueLayoutModule } from '../venue-layout/venue-layout.module';
import { LlmClientService } from '../ai-studio/llm/llm-client.service';
import { VenueCatalogController } from './venue-catalog.controller';
import { VenueCatalogService } from './venue-catalog.service';

/**
 * Catálogo compartido de recintos (importado de Palco4): se elige al dar de alta un evento y su plano
 * se copia al recinto del cliente. LlmClientService va aquí propio (no tiene estado) para no importar
 * AiStudioModule, que ya importa TenantModule.
 */
@Module({
  imports: [PrismaModule, AuthModule, VenueLayoutModule],
  controllers: [VenueCatalogController],
  providers: [VenueCatalogService, LlmClientService],
  exports: [VenueCatalogService],
})
export class VenueCatalogModule {}
