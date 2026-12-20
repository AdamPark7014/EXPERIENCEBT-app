import { Module } from '@nestjs/common';
import { AiStudioModule } from '../ai-studio/ai-studio.module';
import { TenantModule } from '../tenant/tenant.module';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [AiStudioModule, TenantModule],
  controllers: [AssistantController],
  providers: [AssistantService],
  exports: [AssistantService],
})
export class AssistantModule {}
