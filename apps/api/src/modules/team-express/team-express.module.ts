import { Module } from '@nestjs/common';
import { AiStudioModule } from '../ai-studio/ai-studio.module';
import { AuthModule } from '../auth/auth.module';
import { TeamExpressController } from './team-express.controller';
import { TeamExpressService } from './team-express.service';

@Module({
  imports: [AuthModule, AiStudioModule],
  controllers: [TeamExpressController],
  providers: [TeamExpressService],
})
export class TeamExpressModule {}
