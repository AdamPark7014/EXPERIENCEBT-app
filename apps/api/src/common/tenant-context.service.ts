import { AsyncLocalStorage } from 'async_hooks';
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';

export interface TenantContext {
  organizationId?: string;
  userId?: string;
  privileged: boolean;
  /** Solo en cuentas limitadas a ciertos eventos (`eventScoped`): los únicos que puede tocar. */
  eventIds?: readonly string[];
}

@Injectable()
export class TenantContextService {
  private readonly storage = new AsyncLocalStorage<TenantContext>();

  run<T>(context: TenantContext, callback: () => T): T {
    return this.storage.run(context, callback);
  }

  current(): TenantContext {
    return this.storage.getStore() ?? { privileged: false };
  }

  requireOrganization(): string {
    const context = this.current();
    if (!context.organizationId || context.privileged) {
      throw new ForbiddenException('A tenant-scoped organization is required');
    }
    return context.organizationId;
  }

  /**
   * Organization the current request may read/write.
   *
   * `SUPER_ADMIN` (privileged) must name the tenant explicitly (or carry one on
   * the token). Everyone else is pinned via `requireOrganization()`.
   */
  resolveOrganization(requested?: string): string {
    const context = this.current();
    if (context.privileged) {
      const organizationId = requested ?? context.organizationId;
      if (!organizationId) {
        throw new BadRequestException(
          'organizationId is required for cross-tenant operators',
        );
      }
      return organizationId;
    }
    const organizationId = this.requireOrganization();
    if (requested) this.assertOrganization(requested);
    return organizationId;
  }

  /**
   * Like `resolveOrganization`, but a privileged operator who names no tenant
   * gets `undefined`, meaning "all organizations" in read-only aggregate
   * queries (platform home, KPIs). Never use it for writes.
   */
  resolveOrganizationOrAll(requested?: string): string | undefined {
    const context = this.current();
    // Aunque su cuenta cuelgue de un cliente (la de ExperienceBT), sin elegir uno ve a todos: antes «Todas
    // las compras» solo traía las de su propia organización.
    if (context.privileged) return requested;
    return this.resolveOrganization(requested);
  }

  assertOrganization(organizationId: string): void {
    const context = this.current();
    if (!context.privileged && context.organizationId !== organizationId) {
      throw new ForbiddenException('Organization access denied');
    }
  }

  /**
   * El evento sale de un recurso (boleto, compra, venta en taquilla), no de la URL: ahí `EventScopeGuard`
   * no lo alcanza a ver. Quien está limitado a ciertos eventos solo opera los suyos.
   */
  assertEvent(eventId: string): void {
    const { eventIds } = this.current();
    if (eventIds && !eventIds.includes(eventId)) {
      throw new ForbiddenException('Tu cuenta no tiene asignado este evento');
    }
  }

  /** Eventos permitidos, o `undefined` si no hay límite. */
  allowedEventIds(): string[] | undefined {
    const { eventIds } = this.current();
    return eventIds ? [...eventIds] : undefined;
  }

  /**
   * After an id-based resource load, deny foreign tenants with 403 (not 404).
   * Privileged callers must still match the organization resolved for the request.
   */
  assertResourceOrganization(
    resourceOrganizationId: string,
    resolvedOrganizationId: string,
  ): void {
    this.assertOrganization(resourceOrganizationId);
    if (resourceOrganizationId !== resolvedOrganizationId) {
      throw new ForbiddenException('Organization access denied');
    }
  }
}
