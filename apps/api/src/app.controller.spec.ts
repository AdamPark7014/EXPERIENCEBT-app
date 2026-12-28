import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './modules/prisma/prisma.service';
import { RedisService } from './common/redis.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        // Sin base ni Redis reales: el health solo pregunta «SELECT 1» y si Redis está listo.
        { provide: PrismaService, useValue: { $queryRaw: async () => [{ '?column?': 1 }], paymentGatewayAccount: { findMany: async () => [] } } },
        { provide: RedisService, useValue: { isReady: true } },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('health', () => {
    it('returns health status', async () => {
      const result = await appController.getHealth();
      expect(result.status).toBe('ok');
      expect(result.service).toBe('boletera-api');
    });
  });
});


