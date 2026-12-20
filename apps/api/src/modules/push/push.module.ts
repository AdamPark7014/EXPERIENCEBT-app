import { Module } from '@nestjs/common';
import { TenantModule } from '../tenant/tenant.module';
import { PushController } from './push.controller';
import { PushService } from './push.service';

@Module({
  imports: [TenantModule],
  controllers: [PushController],
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
