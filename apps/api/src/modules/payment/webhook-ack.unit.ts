import * as payments from '@boletera/payments';
import { PaymentService } from './payment.service';

jest.mock('@boletera/payments', () => ({
  ...jest.requireActual('@boletera/payments'),
  hasProvider: () => true,
  getProvider: jest.fn(),
}));

function setup(handleWebhook: () => Promise<unknown>) {
  (payments.getProvider as jest.Mock).mockReturnValue({ handleWebhook });
  const gateways = { accountForWebhook: async () => ({ account: { provider: 'centumpay' }, organizationId: null }) };
  const service = new PaymentService({} as never, {} as never, {} as never, {} as never, {} as never, gateways as never);
  const apply = jest.spyOn(service as any, 'applyWebhookResult').mockResolvedValue({ received: true, applied: true });
  return { service, apply };
}

describe('acuse de los avisos de pago', () => {
  afterEach(() => jest.useRealTimers());

  it('contesta el resultado cuando la revisión es rápida', async () => {
    const { service } = setup(async () => ({ status: 'completed' }));
    await expect(service.handleGatewayAccountWebhook('centumpay', 'a', {})).resolves.toEqual({ received: true, applied: true });
  });

  it('si la pasarela tarda en responder, acusa a los 3 s y aplica el pago cuando llega', async () => {
    jest.useFakeTimers();
    const { service, apply } = setup(() => new Promise((r) => setTimeout(() => r({ status: 'completed' }), 20_000)));
    const answer = service.handleGatewayAccountWebhook('centumpay', 'a', {});
    await jest.advanceTimersByTimeAsync(3_000);
    await expect(answer).resolves.toEqual({ received: true });
    expect(apply).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(20_000);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('un aviso inválido se sigue rechazando', async () => {
    const { service } = setup(async () => {
      throw new Error('sin token');
    });
    await expect(service.handleGatewayAccountWebhook('centumpay', 'a', {})).rejects.toThrow('Invalid payment webhook');
  });
});
