import { describe, it, expect } from 'vitest';
import { slotsOf, inSlot, canOnProject } from '../src/utils/projectAccess';
import type { User } from '../src/types/user';
/** Test user with just the fields the helpers read. */
const asUser = (u: Partial<User> & Record<string, unknown>) => u as unknown as User;

const project = { assignment: { projectManager: { id: 'pm1' }, projectArchitect: { id: 'pa1' }, siteEngineer: { id: 'pm1' }, juniorArchitect: null } };

describe('project-level checks', () => {
  it('slotsOf / inSlot', () => {
    expect(slotsOf(project, 'pm1').sort()).toEqual(['pm', 'site_engineer']);
    expect(slotsOf(project, 'nobody')).toEqual([]);
    expect(slotsOf(null, 'pm1')).toEqual([]);
    expect(slotsOf(project, undefined)).toEqual([]);
    expect(inSlot(project, 'pa1', ['architect'])).toBe(true);
    expect(inSlot(project, 'pa1', ['pm'])).toBe(false);
  });

  it('ALL scope works on any project; ASSIGNED only on own team; missing key never', () => {
    const admin = asUser({ id: 'ad', permissions: { 'cdrf.form_submit': 'ALL' } });
    const pm = asUser({ id: 'pm1', permissions: { 'cdrf.form_submit': 'ASSIGNED' } });
    const other = asUser({ id: 'pm9', permissions: { 'cdrf.form_submit': 'ASSIGNED' } });
    expect(canOnProject(admin, 'cdrf.form_submit', project)).toBe(true);
    expect(canOnProject(pm, 'cdrf.form_submit', project)).toBe(true);
    expect(canOnProject(other, 'cdrf.form_submit', project)).toBe(false);
    expect(canOnProject(pm, 'design.review', project)).toBe(false);
  });

  it('slot restriction: an architect with the key still cannot act in the PM slot', () => {
    const pa = asUser({ id: 'pa1', permissions: { 'cdrf.form_submit': 'ASSIGNED' } });
    expect(canOnProject(pa, 'cdrf.form_submit', project, ['pm'])).toBe(false);
    expect(canOnProject(pa, 'cdrf.form_submit', project, ['architect'])).toBe(true);
  });
});
