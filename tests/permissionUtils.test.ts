import { describe, it, expect } from 'vitest';
import { toPermSet, scopeOptions, buildOverrides, endOfDayIso, apiError } from '../src/components/access/permissionUtils';

describe('access editor helpers', () => {
  it('toPermSet defaults a missing scope to ALL', () => {
    expect(toPermSet([{ key: 'a.b', scope: 'OWN' }, { key: 'c.d', scope: '' }])).toEqual({ 'a.b': 'OWN', 'c.d': 'ALL' });
  });

  it('scopeOptions per module type', () => {
    const m = (scopeType: 'PROJECT' | 'OWN' | null) => ({ id: 'x', name: 'x', area: 'x', scopeType, permissions: [] });
    expect(scopeOptions(m('PROJECT'))).toEqual(['ASSIGNED', 'ALL']);
    expect(scopeOptions(m('OWN'))).toEqual(['OWN', 'ALL']);
    expect(scopeOptions(m(null))).toEqual(['ALL']);
  });

  describe('buildOverrides', () => {
    const role = { 'leads.view': 'ALL', 'projects.view': 'ASSIGNED' } as const;

    it('no change → no overrides', () => {
      expect(buildOverrides({ ...role }, { ...role }, [], 'r', null)).toEqual([]);
    });

    it('added → GRANT, removed → REVOKE, rescoped → GRANT with new scope', () => {
      const out = buildOverrides({ ...role }, { 'projects.view': 'ALL', 'tenders.view': 'ALL' }, [], 'Covering leave', '2027-01-01T00:00:00.000Z');
      const byKey = Object.fromEntries(out.map(o => [o.key, o]));
      expect(byKey['leads.view']).toMatchObject({ effect: 'REVOKE', reason: 'Covering leave' });
      expect(byKey['leads.view'].scope).toBeUndefined();
      expect(byKey['projects.view']).toMatchObject({ effect: 'GRANT', scope: 'ALL' });
      expect(byKey['tenders.view']).toMatchObject({ effect: 'GRANT', scope: 'ALL', expiresAt: '2027-01-01T00:00:00.000Z' });
    });

    it('unchanged existing exceptions keep their original reason and end date', () => {
      const existing = [{ key: 'tenders.view', effect: 'GRANT' as const, scope: 'ALL', reason: 'Old reason', expiresAt: '2026-12-31T00:00:00.000Z' }];
      const out = buildOverrides({ ...role }, { ...role, 'tenders.view': 'ALL' }, existing, 'New reason', null);
      expect(out).toEqual([{ key: 'tenders.view', effect: 'GRANT', scope: 'ALL', reason: 'Old reason', expiresAt: '2026-12-31T00:00:00.000Z' }]);
    });

    it('expired exceptions are not reused', () => {
      const existing = [{ key: 'tenders.view', effect: 'GRANT' as const, scope: 'ALL', reason: 'Old', expiresAt: '2020-01-01T00:00:00.000Z', expired: true }];
      const out = buildOverrides({ ...role }, { ...role, 'tenders.view': 'ALL' }, existing, 'Fresh', null);
      expect(out[0]).toMatchObject({ reason: 'Fresh', expiresAt: null });
    });
  });

  it('endOfDayIso / apiError', () => {
    expect(endOfDayIso('')).toBeNull();
    const iso = endOfDayIso('2027-03-15')!;
    const d = new Date(iso);
    expect([d.getHours(), d.getMinutes()]).toEqual([23, 59]);
    expect(apiError({ response: { data: { message: 'Nope' } } }, 'fallback')).toBe('Nope');
    expect(apiError(new Error('x'), 'fallback')).toBe('fallback');
  });
});

describe('missingDeps', async () => {
  const { missingDeps } = await import('../src/components/access/permissionUtils');
  const p = { key: 'site.submit', level: 'WRITE' as const, label: 'x', ui: 'x', scoped: true, requires: [['site.view'], ['projects.view']] };
  it('lists each unmet dependency group', () => {
    expect(missingDeps(p, {})).toEqual([['site.view'], ['projects.view']]);
    expect(missingDeps(p, { 'site.view': 'ASSIGNED' })).toEqual([['projects.view']]);
    expect(missingDeps(p, { 'site.view': 'ASSIGNED', 'projects.view': 'ASSIGNED' })).toEqual([]);
  });
  it('any one key of a group is enough; no requires means nothing missing', () => {
    expect(missingDeps({ ...p, requires: [['issued.view', 'pipeline.view']] }, { 'pipeline.view': 'ALL' })).toEqual([]);
    expect(missingDeps({ ...p, requires: undefined }, {})).toEqual([]);
  });
});
