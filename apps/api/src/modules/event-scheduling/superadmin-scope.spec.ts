import { LayoutAccessService } from '../venue-layout/layout-access.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { EventSchedulingService } from './event-scheduling.service';

type OrganizationOf = (resource: { eventId: string }, fallback?: string) => Promise<string>;

function build() {
  const tenant = new TenantContextService();
  const findUnique = jest.fn(async ({ where }: { where: { id: string } }) =>
    where.id === 'evt-cliente' ? { organizationId: 'org-cliente' } : null,
  );
  const prisma = { event: { findUnique }, eventSeries: { findUnique }, venue: { findUnique } };
  const scheduling = new EventSchedulingService(prisma as never, {} as never, tenant);
  const organizationOf = (
    (scheduling as unknown as { organizationOf: OrganizationOf }).organizationOf
  ).bind(scheduling);
  return { tenant, findUnique, organizationOf, layouts: new LayoutAccessService(prisma as never, tenant) };
}

const SUPER = { organizationId: 'org-plataforma', userId: 'u1', privileged: true };
const CLIENTE = { organizationId: 'org-cliente-2', userId: 'u2', privileged: false };

describe('el superadmin administra eventos de cualquier cliente', () => {
  it('toma la organización del evento y no la de su cuenta', async () => {
    const { tenant, organizationOf } = build();
    await tenant.run(SUPER, async () => {
      await expect(organizationOf({ eventId: 'evt-cliente' }, 'org-plataforma')).resolves.toBe('org-cliente');
    });
  });

  it('un cliente sigue atado a la suya aunque pida el evento de otro', async () => {
    const { tenant, organizationOf, findUnique } = build();
    await tenant.run(CLIENTE, async () => {
      await expect(organizationOf({ eventId: 'evt-cliente' }, 'org-cliente')).resolves.toBe('org-cliente-2');
    });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('el mapa solo va sin filtro para el superadmin', () => {
    const { tenant, layouts } = build();
    tenant.run(SUPER, () => expect(layouts.organizationFilter('org-plataforma')).toBeUndefined());
    tenant.run(CLIENTE, () => {
      expect(layouts.organizationFilter()).toBe('org-cliente-2');
      expect(() => layouts.organizationFilter('org-cliente')).toThrow();
    });
  });
});
