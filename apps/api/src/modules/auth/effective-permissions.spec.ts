import {
  applyPolicy,
  eventPermissions,
  organizationPermissions,
  sanitizePermissions,
} from './effective-permissions';
import { permissionsForRole } from './role-permissions';

/**
 * El orden de resolucion es la regla de seguridad: base → +grants → −revokes.
 * Estas pruebas fijan ese orden para que nadie lo invierta sin darse cuenta.
 */
describe('effective-permissions', () => {
  it('descarta permisos desconocidos y duplicados', () => {
    expect(sanitizePermissions(['event:read', 'event:read', 'hack:all', ' ticket:scan ', ''])).toEqual([
      'event:read',
      'ticket:scan',
    ]);
    expect(sanitizePermissions(null)).toEqual([]);
  });

  it('revokes gana a grants', () => {
    const out = applyPolicy(['event:read'], { grants: ['order:write'], revokes: ['order:write'] });
    expect(out).toEqual(['event:read']);
  });

  it('TAQUILLA sin politica conserva exactamente el mapa del enum', () => {
    expect(organizationPermissions('TAQUILLA', null)).toEqual([...permissionsForRole('TAQUILLA')].sort());
  });

  it('una politica de organizacion puede retirar lo que el rol trae', () => {
    const out = organizationPermissions('TAQUILLA', { grants: [], revokes: ['order:write'] });
    expect(out).not.toContain('order:write');
    expect(out).toContain('ticket:scan');
  });

  it('un rol personalizado sustituye la base del enum', () => {
    const out = organizationPermissions('TAQUILLA', null, { permissions: ['analytics:read', 'event:read'] });
    expect(out).toEqual(['analytics:read', 'event:read']);
    expect(out).not.toContain('order:write');
  });

  it('un rol personalizado vacio no sustituye nada', () => {
    const out = organizationPermissions('SCANNER', null, { permissions: [] });
    expect(out).toEqual([...permissionsForRole('SCANNER')].sort());
  });

  it('SUPER_ADMIN nunca pierde permisos por politica ni rol personalizado', () => {
    const base = [...permissionsForRole('SUPER_ADMIN')].sort();
    expect(organizationPermissions('SUPER_ADMIN', { revokes: ['tenant:manage'] }, { permissions: ['event:read'] })).toEqual(base);
    expect(eventPermissions('SUPER_ADMIN', null, { revokes: ['ticket:scan'] })).toEqual(base);
  });

  it('el evento afina sobre la organizacion, no sobre el rol', () => {
    // Org retira order:write; el evento intenta devolverlo con grants.
    const out = eventPermissions(
      'PROMOTER',
      { grants: [], revokes: ['order:read'] },
      { grants: ['order:read', 'ticket:scan'], revokes: ['event:write'] },
    );
    expect(out).toContain('order:read'); // concedido en el evento
    expect(out).toContain('ticket:scan'); // PROMOTER no lo trae; concedido en el evento
    expect(out).not.toContain('event:write'); // retirado en el evento
  });
});
