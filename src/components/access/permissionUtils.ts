/** Pure helpers shared by the access components (kept out of component files for fast refresh). */
import type { PermissionOverrideInput } from '../../services/users.api.js';

export type Scope = 'OWN' | 'ASSIGNED' | 'ALL';
export type PermLevel = 'READ' | 'WRITE' | 'APPROVE' | 'SPECIAL';
export type PermSet = Record<string, Scope>;

export interface CatalogPermission {
  key: string; level: PermLevel; label: string; ui: string; scoped: boolean;
  /** Dependencies from the server: each list means "any one of these", every list is needed. */
  requires?: string[][];
}
export interface CatalogModule { id: string; name: string; area: string; scopeType: 'PROJECT' | 'OWN' | null; permissions: CatalogPermission[] }
export interface ExistingOverride { key: string; effect: 'GRANT' | 'REVOKE'; scope: string | null; reason: string; expiresAt: string | null; expired?: boolean }

/** Converts a list of grants from the API into a PermSet. */
export const toPermSet = (list: Array<{ key: string; scope: string }>): PermSet =>
  Object.fromEntries(list.map(g => [g.key, (g.scope as Scope) || 'ALL']));

export function scopeOptions(m: CatalogModule): Scope[] {
  if (m.scopeType === 'PROJECT') return ['ASSIGNED', 'ALL'];
  if (m.scopeType === 'OWN') return ['OWN', 'ALL'];
  return ['ALL'];
}

/**
 * Turns "desired access" into the override list the API stores:
 * keys added vs the role → GRANT, keys removed → REVOKE, scope changes → GRANT with the new scope.
 * Unchanged exceptions keep their original reason and end date; new or changed ones get `reason`/`expiresAt`.
 */
export function buildOverrides(role: PermSet, desired: PermSet, existing: ExistingOverride[], reason: string, expiresAt: string | null): PermissionOverrideInput[] {
  const prev = new Map(existing.filter(o => !o.expired).map(o => [o.key, o]));
  const out: PermissionOverrideInput[] = [];
  const keys = new Set([...Object.keys(role), ...Object.keys(desired)]);
  for (const key of keys) {
    const r = role[key], d = desired[key];
    if (r === d) continue;
    const effect: 'GRANT' | 'REVOKE' = d ? 'GRANT' : 'REVOKE';
    const p = prev.get(key);
    const same = p && p.effect === effect && (effect === 'REVOKE' || p.scope === d);
    out.push({
      key, effect, ...(d ? { scope: d } : {}),
      reason: same ? p!.reason : reason,
      expiresAt: same ? p!.expiresAt : expiresAt,
    });
  }
  return out;
}

/** Dependencies of a permission that `value` does not satisfy. */
export const missingDeps = (p: CatalogPermission, value: PermSet): string[][] =>
  (p.requires ?? []).filter(group => !group.some(k => value[k]));

/** End of the chosen day, as ISO, or null. */
export const endOfDayIso = (d: string) => (d ? new Date(`${d}T23:59:59`).toISOString() : null);

/** Message from an API error. */
export const apiError = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;
