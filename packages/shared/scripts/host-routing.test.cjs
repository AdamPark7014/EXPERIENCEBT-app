const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseExperienceHost } = require('../dist/host-routing.js');

describe('parseExperienceHost', () => {
  it('maps terror.experiencebt.com to tenant slug terror', () => {
    const parsed = parseExperienceHost('terror.experiencebt.com');
    assert.equal(parsed.surface, 'event_storefront');
    assert.equal(parsed.tenantSlug, 'terror');
    assert.equal(parsed.role, null);
  });

  it('maps taquilla.terror.experiencebt.com to terror, not taquilla', () => {
    const parsed = parseExperienceHost('taquilla.terror.experiencebt.com');
    assert.equal(parsed.surface, 'event_boxoffice');
    assert.equal(parsed.tenantSlug, 'terror');
    assert.equal(parsed.role, 'taquilla');
  });

  it('maps feriapuebla.experiencebt.com.mx to tenant feriapuebla', () => {
    const parsed = parseExperienceHost('feriapuebla.experiencebt.com.mx');
    assert.equal(parsed.surface, 'event_storefront');
    assert.equal(parsed.tenantSlug, 'feriapuebla');
  });

  it('maps taquilla.feriapuebla.experiencebt.com.mx to feriapuebla box office', () => {
    const parsed = parseExperienceHost('taquilla.feriapuebla.experiencebt.com.mx');
    assert.equal(parsed.surface, 'event_boxoffice');
    assert.equal(parsed.tenantSlug, 'feriapuebla');
  });

  it('maps admin-preview.experiencebt.com to platform_admin', () => {
    const parsed = parseExperienceHost('admin-preview.experiencebt.com');
    assert.equal(parsed.surface, 'platform_admin');
    assert.equal(parsed.tenantSlug, null);
  });

  it('maps admin.terror.experiencebt.com.mx to event_admin terror', () => {
    const parsed = parseExperienceHost('admin.terror.experiencebt.com.mx');
    assert.equal(parsed.surface, 'event_admin');
    assert.equal(parsed.tenantSlug, 'terror');
    assert.equal(parsed.role, 'admin');
  });

  it('maps acceso.terror.experiencebt.com.mx to event_access terror', () => {
    const parsed = parseExperienceHost('acceso.terror.experiencebt.com.mx');
    assert.equal(parsed.surface, 'event_access');
    assert.equal(parsed.tenantSlug, 'terror');
    assert.equal(parsed.role, 'acceso');
  });

  it('maps manager.terror.experiencebt.com.mx to event_manager', () => {
    const parsed = parseExperienceHost('manager.terror.experiencebt.com.mx');
    assert.equal(parsed.surface, 'event_manager');
    assert.equal(parsed.tenantSlug, 'terror');
  });

  it('maps corporate.experiencebt.com to corporate', () => {
    const parsed = parseExperienceHost('corporate.experiencebt.com');
    assert.equal(parsed.surface, 'corporate');
    assert.equal(parsed.tenantSlug, null);
  });
});
