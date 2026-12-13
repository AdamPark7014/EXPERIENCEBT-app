import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { MetricsService } from './metrics.service';
import { MetricsController } from './metrics.controller';
import { MetricsCacheService } from './metrics-cache.service';

@Module({
  // AuthModule: JwtAuthGuard necesita EventScopeGuard (sin él, 500 en el panel del promotor, 13-12-2026).
  imports: [AuthModule, PrismaModule],
  controllers: [MetricsController],
  providers: [MetricsService, MetricsCacheService],
  exports: [MetricsService],
})
export class MetricsModule {}
