import { Module } from '@nestjs/common';
import { AiStudioModule } from '../ai-studio/ai-studio.module';
import { AuthModule } from '../auth/auth.module';
import { TenantModule } from '../tenant/tenant.module';
import { AssistantAdminController } from './assistant-admin.controller';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [AuthModule, AiStudioModule, TenantModule],
  controllers: [AssistantController, AssistantAdminController],
  providers: [AssistantService],
  exports: [AssistantService],
})
export class AssistantModule {}
