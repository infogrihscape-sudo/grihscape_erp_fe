/**
 * permissions.ts — permission helpers for the UI.
 *
 * The signed-in user carries `permissions`: { [permissionKey]: 'OWN' | 'ASSIGNED' | 'ALL' },
 * resolved by the backend from their role + per-user overrides. The UI never checks role
 * names: screens, tabs and buttons ask `can(user, key)`. The keys and what they mean are
 * defined in the backend catalog (grihscape_erp_be/src/config/permissions.ts) and are
 * editable per role from User Management → Roles.
 */
import type { User } from '../types/user.js';

export type Scope = 'OWN' | 'ASSIGNED' | 'ALL';

type PermUser = Pick<User, 'permissions'> | null | undefined;

/** True when the user holds the permission (any scope). */
export function can(user: PermUser, key: string): boolean {
  return !!user?.permissions && Object.prototype.hasOwnProperty.call(user.permissions, key);
}

/** True when the user holds at least one of the permissions. */
export function canAny(user: PermUser, keys: string[]): boolean {
  return keys.some(k => can(user, k));
}

/** Scope the user holds the permission with, or null. */
export function scopeOf(user: PermUser, key: string): Scope | null {
  return can(user, key) ? user!.permissions![key] : null;
}

/** True when the user holds the permission for ALL records (not only own / assigned). */
export function canAll(user: PermUser, key: string): boolean {
  return scopeOf(user, key) === 'ALL';
}

/**
 * Super Admin is the one locked system role: it always holds every permission and a few
 * system overrides (e.g. editing a pipeline after approval) are reserved for it in the backend.
 * This is the ONLY place the UI looks at a role name for behaviour.
 */
export function isSuperAdminUser(user: Pick<User, 'role'> | null | undefined): boolean {
  return user?.role === 'Super Admin';
}

/**
 * Permission(s) that open each top-level route (any one is enough).
 * Order = sidebar order and the order used to pick a landing page.
 */
export const ROUTE_PERMISSIONS: Array<{ route: string; any: string[] }> = [
  { route: '/overview',                       any: ['dashboard.view'] },
  { route: '/users',                          any: ['users.view', 'roles.view', 'roles.manage', 'audit.view'] },
  { route: '/prospects',                      any: ['prospects.view'] },
  { route: '/leads',                          any: ['leads.view'] },
  { route: '/contracts',                      any: ['contracts.view'] },
  { route: '/tenders',                        any: ['tenders.view'] },
  { route: '/projects',                       any: ['projects.view'] },
  { route: '/delay-analysis',                 any: ['delay.view'] },
  { route: '/labour',                         any: ['labour.view'] },
  { route: '__accounts_payments__',           any: ['inflow.view', 'outflow.view', 'cpay.view'] },
  { route: '/accounts/inflow',                any: ['inflow.view'] },
  { route: '/accounts/outflow',               any: ['outflow.view'] },
  { route: '/accounts/construction-payments', any: ['cpay.view'] },
  { route: '/accounts/masters',               any: ['masters.view'] },
  // Sub-pages of User Management (rendered as tabs on the /users screen)
  { route: '/roles',                          any: ['roles.view', 'roles.manage'] },
  { route: '/logs',                           any: ['audit.view'] },
];

/** Routes (and route groups) the user may open, in sidebar order. */
export function allowedRoutes(user: PermUser): string[] {
  return ROUTE_PERMISSIONS.filter(r => canAny(user, r.any)).map(r => r.route);
}

/** First page to land on after login. */
export function landingRoute(user: PermUser): string {
  return allowedRoutes(user).find(r => !r.startsWith('__')) ?? '/overview';
}
