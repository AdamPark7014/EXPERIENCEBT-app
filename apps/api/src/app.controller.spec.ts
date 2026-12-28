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

    it('cuenta la CentumPay del servidor aunque no haya cuentas en el panel', async () => {
      const before = { ...process.env };
      Object.assign(process.env, {
        CENTUMPAY_API_KEY: 'prueba',
        CENTUMPAY_API_SECRET: 'prueba',
        CENTUMPAY_API_TOTP: 'prueba',
        CENTUMPAY_API_HASH: 'prueba',
        PAYMENT_CREDENTIALS_KEY: 'valor-de-prueba-que-no-es-una-llave-real',
      });
      try {
        const result = await appController.getHealth();
        expect(result.payments).toBe('CENTUMPAY');
        expect(result.paymentsConfigured).toBe(true);
      } finally {
        process.env = before;
      }
    });
  });
});


