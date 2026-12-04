/**
 * UI parity: with each built-in role's DEFAULT permissions (from the backend catalog), the
 * sidebar menus and project tabs must match what the old hard-coded role lists showed.
 * Skipped automatically when the backend repo isn't checked out next to the frontend.
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { allowedRoutes } from '../src/config/permissions';
import { isTabVisible, TAB_PERMISSION } from '../src/pages/project-detail-tabs/shared';
import type { User } from '../src/types/user';
/** Test user with just the fields the helpers read. */
const asUser = (u: Partial<User> & Record<string, unknown>) => u as unknown as User;

const BE = path.resolve(__dirname, '../../grihscape_erp_be/src/config/permissions.ts');
const hasBackend = fs.existsSync(BE);

// The old hard-coded lists (src/config/permissions.ts ROLE_ROUTES and shared.tsx TAB_VISIBLE_ROLES before the change)
const LEGACY_ROUTES: Record<string, string[]> = {
  'Super Admin': ['/overview', '/users', '/roles', '/logs', '/leads', '/prospects', '/contracts', '/tenders', '/projects', '/delay-analysis', '/labour', '__accounts_payments__', '/accounts/inflow', '/accounts/outflow', '/accounts/construction-payments', '/accounts/masters'],
  'Admin': ['/overview', '/users', '/roles', '/logs', '/leads', '/prospects', '/contracts', '/tenders', '/projects', '/delay-analysis', '/labour', '__accounts_payments__', '/accounts/inflow', '/accounts/outflow', '/accounts/construction-payments', '/accounts/masters'],
  'Sales & Marketing': ['/overview', '/leads', '/prospects', '/contracts', '/tenders'],
  'Project Manager': ['/overview', '/projects', '/delay-analysis', '/labour'],
  'Project Architect': ['/overview', '/projects'],
  'Junior Architect': ['/overview', '/projects'],
  'Site Engineer': ['/overview', '/projects', '/prospects', '/labour'],
  'Construction Head': ['/overview', '/projects', '/delay-analysis', '/labour'],
  'Accounts': ['/overview', '/prospects', '__accounts_payments__', '/accounts/inflow', '/accounts/outflow', '/accounts/construction-payments'],
};
const LEGACY_TABS: Record<string, string[]> = {
  overview: ['Super Admin', 'Admin', 'Project Manager', 'Project Architect', 'Junior Architect', 'Site Engineer'],
  site: ['Super Admin', 'Admin', 'Project Manager', 'Site Engineer'],
  'cdrf-meetings': ['Super Admin', 'Admin', 'Project Manager', 'Project Architect', 'Junior Architect'],
  'cdrf-form': ['Super Admin', 'Admin', 'Project Manager', 'Project Architect', 'Junior Architect'],
  design: ['Super Admin', 'Admin', 'Project Manager', 'Project Architect', 'Junior Architect'],
  pipeline: ['Super Admin', 'Admin', 'Project Manager', 'Project Architect', 'Junior Architect'],
  transmittals: ['Super Admin', 'Admin', 'Project Manager', 'Project Architect', 'Junior Architect'],
  construction: ['Super Admin', 'Admin', 'Project Manager', 'Site Engineer', 'Construction Head'],
  'issued-drawings': ['Site Engineer'],
};
/** Deliberate, reviewed differences. */
const ROUTE_ADDITIONS: Record<string, string[]> = { Accounts: ['/accounts/masters'] };

describe.skipIf(!hasBackend)('menus and tabs match the old role lists', async () => {
  const be = hasBackend ? await import(BE) : null;
  const defaults: Record<string, Record<string, string>> = be ? be.defaultGrantsByRoleName() : {};
  // Super Admin's runtime map is "everything"
  const perms = (role: string) => role === 'Super Admin' ? Object.fromEntries(be.PERMISSION_KEYS.map((k: string) => [k, 'ALL'])) : defaults[role];

  for (const role of Object.keys(LEGACY_ROUTES)) {
    it(`sidebar for ${role}`, () => {
      const expected = [...LEGACY_ROUTES[role], ...(ROUTE_ADDITIONS[role] ?? [])].sort();
      expect(allowedRoutes(asUser({ permissions: perms(role) })).sort()).toEqual(expected);
    });

    it(`project tabs for ${role} (as the project's team member)`, () => {
      // The user sits on the project's team in their own slot (Super Admin / Admin are never team members)
      const SLOT: Record<string, string> = { 'Project Manager': 'projectManager', 'Project Architect': 'projectArchitect', 'Junior Architect': 'juniorArchitect', 'Site Engineer': 'siteEngineer', 'Construction Head': 'constructionHead' };
      const project = { assignment: SLOT[role] ? { [SLOT[role]]: { id: 'me' } } : {} };
      const user = asUser({ id: 'me', permissions: perms(role) });
      const visible = (Object.keys(TAB_PERMISSION) as Array<keyof typeof TAB_PERMISSION>).filter(t => isTabVisible(t, user, project)).sort();
      const expected = Object.keys(LEGACY_TABS).filter(t => LEGACY_TABS[t].includes(role)).sort();
      expect(visible).toEqual(expected);
    });
  }
});
