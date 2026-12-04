/**
 * PermissionMatrix — module-by-module access editor, shared by the Roles screen and the
 * per-user "Customise access" panel.
 *
 * Each module row offers: None / Read / Read & Write (only the levels that apply), an Approve switch, and a data scope
 * (Own / Assigned projects / All). Expanding a row shows every individual permission
 * (button / action) with its own checkbox and scope.
 */
import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Lock, Search } from 'lucide-react';
import { scopeOptions, missingDeps, type CatalogModule, type CatalogPermission, type PermLevel, type PermSet, type Scope } from './permissionUtils.js';


interface Props {
  catalog: CatalogModule[];
  value: PermSet;
  onChange?: (next: PermSet) => void;
  readOnly?: boolean;
  /** Editor's own permissions — keys they don't hold can't be added (anti-escalation). Omit for no limit. */
  editorPerms?: PermSet;
  /** Baseline (e.g. the user's role) — keys that differ from it are highlighted. */
  baseline?: PermSet;
  baselineLabel?: string;
}

const SCOPE_RANK: Record<Scope, number> = { OWN: 1, ASSIGNED: 2, ALL: 3 };
const SCOPE_LABEL: Record<Scope, string> = { OWN: 'Own records', ASSIGNED: 'Assigned projects', ALL: 'All' };
const LEVEL_BADGE: Record<PermLevel, string> = {
  READ: 'bg-sky-50 text-sky-700 border-sky-200',
  WRITE: 'bg-amber-50 text-amber-700 border-amber-200',
  APPROVE: 'bg-violet-50 text-violet-700 border-violet-200',
  SPECIAL: 'bg-stone-100 text-stone-600 border-stone-200',
};
const LEVEL_TEXT: Record<PermLevel, string> = { READ: 'Read', WRITE: 'Write', APPROVE: 'Approve', SPECIAL: 'Special' };


/** Default scope for a newly ticked key in a module. */
function defaultScope(m: CatalogModule, p: CatalogPermission, current: PermSet): Scope {
  if (!p.scoped) return 'ALL';
  // reuse the scope already used by this module, if consistent
  const used = m.permissions.filter(x => x.scoped && current[x.key]).map(x => current[x.key]);
  if (used.length) return used[0];
  return m.scopeType === 'PROJECT' ? 'ASSIGNED' : m.scopeType === 'OWN' ? 'OWN' : 'ALL';
}

type ModuleLevel = 'NONE' | 'READ' | 'WRITE' | 'CUSTOM';

function moduleLevel(m: CatalogModule, v: PermSet): ModuleLevel {
  const R = m.permissions.filter(p => p.level === 'READ').map(p => p.key);
  const W = m.permissions.filter(p => p.level === 'WRITE').map(p => p.key);
  const has = (k: string) => !!v[k];
  const r = R.filter(has).length, w = W.filter(has).length;
  if (r === 0 && w === 0) return 'NONE';
  if (r === R.length && w === 0) return 'READ';
  if (r === R.length && w === W.length) return 'WRITE';
  return 'CUSTOM';
}

export const PermissionMatrix: React.FC<Props> = ({ catalog, value, onChange, readOnly, editorPerms, baseline, baselineLabel = 'role' }) => {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');

  const canGrant = (key: string, scope: Scope = 'ALL') =>
    !editorPerms || (!!editorPerms[key] && SCOPE_RANK[scope] <= SCOPE_RANK[editorPerms[key]]);

  /** Applies a change, never adding keys the editor can't grant. */
  const commit = (next: PermSet) => {
    if (!onChange || readOnly) return;
    const safe: PermSet = {};
    for (const [k, s] of Object.entries(next)) {
      if (value[k] === s || canGrant(k, s)) safe[k] = s;
      else if (value[k]) safe[k] = value[k]; // keep existing, don't widen
    }
    onChange(safe);
  };

  const setLevel = (m: CatalogModule, level: 'NONE' | 'READ' | 'WRITE') => {
    const next = { ...value };
    for (const p of m.permissions) {
      if (p.level === 'SPECIAL') continue;
      // Approve is its own switch: Read and Read & Write keep it as it is (approving only needs read access)
      const want = level === 'NONE' ? false
        : p.level === 'APPROVE' ? !!value[p.key]
        : level === 'WRITE' ? true
        : p.level === 'READ';
      if (want && !next[p.key]) next[p.key] = defaultScope(m, p, value);
      if (!want) delete next[p.key];
    }
    commit(next);
  };

  const setApprove = (m: CatalogModule, on: boolean) => {
    const next = { ...value };
    for (const p of m.permissions) {
      if (p.level === 'APPROVE') { if (on) next[p.key] = next[p.key] ?? defaultScope(m, p, value); else delete next[p.key]; }
      // approving needs read access to the module
      if (on && p.level === 'READ' && !next[p.key]) next[p.key] = defaultScope(m, p, value);
    }
    commit(next);
  };

  const setModuleScope = (m: CatalogModule, scope: Scope) => {
    const next = { ...value };
    for (const p of m.permissions) if (p.scoped && next[p.key]) next[p.key] = scope;
    commit(next);
  };

  const toggleKey = (m: CatalogModule, p: CatalogPermission) => {
    const next = { ...value };
    if (next[p.key]) delete next[p.key]; else next[p.key] = defaultScope(m, p, value);
    commit(next);
  };

  const setKeyScope = (key: string, scope: Scope) => commit({ ...value, [key]: scope });

  const q = query.trim().toLowerCase();
  const modules = useMemo(() => catalog.map(m => ({
    m,
    perms: q ? m.permissions.filter(p => `${p.key} ${p.label} ${p.ui}`.toLowerCase().includes(q)) : m.permissions,
  })).filter(x => !q || x.perms.length > 0 || x.m.name.toLowerCase().includes(q)), [catalog, q]);

  const total = catalog.reduce((n, m) => n + m.permissions.length, 0);
  // key → { label, module } for dependency messages
  const byKey = useMemo(() => new Map(catalog.flatMap(m => m.permissions.map(p => [p.key, { p, m }] as const))), [catalog]);
  const depLabel = (k: string) => { const e = byKey.get(k); return e ? `${e.m.name}: ${e.p.label}` : k; };
  /** Adds the first option of each missing dependency (only what the editor may grant). */
  const addDeps = (groups: string[][]) => {
    const next = { ...value };
    for (const g of groups) {
      const k = g.find(x => canGrant(x)) ?? g[0];
      const e = byKey.get(k);
      if (e && !next[k]) next[k] = defaultScope(e.m, e.p, value);
    }
    commit(next);
  };
  const selected = Object.keys(value).length;

  return (
    <div className="flex flex-col gap-2 min-h-0">
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-2 flex-1 px-3 py-1.5 border border-[var(--border)] rounded-lg bg-[var(--card-bg)]">
          <Search size={13} className="text-stone-400 shrink-0" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search a screen, button or permission…"
            className="flex-1 bg-transparent border-0 outline-none text-[12px] text-[var(--text-primary)]" />
        </div>
        <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">{selected} of {total} permissions</span>
      </div>

      <div className="border border-[var(--border)] rounded-xl overflow-hidden divide-y divide-[var(--border)]">
        {modules.map(({ m, perms }) => {
          const lvl = moduleLevel(m, value);
          const approveKeys = m.permissions.filter(p => p.level === 'APPROVE');
          const hasRead = m.permissions.some(p => p.level === 'READ');
          const hasWrite = m.permissions.some(p => p.level === 'WRITE');
          const hasLevels = hasRead || hasWrite;
          const approveOn = approveKeys.length > 0 && approveKeys.every(p => value[p.key]);
          const approveSome = approveKeys.some(p => value[p.key]);
          const scopes = scopeOptions(m);
          const selScoped = m.permissions.filter(p => p.scoped && value[p.key]).map(p => value[p.key]);
          const modScope = selScoped.length && selScoped.every(s => s === selScoped[0]) ? selScoped[0] : (selScoped.length ? 'MIXED' : '');
          const changed = baseline && m.permissions.some(p => (baseline[p.key] ?? null) !== (value[p.key] ?? null));
          const isOpen = open[m.id] || !!q;
          const incomplete = m.permissions.some(p => value[p.key] && missingDeps(p, value).length > 0);
          // Keys this level would add that the editor can't grant (they are skipped, so say so)
          const skipped = (l: 'NONE' | 'READ' | 'WRITE') => l === 'NONE' ? [] : m.permissions
            .filter(p => (p.level === 'READ' || (l === 'WRITE' && p.level === 'WRITE')) && !value[p.key] && !canGrant(p.key));
          const levelBtn = (l: 'NONE' | 'READ' | 'WRITE', label: string) => (
            <button type="button" disabled={readOnly} onClick={() => setLevel(m, l)}
              title={skipped(l).length ? `You don't hold ${skipped(l).length} of these permissions, so they will be skipped: ${skipped(l).map(p => p.label).join(', ')}` : undefined}
              className={`px-2.5 py-1 text-[11px] font-semibold border-0 cursor-pointer disabled:cursor-default transition-colors ${lvl === l ? 'bg-[#b89047] text-white' : 'bg-transparent text-[var(--text-secondary)] hover:bg-[rgba(184,144,71,0.1)]'}`}>
              {label}
            </button>
          );
          return (
            <div key={m.id} className={changed ? 'bg-amber-50/40 dark:bg-amber-950/10' : ''}>
              <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                <button type="button" onClick={() => setOpen(o => ({ ...o, [m.id]: !o[m.id] }))}
                  className="flex items-center gap-1.5 min-w-[190px] flex-1 text-left bg-transparent border-0 cursor-pointer p-0">
                  {isOpen ? <ChevronDown size={13} className="text-stone-400" /> : <ChevronRight size={13} className="text-stone-400" />}
                  <span>
                    <span className="block text-[12.5px] font-bold text-[var(--text-primary)]">{m.name}{changed && <span className="ml-1.5 text-[9px] font-bold uppercase text-amber-700">differs from {baselineLabel}</span>}{incomplete && <span className="ml-1.5 text-[9px] font-bold uppercase text-rose-600" title="Some ticked permissions need another permission to work. Expand to see.">needs other permissions</span>}</span>
                    <span className="block text-[10.5px] text-[var(--text-muted)]">{m.area}</span>
                  </span>
                </button>

                {hasLevels ? (
                  <>
                    <div className="inline-flex rounded-lg border border-[var(--border)] overflow-hidden">
                      {levelBtn('NONE', 'None')}
                      {/* Only offer levels that change something: view-only areas have no "Read & Write" */}
                      {hasRead && levelBtn('READ', 'Read')}
                      {hasWrite && levelBtn('WRITE', hasRead ? 'Read & Write' : 'Write')}
                    </div>
                    {lvl === 'CUSTOM' && <span className="text-[10px] font-bold uppercase text-stone-500">Custom</span>}
                  </>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {m.permissions.filter(p => value[p.key]).length} of {m.permissions.length} on · expand to choose
                  </span>
                )}

                {approveKeys.length > 0 && (
                  <label className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${readOnly ? '' : 'cursor-pointer'} text-[var(--text-secondary)]`}>
                    <input type="checkbox" disabled={readOnly} checked={approveOn}
                      ref={el => { if (el) el.indeterminate = !approveOn && approveSome; }}
                      onChange={e => setApprove(m, e.target.checked)} className="accent-[#b89047]" />
                    Approve
                  </label>
                )}

                {scopes.length > 1 && (
                  <select disabled={readOnly || !selScoped.length} value={modScope}
                    onChange={e => setModuleScope(m, e.target.value as Scope)}
                    className="text-[11px] border border-[var(--border)] rounded-lg px-2 py-1 bg-[var(--card-bg)] text-[var(--text-secondary)] disabled:opacity-50">
                    {!selScoped.length && <option value="">Scope</option>}
                    {modScope === 'MIXED' && <option value="MIXED">Mixed</option>}
                    {scopes.map(s => <option key={s} value={s}>{SCOPE_LABEL[s]}</option>)}
                  </select>
                )}
              </div>

              {isOpen && (
                <div className="px-3 pb-2.5 pl-8 grid gap-1">
                  {perms.map(p => {
                    const on = !!value[p.key];
                    const locked = !on && !canGrant(p.key);
                    const diff = baseline && (baseline[p.key] ?? null) !== (value[p.key] ?? null);
                    const missing = on ? missingDeps(p, value) : [];
                    return (
                      <div key={p.key} className={`flex flex-wrap items-center gap-2 px-2 py-1.5 rounded-lg ${diff ? 'bg-amber-100/60 dark:bg-amber-900/20' : 'hover:bg-[rgba(184,144,71,0.05)]'}`}>
                        <label className={`flex items-start gap-2 flex-1 min-w-[220px] ${readOnly || locked ? '' : 'cursor-pointer'}`}>
                          <input type="checkbox" checked={on} disabled={readOnly || locked} onChange={() => toggleKey(m, p)} className="accent-[#b89047] mt-0.5" />
                          <span>
                            <span className="text-[12px] font-semibold text-[var(--text-primary)]">{p.label}</span>
                            <span className={`ml-1.5 text-[9px] font-bold uppercase px-1.5 py-px rounded border ${LEVEL_BADGE[p.level]}`}>{LEVEL_TEXT[p.level]}</span>
                            {locked && <span className="ml-1.5 inline-flex items-center gap-0.5 text-[9.5px] text-stone-400"><Lock size={9} />you don't have this</span>}
                            {diff && <span className="ml-1.5 text-[9.5px] font-bold text-amber-700">{baseline![p.key] ? (on ? `scope changed` : `removed from ${baselineLabel}`) : `added to ${baselineLabel}`}</span>}
                            <span className="block text-[10.5px] text-[var(--text-muted)]">{p.ui} · <code className="text-[10px]">{p.key}</code></span>
                            {on && missing.length > 0 && (
                              <span className="block text-[10.5px] font-semibold text-rose-600">
                                Won't work without {missing.map(g => g.map(depLabel).join(' or ')).join(', and ')}
                                {!readOnly && <button type="button" onClick={(e) => { e.preventDefault(); addDeps(missing); }} className="ml-1.5 underline bg-transparent border-0 p-0 cursor-pointer text-rose-600 font-bold">Add</button>}
                              </span>
                            )}
                          </span>
                        </label>
                        {on && p.scoped && scopes.length > 1 && (
                          <select disabled={readOnly} value={value[p.key]} onChange={e => setKeyScope(p.key, e.target.value as Scope)}
                            className="text-[10.5px] border border-[var(--border)] rounded-md px-1.5 py-0.5 bg-[var(--card-bg)] text-[var(--text-secondary)]">
                            {scopes.map(s => <option key={s} value={s} disabled={!canGrant(p.key, s) && value[p.key] !== s}>{SCOPE_LABEL[s]}</option>)}
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {modules.length === 0 && <p className="text-center text-[12px] text-[var(--text-muted)] py-6">No permission matches “{query}”.</p>}
      </div>
    </div>
  );
};
