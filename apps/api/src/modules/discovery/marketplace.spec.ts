import { inExperienceApp } from './marketplace-listing';
import { MarketplaceService } from './marketplace.service';

const theme = {
  subdomain: 'feriapuebla',
  displayName: 'Feria de Puebla',
  logoUrl: null,
  primaryColor: '#E6007E',
  secondaryColor: '#2B1B5A',
  accentColor: null,
};
const org = (id: string, settings: unknown, extra: Record<string, unknown> = {}) => ({
  id, name: id, slug: id, logoUrl: null, settings, tenantTheme: { ...theme, ...extra },
});

function setup(orgs: unknown[], rows: { id: string; organization: { slug: string } }[] = []) {
  const prisma = { organization: { findMany: jest.fn().mockResolvedValue(orgs) } };
  const discovery = { listEvents: jest.fn().mockResolvedValue(rows) };
  return { service: new MarketplaceService(prisma as never, discovery as never), discovery };
}

describe('Cartelera de la app ExperienceBT', () => {
  it('un cliente solo sale si lo encendieron y su página está en internet', () => {
    expect(inExperienceApp(null)).toBe(false);
    expect(inExperienceApp({ marketplace: { listed: 'true' } })).toBe(false);
    expect(inExperienceApp({ marketplace: { listed: true } })).toBe(true);
    expect(inExperienceApp({ marketplace: { listed: true }, storefront: { offline: true } })).toBe(false);
  });

  it('junta clientes distintos y cada evento lleva su propio host y marca', async () => {
    const on = { marketplace: { listed: true } };
    const { service, discovery } = setup(
      [org('a', on), org('b', on, { subdomain: null, displayName: null, primaryColor: '#112233' })],
      [{ id: 'e1', organization: { slug: 'a' } }, { id: 'e2', organization: { slug: 'b' } }],
    );
    const out = await service.listEvents({ category: 'ALL' });
    expect(discovery.listEvents.mock.calls[0][0]).toMatchObject({ orgId: ['a', 'b'], category: undefined, upcomingOnly: true });
    expect(out.map((e) => [e.id, e.tenant.host, e.tenant.brand.primary])).toEqual([
      ['e1', 'feriapuebla.experiencebt.com.mx', '#E6007E'],
      ['e2', 'b.experiencebt.com.mx', '#112233'],
    ]);
  });

  it('sin clientes encendidos no consulta eventos', async () => {
    const { service, discovery } = setup([org('a', { marketplace: { listed: true }, storefront: { offline: true } })]);
    await expect(service.listEvents({})).resolves.toEqual([]);
    expect(discovery.listEvents).not.toHaveBeenCalled();
  });
});
