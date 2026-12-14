import { Module } from '@nestjs/common';
import { AiStudioModule } from '../ai-studio/ai-studio.module';
import { AuthModule } from '../auth/auth.module';
import { PlatformController } from './platform.controller';
import { PlatformService } from './platform.service';

@Module({
  imports: [AuthModule, AiStudioModule],
  controllers: [PlatformController],
  providers: [PlatformService],
})
export class PlatformModule {}
