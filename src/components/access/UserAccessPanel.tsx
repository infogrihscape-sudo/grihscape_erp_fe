/**
 * UserAccessPanel — "Customise access" for one person.
 *
 * Shows the same matrix as the Roles screen, prefilled with the user's effective access.
 * Anything that differs from their role is saved as a per-user exception (override) with a
 * reason and an optional end date. Resetting a row to match the role removes the exception.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, ShieldCheck, X, RotateCcw } from 'lucide-react';
import { userApi } from '../../services/users.api.js';
import { useToast } from '../../context/ToastContext.js';
import { can, isSuperAdminUser } from '../../config/permissions.js';
import type { User } from '../../types/user.js';
import { PermissionMatrix } from './PermissionMatrix.js';
import { apiError, buildOverrides, endOfDayIso, toPermSet, type CatalogModule, type ExistingOverride, type PermSet } from './permissionUtils.js';
import { btnPrimary } from '../ui/styles.js';

const btnSecondary = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-semibold text-[var(--text-secondary)] bg-[var(--card-bg)] border border-[var(--border)] hover:border-[#b89047] hover:text-[#b89047] transition-colors cursor-pointer disabled:opacity-50';
const inputBase = 'w-full bg-[var(--card-bg)] border border-[var(--border)] text-[var(--text-primary)] text-[12.5px] rounded-lg px-3 py-2 outline-none focus:border-[#b89047]';

/** Inline customiser (used in the Create User form): matrix with the role as baseline + reason/expiry. */
export const AccessCustomiser: React.FC<{
  currentUser: User;
  catalog: CatalogModule[];
  role: PermSet;
  value: PermSet;
  onChange: (v: PermSet) => void;
  reason: string; onReason: (s: string) => void;
  expiresAt: string; onExpiresAt: (s: string) => void;
  showReason: boolean;
}> = ({ currentUser, catalog, role, value, onChange, reason, onReason, expiresAt, onExpiresAt, showReason }) => {
  const editorPerms = isSuperAdminUser(currentUser) ? undefined : (currentUser.permissions as PermSet | undefined) ?? {};
  const diff = Object.keys({ ...role, ...value }).filter(k => role[k] !== value[k]).length;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <p className="text-[11.5px] text-[var(--text-muted)] flex-1">
          Starts from the role. Highlighted rows differ from the role and are saved as exceptions for this person only.
        </p>
        {diff > 0 && (
          <button type="button" onClick={() => onChange({ ...role })} className={btnSecondary} style={{ padding: '4px 8px', fontSize: 11 }}>
            <RotateCcw size={11} />Reset to role ({diff})
          </button>
        )}
      </div>
      <PermissionMatrix catalog={catalog} value={value} onChange={onChange} baseline={role} baselineLabel="role" editorPerms={editorPerms} />
      {showReason && (
        <div className="grid sm:grid-cols-[1fr_180px] gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Reason for the exception *</span>
            <input value={reason} onChange={e => onReason(e.target.value)} maxLength={300} className={inputBase} placeholder="e.g. Covering approvals while the PM is on leave" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Ends on (optional)</span>
            <input type="date" value={expiresAt} min={new Date().toISOString().slice(0, 10)} onChange={e => onExpiresAt(e.target.value)} className={inputBase} />
          </label>
        </div>
      )}
    </div>
  );
};

/** Modal for an existing user. */
export const UserAccessPanel: React.FC<{ currentUser: User; target: User; onClose: () => void; onSaved?: () => void }> = ({ currentUser, target, onClose, onSaved }) => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [catalog, setCatalog] = useState<CatalogModule[]>([]);
  const [rolePerms, setRolePerms] = useState<PermSet>({});
  const [existing, setExisting] = useState<ExistingOverride[]>([]);
  const [desired, setDesired] = useState<PermSet>({});
  const [roleName, setRoleName] = useState(target.role);
  const [locked, setLocked] = useState(false);
  const [reason, setReason] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  const canEdit = can(currentUser, 'users.manage_access') && target.id !== currentUser.id;

  useEffect(() => {
    (async () => {
      try {
        const [a, c] = await Promise.all([userApi.getUserAccess(target.id), userApi.getPermissionCatalog()]);
        const access = a.data.access;
        setCatalog(c.data.modules ?? []);
        setRolePerms(toPermSet(access.rolePermissions));
        setExisting(access.overrides ?? []);
        setDesired({ ...(access.effective ?? {}) });
        setRoleName(access.role.name);
        setLocked(!!access.role.isLocked);
      } catch (err) {
        showToast(apiError(err, 'Failed to load access.'), 'error');
        onClose();
      } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.id]);

  const overrides = useMemo(() => buildOverrides(rolePerms, desired, existing, reason.trim(), endOfDayIso(expiresAt)), [rolePerms, desired, existing, reason, expiresAt]);
  const missingReason = overrides.some(o => !o.reason);
  const activeExisting = existing.filter(o => !o.expired);

  const save = async () => {
    if (missingReason || (reason.trim() && reason.trim().length < 3 && overrides.some(o => o.reason === reason.trim()))) {
      showToast('Give a short reason (3+ characters) for the exceptions.', 'error'); return;
    }
    setSaving(true);
    try {
      await userApi.setUserOverrides(target.id, overrides);
      showToast(overrides.length ? `Access updated for ${target.name}.` : `${target.name} now has exactly the ${roleName} role's access.`, 'success');
      onSaved?.();
      onClose();
    } catch (err) {
      showToast(apiError(err, 'Failed to save access.'), 'error');
    } finally { setSaving(false); }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 bg-stone-900/40 backdrop-blur-sm" onClick={() => !saving && onClose()}>
      <div className="w-full max-w-4xl max-h-[calc(100svh-24px)] bg-[var(--card-bg)] rounded-2xl shadow-2xl border border-[rgba(184,144,71,0.3)] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border)]">
          <div>
            <h3 className="text-[14px] font-bold text-[var(--text-primary)] flex items-center gap-2"><ShieldCheck size={16} className="text-[#b89047]" />Access — {target.name}</h3>
            <p className="text-[11px] text-[var(--text-muted)]">Role: <strong>{roleName}</strong>{activeExisting.length > 0 && ` · ${activeExisting.length} exception(s)`}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 border-0 bg-transparent cursor-pointer"><X size={15} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
          {loading ? (
            <div className="py-10 text-center"><Loader2 className="inline animate-spin text-[#b89047]" /></div>
          ) : locked ? (
            <p className="text-[12px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">Super Admin always has full access. Exceptions don't apply.</p>
          ) : (
            <>
              {activeExisting.length > 0 && (
                <div className="text-[11.5px] border border-amber-200 bg-amber-50/60 rounded-lg px-3 py-2">
                  <p className="font-bold text-amber-800 mb-1">Current exceptions</p>
                  <ul className="list-disc pl-4 text-amber-900 space-y-0.5">
                    {activeExisting.map(o => (
                      <li key={o.key}><code>{o.key}</code> — {o.effect === 'GRANT' ? 'added' : 'removed'}{o.scope && o.effect === 'GRANT' ? ` (${o.scope.toLowerCase()})` : ''} · “{o.reason}”{o.expiresAt ? ` · until ${new Date(o.expiresAt).toLocaleDateString()}` : ''}</li>
                    ))}
                  </ul>
                </div>
              )}
              {!canEdit && (
                <p className="text-[11.5px] text-[var(--text-muted)]">
                  {target.id === currentUser.id ? "You can't change your own access." : 'You can view this access. Changing it needs the “Customise one user\'s access” permission.'}
                </p>
              )}
              {canEdit ? (
                <AccessCustomiser currentUser={currentUser} catalog={catalog} role={rolePerms} value={desired} onChange={setDesired}
                  reason={reason} onReason={setReason} expiresAt={expiresAt} onExpiresAt={setExpiresAt} showReason={missingReason || !!reason} />
              ) : (
                <PermissionMatrix catalog={catalog} value={desired} readOnly baseline={rolePerms} baselineLabel="role" />
              )}
            </>
          )}
        </div>

        {canEdit && !locked && !loading && (
          <div className="flex items-center gap-2 px-5 py-3 border-t border-[var(--border)]">
            <span className="text-[11px] text-[var(--text-muted)] flex-1">{overrides.length} exception(s) will be saved</span>
            <button onClick={onClose} className={btnSecondary} disabled={saving}>Cancel</button>
            <button onClick={save} className={btnPrimary} disabled={saving || missingReason}>
              {saving ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}Save access
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
