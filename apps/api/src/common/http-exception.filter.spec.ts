import { BadRequestException, type ArgumentsHost } from '@nestjs/common';
import { AllExceptionsFilter } from './http-exception.filter';

function run(exception: unknown) {
  const out: { status?: number; body?: Record<string, unknown> } = {};
  const response = {
    setHeader: jest.fn(),
    status: (code: number) => {
      out.status = code;
      return { json: (body: Record<string, unknown>) => void (out.body = body) };
    },
  };
  const request = { headers: {}, method: 'POST', originalUrl: '/api/v1/x' };
  const host = { switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }) };
  const filter = new AllExceptionsFilter();
  jest.spyOn((filter as unknown as { logger: { error: () => void } }).logger, 'error').mockImplementation(() => undefined);
  filter.catch(exception, host as unknown as ArgumentsHost);
  return out;
}

describe('AllExceptionsFilter', () => {
  it('un cuerpo que pasa del límite responde 413 y dice qué hacer, no «Internal server error»', () => {
    const tooLarge = Object.assign(new Error('request entity too large'), { type: 'entity.too.large', status: 413 });
    const out = run(tooLarge);
    expect(out.status).toBe(413);
    expect(out.body).toMatchObject({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE' });
    expect(String(out.body?.message)).toMatch(/pesa demasiado/);
  });

  it('un JSON cortado se explica en español', () => {
    const out = run(new BadRequestException('Unexpected end of JSON input'));
    expect(out.status).toBe(400);
    expect(out.body?.message).toBe('No pudimos leer lo que se envió. Intenta de nuevo.');
  });

  it('un error desconocido sigue sin enseñar detalles', () => {
    const out = run(new Error('secreto interno'));
    expect(out.status).toBe(500);
    expect(JSON.stringify(out.body)).not.toContain('secreto');
  });
});
