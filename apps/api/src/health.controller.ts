import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import IORedis from 'ioredis';
import { PrismaService } from './prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @SkipThrottle()
  async check(): Promise<{ ok: boolean; db: boolean; redis: boolean | null }> {
    const db = await this.checkDb();
    const redis = await this.checkRedis();
    const ok = db && (redis === null || redis === true);
    return { ok, db, redis };
  }

  private async checkDb(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  /** Returns `null` when REDIS_URL is unset; otherwise ping result. */
  private async checkRedis(): Promise<boolean | null> {
    const redisUrl = this.config.get<string>('REDIS_URL');
    if (!redisUrl) return null;

    const client = new IORedis(redisUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      enableOfflineQueue: false,
      lazyConnect: true,
    });
    try {
      await client.connect();
      const pong = await client.ping();
      return pong === 'PONG';
    } catch {
      return false;
    } finally {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    }
  }
}
