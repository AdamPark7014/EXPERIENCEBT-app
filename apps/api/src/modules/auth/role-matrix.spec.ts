import { Reflector } from '@nestjs/core';
import type { UserRole } from '@prisma/client';
import { AdminController } from '../admin/admin.controller';
import { AnalyticsController } from '../analytics/analytics.controller';
import { MetricsController } from '../metrics/metrics.controller';
import { OrganizationController } from '../organization/organization.controller';
import { PaymentGatewayController } from '../payment/payment-gateway.controller';
import { ReportingController } from '../reporting-service/reporting.controller';
import { permissionsForRole } from './role-permissions';
import { RolesGuard } from './roles.guard';

/**
 * Qué ve cada tipo de cuenta (Adam, 24-12-2026): «que un perfil no vea lo que no tiene que ver y que el que
 * sí tiene que verlo, lo vea». Se prueba con el guard y los decoradores reales de cada ruta.
 */
const guard = new RolesGuard(new Reflector());

function can(role: UserRole, controller: { prototype: object }, handler: string, method = 'GET'): boolean {
  const fn = (controller.prototype as Record<string, unknown>)[handler];
  if (typeof fn !== 'function') throw new Error(`No existe ${handler}`);
  return guard.canActivate({
    getHandler: () => fn,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => ({ method, user: { role, permissions: permissionsForRole(role) } }),
    }),
  } as never);
}

const who = (controller: { prototype: object }, handler: string, method = 'GET') =>
  (['SUPER_ADMIN', 'ADMIN', 'PROMOTER', 'VENUE_MANAGER', 'TAQUILLA', 'SCANNER', 'ARTIST', 'CUSTOMER'] as UserRole[]).filter(
    (role) => can(role, controller, handler, method),
  );

const SEES_MONEY = ['SUPER_ADMIN', 'ADMIN', 'PROMOTER'];

describe('qué ve cada tipo de cuenta', () => {
  it.each([
    [MetricsController, 'getExecutive'],
    [MetricsController, 'getSalesPace'],
    [MetricsController, 'getOrders'],
    [MetricsController, 'getSettlements'],
    [MetricsController, 'getAlerts'],
    [ReportingController, 'getRealtimeDashboard'],
    [ReportingController, 'getSettlement'],
    [ReportingController, 'getCustomerAnalytics'],
    [ReportingController, 'exportSales'],
    [AnalyticsController, 'getPromoterDashboard'],
    [AdminController, 'dashboard'],
    [AdminController, 'orders'],
    [AdminController, 'sales'],
  ])('ventas y dinero solo para quien los ve: %p %s', (controller, handler) => {
    expect(who(controller as never, handler)).toEqual(SEES_MONEY);
  });

  it.each([
    [MetricsController, 'getAccess'],
    [MetricsController, 'getAccessLive'],
    [MetricsController, 'getInventory'],
    [ReportingController, 'getHeatmap'],
    [AdminController, 'eventReport'],
  ])('aforo y ocupación también para el encargado del recinto: %p %s', (controller, handler) => {
    expect(who(controller as never, handler)).toEqual([...SEES_MONEY, 'VENUE_MANAGER']);
  });

  it('la serie por hora: entradas para el encargado del recinto, ventas no', () => {
    const getTimeSeries = jest.fn();
    const controller = new MetricsController({ getTimeSeries, resolveOrganizationId: () => 'org' } as never);
    const req = { user: { role: 'VENUE_MANAGER', permissions: permissionsForRole('VENUE_MANAGER') } };
    controller.getTimeSeries(req, { metric: 'checkins' } as never);
    expect(getTimeSeries).toHaveBeenCalledTimes(1);
    expect(() => controller.getTimeSeries(req, {} as never)).toThrow('Tu cuenta no ve ventas');
    expect(() => controller.getTimeSeries(req, { metric: 'orders' } as never)).toThrow();
  });

  it('el dinero que ExperienceBT le paga al cliente y la pasarela solo los mueve ExperienceBT', () => {
    expect(who(AdminController, 'processPayout', 'POST')).toEqual(['SUPER_ADMIN']);
    expect(who(AdminController, 'completePayout', 'POST')).toEqual(['SUPER_ADMIN']);
    expect(who(PaymentGatewayController, 'save', 'PUT')).toEqual(['SUPER_ADMIN']);
    expect(who(PaymentGatewayController, 'remove', 'DELETE')).toEqual(['SUPER_ADMIN']);
  });

  it('corregir una compra y ver el historial de accesos es de la administración', () => {
    expect(who(AdminController, 'refundOrder', 'POST')).toEqual(['SUPER_ADMIN', 'ADMIN']);
    expect(who(AdminController, 'updateBuyerEmail', 'PATCH')).toEqual(['SUPER_ADMIN', 'ADMIN']);
    expect(who(AdminController, 'resendEmail', 'POST')).toEqual(['SUPER_ADMIN', 'ADMIN']);
    expect(who(OrganizationController, 'audit')).toEqual(['SUPER_ADMIN', 'ADMIN']);
  });
});
