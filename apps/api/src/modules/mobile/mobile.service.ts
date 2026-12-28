import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, UserRole } from '@prisma/client';
import { eventHostnames, experienceHostRootsFromEnv, resolveSaleStatus } from '@boletera/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  eventPermissions,
  organizationPermissions,
} from '../auth/effective-permissions';
import type { Permission } from '../auth/permissions.decorator';
import { heredarArte } from '../discovery/event-art';

/** Cuantos eventos se devuelven de una vez. La app pide mas si hace falta. */
const EVENT_PAGE = 60;

/** Lo que hace falta para saber si la venta está abierta. El código solo dice si la etapa es cerrada: no sale de aquí. */
const SALE_PHASE = { id: true, name: true, kind: true, startsAt: true, endsAt: true, code: true } as const;

type EventRow = Prisma.EventGetPayload<{
  select: {
    id: true;
    slug: true;
    title: true;
    status: true;
    startsAt: true;
    endsAt: true;
    timezone: true;
    image: true;
    bannerImage: true;
    announceAt: true;
    publishAt: true;
    salesStartAt: true;
    salesEndAt: true;
    salePhases: { select: typeof SALE_PHASE };
    organizationId: true;
    organization: {
      select: {
        id: true;
        name: true;
        slug: true;
        logoUrl: true;
        tenantTheme: { select: { logoUrl: true; primaryColor: true; secondaryColor: true; accentColor: true } };
      };
    };
    venue: { select: { id: true; name: true; city: true } };
  };
}>;

@Injectable()
export class MobileService {
  constructor(private prisma: PrismaService) {}

  /**
   * Todo lo que la app necesita nada mas iniciar sesion, en una sola llamada.
   *
   * El movil arranca en redes malas y con pantalla de carga a la vista: pedir
   * usuario, organizacion, tema y eventos por separado significa cuatro viajes
   * y cuatro formas distintas de fallar a medias. Aqui sale coherente o no sale.
   */
  async bootstrap(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        active: true,
        organizationId: true,
        eventScoped: true,
        accessPolicy: { select: { grants: true, revokes: true } },
        accessRole: { select: { id: true, name: true, permissions: true } },
      },
    });
    if (!user || !user.active) throw new NotFoundException('Usuario no encontrado');

    const role = user.role as UserRole;
    const isPlatformOperator = role === 'SUPER_ADMIN';
    const orgPermissions = organizationPermissions(role, user.accessPolicy, user.accessRole);

    const [organization, assignments] = await Promise.all([
      user.organizationId ? this.organizationCard(user.organizationId) : Promise.resolve(null),
      this.prisma.eventAssignment.findMany({
        where: { userId: user.id },
        select: { eventId: true, grants: true, revokes: true, station: true },
      }),
    ]);

    const byEvent = new Map(assignments.map((a) => [a.eventId, a]));
    // Sin cartel propio, la foto es la de la página de su cliente: la misma que ve el comprador.
    const events = await heredarArte(
      this.prisma,
      await this.visibleEvents(user, isPlatformOperator, [...byEvent.keys()]),
    );

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role,
        organizationId: user.organizationId,
        eventScoped: user.eventScoped,
        /** Rol personalizado, si lo tiene. Solo informativo: los permisos ya vienen resueltos. */
        accessRole: user.accessRole ? { id: user.accessRole.id, name: user.accessRole.name } : null,
      },
      /** Permisos en toda la organizacion, ya con la politica del usuario aplicada. */
      permissions: orgPermissions,
      /**
       * `true` cuando la cuenta opera la plataforma entera y no un cliente.
       * Es lo que decide si la app abre en la consola de plataforma o directa
       * en el evento.
       */
      isPlatformOperator,
      organization,
      events: events.map((event) => {
        const assignment = byEvent.get(event.id) ?? null;
        return {
          id: event.id,
          slug: event.slug,
          title: event.title,
          status: event.status,
          startsAt: event.startsAt,
          endsAt: event.endsAt,
          timezone: event.timezone,
          image: event.image ?? event.bannerImage,
          /** Publicado no es lo mismo que a la venta: la app dice «Venta el 15 ene» si aún no abre. */
          sale: this.saleFor(event),
          salesStartAt: event.salesStartAt,
          venue: event.venue,
          organization: this.organizationRef(event.organization),
          station: assignment?.station ?? null,
          /** Permisos DENTRO de este evento: los de la org, afinados otra vez. */
          permissions: this.permissionsFor(role, user.accessPolicy, assignment, user.accessRole),
          hosts: this.hostsFor(event.organization.slug, event.slug),
        };
      }),
      app: {
        apiVersion: 'v1',
        /**
         * La API no negocia version de cliente todavia. Se manda para que la app
         * ya tenga el campo el dia que haga falta forzar una actualizacion.
         */
        minSupportedVersion: null as string | null,
      },
    };
  }

  private saleFor(event: EventRow) {
    const { state, canPurchase } = resolveSaleStatus({ ...event, phases: event.salePhases });
    return { state, canPurchase };
  }

  private permissionsFor(
    role: UserRole,
    orgPolicy: { grants: string[]; revokes: string[] } | null,
    assignment: { grants: string[]; revokes: string[] } | null,
    customRole: { permissions: string[] } | null,
  ): Permission[] {
    return eventPermissions(role, orgPolicy, assignment, customRole);
  }

  /**
   * Que eventos alcanza esta cuenta.
   *
   * Tres casos y en este orden: el operador de plataforma los ve todos; el
   * usuario marcado `eventScoped` solo los que tenga asignados; el resto, todos
   * los de su organizacion — que es exactamente como se comportaba la API antes
   * de que existiera esta tabla.
   */
  private async visibleEvents(
    user: { organizationId: string | null; eventScoped: boolean },
    isPlatformOperator: boolean,
    assignedIds: string[],
  ): Promise<EventRow[]> {
    const select = {
      id: true,
      slug: true,
      title: true,
      status: true,
      startsAt: true,
      endsAt: true,
      timezone: true,
      image: true,
      bannerImage: true,
      announceAt: true,
      publishAt: true,
      salesStartAt: true,
      salesEndAt: true,
      salePhases: { select: SALE_PHASE },
      organizationId: true,
      organization: {
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          tenantTheme: { select: { logoUrl: true, primaryColor: true, secondaryColor: true, accentColor: true } },
        },
      },
      venue: { select: { id: true, name: true, city: true } },
    } as const;

    let where: Prisma.EventWhereInput;
    if (isPlatformOperator) {
      where = {};
    } else if (user.eventScoped) {
      if (assignedIds.length === 0) return [];
      where = { id: { in: assignedIds } };
    } else if (user.organizationId) {
      where = { organizationId: user.organizationId };
    } else {
      return [];
    }

    // Lo que viene entra primero, del mas proximo al mas lejano: con muchos eventos, el tope no
    // puede dejar fuera justo el que sigue. Lo que sobra de la pagina lo llenan los ya pasados.
    const now = new Date();
    const upcoming = await this.prisma.event.findMany({
      where: { AND: [where, { OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: now } }] }] },
      select,
      orderBy: [{ startsAt: 'asc' }],
      take: EVENT_PAGE,
    });
    if (upcoming.length === EVENT_PAGE) return upcoming;
    const past = await this.prisma.event.findMany({
      where: { AND: [where, { OR: [{ endsAt: { lt: now } }, { endsAt: null, startsAt: { lt: now } }] }] },
      select,
      orderBy: [{ startsAt: 'desc' }],
      take: EVENT_PAGE - upcoming.length,
    });
    return [...upcoming, ...past];
  }

  /** El cliente del evento con su logo y sus colores: la app pinta cada evento con su marca. */
  private organizationRef(org: EventRow['organization']) {
    const { tenantTheme: theme, logoUrl, ...ref } = org;
    return {
      ...ref,
      logoUrl: theme?.logoUrl ?? logoUrl,
      brand: theme ? { primary: theme.primaryColor, secondary: theme.secondaryColor, accent: theme.accentColor } : null,
    };
  }

  private async organizationCard(organizationId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        timezone: true,
        currency: true,
        tenantTheme: {
          select: {
            primaryColor: true,
            secondaryColor: true,
            accentColor: true,
            logoUrl: true,
            wordmark: true,
            displayName: true,
            dataBrand: true,
            themeColor: true,
            featureFlags: true,
            customDomain: true,
            subdomain: true,
          },
        },
      },
    });
    if (!org) return null;
    return { ...org, hosts: this.hostsFor(org.slug, null) };
  }

  /**
   * Los cinco hosts del cliente, mas la pagina publica del evento.
   *
   * La app los necesita para dos cosas: abrir la ficha publica embebida y
   * ensenarle al operador que dominio le corresponde a cada cosa. El primer root
   * configurado es el canonico.
   */
  private hostsFor(tenantSlug: string, eventSlug: string | null) {
    const root = experienceHostRootsFromEnv()[0] ?? 'experiencebt.com.mx';
    const hosts = eventHostnames(tenantSlug, root);
    return {
      ...hosts,
      publicUrl: eventSlug
        ? `https://${hosts.storefront}/events/${eventSlug}`
        : `https://${hosts.storefront}`,
    };
  }
}
