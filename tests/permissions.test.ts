import { describe, it, expect } from 'vitest';
import {
  can, canAny, canAll, scopeOf, isSuperAdminUser, allowedRoutes, landingRoute, ROUTE_PERMISSIONS,
} from '../src/config/permissions';
import type { User } from '../src/types/user';
/** Test user with just the fields the helpers read. */
const asUser = (u: Partial<User> & Record<string, unknown>) => u as unknown as User;

const pm = asUser({ permissions: { 'projects.view': 'ASSIGNED', 'dashboard.view': 'ALL', 'labour.view': 'ASSIGNED' } });

describe('permission helpers', () => {
  it('can / canAny / scopeOf / canAll', () => {
    expect(can(pm, 'projects.view')).toBe(true);
    expect(can(pm, 'projects.onboard')).toBe(false);
    expect(can(null, 'projects.view')).toBe(false);
    expect(can(asUser({ permissions: undefined }), 'projects.view')).toBe(false);
    expect(can(asUser({ permissions: {} }), 'toString')).toBe(false); // prototype keys never count
    expect(canAny(pm, ['x', 'labour.view'])).toBe(true);
    expect(scopeOf(pm, 'projects.view')).toBe('ASSIGNED');
    expect(scopeOf(pm, 'nope')).toBeNull();
    expect(canAll(pm, 'dashboard.view')).toBe(true);
    expect(canAll(pm, 'projects.view')).toBe(false);
  });

  it('isSuperAdminUser is the only role-name check', () => {
    expect(isSuperAdminUser(asUser({ role: 'Super Admin' }))).toBe(true);
    expect(isSuperAdminUser(asUser({ role: 'Admin' }))).toBe(false);
    expect(isSuperAdminUser(null)).toBe(false);
  });

  it('allowedRoutes keeps sidebar order and landingRoute skips groups', () => {
    expect(allowedRoutes(pm)).toEqual(['/overview', '/projects', '/labour']);
    expect(landingRoute(pm)).toBe('/overview');
    expect(landingRoute(asUser({ permissions: { 'inflow.view': 'ALL' } }))).toBe('/accounts/inflow');
    expect(landingRoute(asUser({ permissions: {} }))).toBe('/overview');
  });

  it('every route has at least one permission', () => {
    for (const r of ROUTE_PERMISSIONS) expect(r.any.length).toBeGreaterThan(0);
  });
});
