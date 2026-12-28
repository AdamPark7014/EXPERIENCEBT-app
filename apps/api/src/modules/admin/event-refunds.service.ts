import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventStatus, OrderStatus, PaymentGateway, Prisma, RefundReason, RefundStatus, SalesChannel } from '@prisma/client';
import { allPages } from '../../common/client-money';
import { isPaidUnfulfilled, refundPlan } from '../../common/refund-policy';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentService } from '../payment/payment.service';
import { TenantContextService } from '../../common/tenant-context.service';

/** Cuántas compras se piden por llamada: el panel repite hasta terminar y enseña el avance. */
const BATCH = 25;
const READ = 200;
const NOTHING = { orders: 0, cents: 0 };
const ANY_REFUND = { some: { status: { in: [RefundStatus.PENDING, RefundStatus.COMPLETED] } } };

const cents = (value: unknown) => Math.round(Number(value ?? 0) * 100);

const ORDER_SELECT = {
  id: true,
  publicId: true,
  status: true,
  channel: true,
  buyerName: true,
  buyerEmail: true,
  totalAmount: true,
  fees: true,
  createdAt: true,
  posOps: true,
  payment: { select: { gateway: true, externalId: true } },
  refunds: {
    where: { status: { in: [RefundStatus.PENDING, RefundStatus.COMPLETED] } },
    select: { id: true, amount: true, status: true, reason: true },
  },
} satisfies Prisma.OrderSelect;

type RefundEvent = { id: string; status: EventStatus; organizationId: string };
type RefundOrder = Prisma.OrderGetPayload<{ select: typeof ORDER_SELECT }>;

/**
 * Devolver un evento cancelado completo. Antes había que abrir compra por compra: con mil ventas eran mil visitas.
 * Lo vendido en taquilla no entra: ese dinero se entrega en la mano y marcarlo aquí avisaría de una devolución
 * que nadie hizo.
 */
@Injectable()
export class EventRefundsService {
  private readonly logger = new Logger(EventRefundsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentService,
    private readonly tenant: TenantContextService,
  ) {}

  private async event(eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, status: true, organizationId: true },
    });
    if (!event) throw new NotFoundException('Evento no encontrado');
    this.tenant.assertOrganization(event.organizationId);
    this.tenant.assertEvent(event.id);
    return event;
  }

  private read(event: RefundEvent, where: Prisma.OrderWhereInput, page: Partial<Prisma.OrderFindManyArgs> = {}) {
    return this.prisma.order.findMany({
      ...page,
      where: { eventId: event.id, organizationId: event.organizationId, totalAmount: { gt: 0 }, ...where },
      select: ORDER_SELECT,
    });
  }

  /** Compras pagadas sin ninguna devolución: se deben completas, así que las suma la base sin leerlas. */
  private async untouched(event: RefundEvent, extra: Prisma.OrderWhereInput = {}) {
    const found = await this.prisma.order.aggregate({
      where: {
        eventId: event.id,
        organizationId: event.organizationId,
        totalAmount: { gt: 0 },
        status: OrderStatus.COMPLETED,
        payment: { isNot: null },
        refunds: { none: ANY_REFUND.some },
        AND: extra,
      },
      _count: { _all: true },
      _sum: { totalAmount: true },
    });
    return { orders: found._count._all, cents: cents(found._sum.totalAmount) };
  }

  private rows(event: RefundEvent, orders: RefundOrder[]) {
    return orders
      .filter((order) => order.status !== OrderStatus.FAILED || isPaidUnfulfilled(order))
      .map((order) => {
        const counter = order.channel === SalesChannel.TAQUILLA || order.payment?.gateway === PaymentGateway.CASH;
        const open = order.refunds.find((r) => r.status === RefundStatus.PENDING);
        const returned = order.refunds
          .filter((r) => r.status === RefundStatus.COMPLETED)
          .reduce((sum, r) => sum + cents(r.amount), 0);
        const owed =
          order.status === OrderStatus.REFUNDED || !order.payment
            ? 0
            : cents(refundPlan({ ...order, event }).amount);
        return { order, counter, open, returned, owed };
      });
  }

  async summary(eventId: string) {
    const event = await this.event(eventId);
    const cancelled = event.status === EventStatus.CANCELLED;
    // Con el evento en pie no hay nada que enseñar: no se leen sus compras cada vez que se abre Ventas.
    const [untouched, untouchedCounter, orders] = cancelled
      ? await Promise.all([
          this.untouched(event),
          this.untouched(event, {
            OR: [{ channel: SalesChannel.TAQUILLA }, { payment: { is: { gateway: PaymentGateway.CASH } } }],
          }),
          allPages((page) =>
            this.read(
              event,
              {
                OR: [
                  {
                    status: { in: [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED, OrderStatus.REFUNDED] },
                    refunds: ANY_REFUND,
                  },
                  { status: OrderStatus.PARTIALLY_REFUNDED },
                  { status: OrderStatus.FAILED, posOps: { path: ['paidUnfulfilled'], not: Prisma.AnyNull } },
                ],
              },
              page,
            ),
          ),
        ])
      : [NOTHING, NOTHING, []];
    const rows = this.rows(event, orders).sort((a, b) => Number(a.order.createdAt) - Number(b.order.createdAt));
    const online = rows.filter((row) => !row.counter);
    const sum = (list: typeof rows, amount: (row: (typeof rows)[number]) => number, base = NOTHING) => ({
      orders: base.orders + list.length,
      amount: (base.cents + list.reduce((total, row) => total + amount(row), 0)) / 100,
    });
    const atBank = online.filter((row) => row.open);
    return {
      cancelled,
      /** Pagadas en línea y sin devolución pedida. */
      toRequest: sum(online.filter((row) => !row.open && row.owed > 0), (row) => row.owed, {
        orders: untouched.orders - untouchedCounter.orders,
        cents: untouched.cents - untouchedCounter.cents,
      }),
      /** Pedidas: falta hacerlas en el portal del banco y marcarlas. */
      atBank: sum(atBank, (row) => cents(row.open!.amount)),
      done: sum(online.filter((row) => row.returned > 0), (row) => row.returned),
      /** De mostrador: el dinero se entrega en taquilla. */
      counter: sum(rows.filter((row) => row.counter && row.owed > 0), (row) => row.owed, untouchedCounter),
      pending: atBank.map(({ order, open }) => ({
        refundId: open!.id,
        orderId: order.id,
        publicId: order.publicId,
        buyerName: order.buyerName,
        buyerEmail: order.buyerEmail,
        amount: Number(open!.amount),
        paidAt: order.createdAt,
        reference: order.payment?.externalId ?? null,
      })),
    };
  }

  /**
   * Dinero de compradores que espera a una persona, de todos los clientes: cobros sin boleto que entregar, eventos
   * cancelados sin devolver y reembolsos por hacer en el banco. Antes solo se veían abriendo cada compra.
   */
  async waiting() {
    const [unfulfilled, cancelled, atBank] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          status: OrderStatus.FAILED,
          posOps: { path: ['paidUnfulfilled'], not: Prisma.AnyNull },
          refunds: { none: { status: { in: [RefundStatus.PENDING, RefundStatus.COMPLETED] } } },
        },
        orderBy: { createdAt: 'asc' },
        take: 20,
        select: { id: true, totalAmount: true, event: { select: { title: true } } },
      }),
      this.prisma.order.groupBy({
        by: ['eventId'],
        where: {
          event: { status: EventStatus.CANCELLED },
          status: { in: [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED] },
          totalAmount: { gt: 0 },
          channel: { not: SalesChannel.TAQUILLA },
          payment: { gateway: { not: PaymentGateway.CASH } },
        },
        _count: { _all: true },
      }),
      this.prisma.refund.aggregate({
        where: { status: RefundStatus.PENDING, order: { event: { status: { not: EventStatus.CANCELLED } } } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
    ]);
    const events = cancelled.length
      ? await this.prisma.event.findMany({
          where: { id: { in: cancelled.map((row) => row.eventId) } },
          select: { id: true, title: true },
        })
      : [];
    const title = new Map(events.map((event) => [event.id, event.title]));
    return {
      unfulfilled: unfulfilled.map((order) => ({
        orderId: order.id,
        eventTitle: order.event.title,
        amount: Number(order.totalAmount),
      })),
      cancelled: cancelled.map((row) => ({
        eventId: row.eventId,
        eventTitle: title.get(row.eventId) ?? '',
        orders: row._count._all,
      })),
      atBank: { orders: atBank._count._all, amount: Number(atBank._sum.amount ?? 0) },
    };
  }

  /** Pide las siguientes compras. Se puede repetir sin riesgo: la que ya tiene devolución pedida no vuelve a entrar. */
  async requestNext(eventId: string, requestedBy: string, skip: readonly string[] = []) {
    const event = await this.event(eventId);
    if (event.status !== EventStatus.CANCELLED) {
      throw new BadRequestException('Solo se devuelven todas las compras cuando el evento está cancelado.');
    }
    const skipped = new Set(skip);
    const waiting: ReturnType<EventRefundsService['rows']> = [];
    let last: string | undefined;
    // Se lee hasta juntar la tanda y una más: así se sabe si quedan sin recorrer el evento completo cada vez.
    while (waiting.length <= BATCH) {
      const orders = await this.read(
        event,
        {
          status: { in: [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED, OrderStatus.FAILED] },
          channel: { not: SalesChannel.TAQUILLA },
          payment: { is: { gateway: { not: PaymentGateway.CASH } } },
          refunds: { none: { status: RefundStatus.PENDING } },
        },
        { orderBy: { id: 'asc' }, take: READ, ...(last ? { cursor: { id: last }, skip: 1 } : {}) },
      );
      waiting.push(
        ...this.rows(event, orders).filter(
          (row) => !row.counter && !row.open && row.owed > 0 && !skipped.has(row.order.id),
        ),
      );
      if (orders.length < READ) break;
      last = orders[orders.length - 1]!.id;
    }
    const failed: { orderId: string; publicId: string; message: string }[] = [];
    let requested = 0;
    let completed = 0;
    for (const { order } of waiting.slice(0, BATCH)) {
      try {
        const { refund } = await this.payments.createRefund({
          orderId: order.id,
          reason: RefundReason.EVENT_CANCELLED,
          requestedBy,
        });
        requested += 1;
        if (refund.status === RefundStatus.COMPLETED) completed += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'No se pudo pedir';
        this.logger.warn(`Devolución de ${order.id}: ${message}`);
        failed.push({ orderId: order.id, publicId: order.publicId, message });
      }
    }
    return { requested, completed, failed, remaining: Math.max(0, waiting.length - BATCH) };
  }

  /** Marca como hechas las que ya se devolvieron en el portal del banco. Solo las de este evento. */
  async complete(eventId: string, refundIds: readonly string[], processedBy: string) {
    const event = await this.event(eventId);
    const open = await this.prisma.refund.findMany({
      where: { id: { in: [...new Set(refundIds)] }, status: RefundStatus.PENDING, order: { eventId: event.id } },
      select: { id: true },
    });
    let completed = 0;
    for (const { id } of open) {
      const result = await this.payments.completeManualRefund(id, processedBy);
      if (!('alreadyCompleted' in result)) completed += 1;
    }
    return { completed };
  }
}
