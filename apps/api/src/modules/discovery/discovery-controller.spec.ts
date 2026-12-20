import { DiscoveryController } from './discovery.controller';

function setup() {
  const discovery = { getBySlug: jest.fn().mockResolvedValue({ id: 'ev' }) };
  const tenant = { discoveryOrgIds: jest.fn().mockResolvedValue(['org-a']) };
  const controller = new DiscoveryController(discovery as never, tenant as never);
  return { controller, discovery };
}

const headers = { host: 'feriapuebla.experiencebt.com.mx' };

describe('DiscoveryController.getEvent', () => {
  it('por omisión pide el mapa completo (la web no cambia)', async () => {
    const { controller, discovery } = setup();
    await controller.getEvent(headers, { slug: 'feria' }, {});
    expect(discovery.getBySlug).toHaveBeenCalledWith('feria', ['org-a'], {
      includeSeatMap: true,
      viewer: { user: undefined, previewToken: undefined },
    });
  });

  it.each([
    ['1', undefined],
    ['true', undefined],
    [undefined, '0'],
    [undefined, 'false'],
  ])('lite=%s seatMap=%s omite el mapa', async (lite, seatMap) => {
    const { controller, discovery } = setup();
    await controller.getEvent(headers, { slug: 'feria' }, {}, lite, seatMap);
    expect(discovery.getBySlug.mock.calls[0][2].includeSeatMap).toBe(false);
  });

  it('pasa sesión y liga de vista previa al servicio', async () => {
    const { controller, discovery } = setup();
    const user = { sub: 'u', email: 'e', role: 'PROMOTER', organizationId: 'org-a' } as never;
    await controller.getEvent(headers, { slug: 'feria' }, { user }, undefined, undefined, 'tok_0123456789abcdef');
    expect(discovery.getBySlug.mock.calls[0][2].viewer).toEqual({ user, previewToken: 'tok_0123456789abcdef' });
  });
});
