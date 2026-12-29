import { AuthService } from './auth.service';

describe('forgotPassword: el enlace vuelve a la tienda que lo pidió', () => {
  const antes = { ...process.env };
  beforeEach(() => {
    process.env.WEB_URL = 'https://feria.ejemplo.mx';
    process.env.EVENT_ROOT_DOMAIN = 'ejemplo.mx';
  });
  afterAll(() => {
    process.env = antes;
  });

  const enlace = async (origen: string | undefined, tienda: unknown) => {
    const enqueueEmail = jest.fn(async (_: { data: { resetUrl: string } }) => undefined);
    const findFirst = jest.fn(async () => tienda);
    const servicio = Object.create(AuthService.prototype);
    servicio.prisma = {
      user: {
        findUnique: async () => ({ id: 'u', email: 'a@b.mx', password: 'x', firstName: 'A' }),
        update: async () => undefined,
      },
      tenantTheme: { findFirst },
    };
    servicio.notifications = { enqueueEmail };
    await servicio.forgotPassword('a@b.mx', origen);
    return { url: enqueueEmail.mock.calls[0][0].data.resetUrl, findFirst };
  };

  it('usa la tienda registrada', async () => {
    const { url } = await enlace('https://payasos.ejemplo.mx', { subdomain: 'payasos', customDomain: null });
    expect(url.startsWith('https://payasos.ejemplo.mx/login/reset?token=')).toBe(true);
  });

  it('un origen ajeno, inválido o ausente cae en la tienda de siempre', async () => {
    for (const origen of ['https://malo.example', 'null', undefined]) {
      const { url } = await enlace(origen, null);
      expect(url.startsWith('https://feria.ejemplo.mx/login/reset?token=')).toBe(true);
    }
  });
});
