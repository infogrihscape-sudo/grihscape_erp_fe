/**
 * RolesManager — the Roles tab of User Management.
 * Lists roles; create / edit (name, description, permission matrix) / delete.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Edit2, Trash2, Lock, ShieldCheck, Copy, X, Loader2, Eye } from 'lucide-react';
import { userApi } from '../../services/users.api.js';
import { useToast } from '../../context/ToastContext.js';
import { can, isSuperAdminUser } from '../../config/permissions.js';
import type { User } from '../../types/user.js';
import { PermissionMatrix } from './PermissionMatrix.js';
import { apiError, toPermSet, type CatalogModule, type PermSet } from './permissionUtils.js';
import { btnPrimary } from '../ui/styles.js';

export interface RoleSummary {
  id: string; name: string; description: string | null;
  isSystem: boolean; isLocked: boolean; userCount: number; permissionCount: number;
  createdAt: string; updatedAt?: string;
}

const btnSecondary = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-semibold text-[var(--text-secondary)] bg-[var(--card-bg)] border border-[var(--border)] hover:border-[#b89047] hover:text-[#b89047] transition-colors cursor-pointer disabled:opacity-50';
const inputBase = 'w-full bg-[var(--card-bg)] border border-[var(--border)] text-[var(--text-primary)] text-[13px] rounded-lg px-3 py-2 outline-none focus:border-[#b89047]';

interface EditorState {
  mode: 'create' | 'edit' | 'view';
  roleId?: string;
  isSystem?: boolean;
  name: string;
  description: string;
  perms: PermSet;
  original: PermSet;
}

export const RolesManager: React.FC<{ currentUser: User; onRolesChanged?: () => void }> = ({ currentUser, onRolesChanged }) => {
  const { showToast } = useToast();
  const canManage = can(currentUser, 'roles.manage');
  // Super Admin can grant anything; everyone else only what they hold themselves
  const editorPerms = isSuperAdminUser(currentUser) ? undefined : (currentUser.permissions as PermSet | undefined) ?? {};

  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [catalog, setCatalog] = useState<CatalogModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<RoleSummary | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([userApi.getRoles(), userApi.getPermissionCatalog()]);
      setRoles(r.data.roles ?? []);
      setCatalog(c.data.modules ?? []);
    } catch (err) {
      showToast(apiError(err, 'Failed to load roles.'), 'error');
    } finally { setLoading(false); }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const openRole = async (role: RoleSummary, mode: 'edit' | 'view') => {
    try {
      const res = await userApi.getRole(role.id);
      const perms = toPermSet(res.data.role.permissions ?? []);
      setEditor({ mode, roleId: role.id, isSystem: role.isSystem, name: role.name, description: role.description ?? '', perms, original: perms });
    } catch (err) {
      showToast(apiError(err, 'Failed to load role.'), 'error');
    }
  };

  const openCreate = async (cloneFrom?: RoleSummary) => {
    let perms: PermSet = {};
    if (cloneFrom) {
      try { perms = toPermSet((await userApi.getRole(cloneFrom.id)).data.role.permissions ?? []); }
      catch { /* start empty */ }
      // drop what the editor cannot grant
      if (editorPerms) perms = Object.fromEntries(Object.entries(perms).filter(([k]) => editorPerms[k]));
    }
    setEditor({ mode: 'create', name: cloneFrom ? `${cloneFrom.name} (copy)` : '', description: '', perms, original: {} });
  };

  const save = async () => {
    if (!editor) return;
    const name = editor.name.trim();
    if (name.length < 2) { showToast('Role name must be at least 2 characters.', 'error'); return; }
    const permissions = Object.entries(editor.perms).map(([key, scope]) => ({ key, scope }));
    setSaving(true);
    try {
      if (editor.mode === 'create') {
        await userApi.createRole({ name, description: editor.description.trim() || undefined, permissions });
        showToast(`Role "${name}" created.`, 'success');
      } else if (editor.roleId) {
        await userApi.updateRole(editor.roleId, {
          ...(editor.isSystem ? {} : { name }),
          description: editor.description.trim() || null,
          permissions,
        });
        showToast(`Role "${name}" updated. Changes apply to its users immediately.`, 'success');
      }
      setEditor(null);
      await load();
      onRolesChanged?.();
    } catch (err) {
      showToast(apiError(err, 'Failed to save role.'), 'error');
    } finally { setSaving(false); }
  };

  const doDelete = async (role: RoleSummary) => {
    try {
      await userApi.deleteRole(role.id);
      showToast(`Role "${role.name}" deleted.`, 'success');
      setConfirmDelete(null);
      await load();
      onRolesChanged?.();
    } catch (err) {
      showToast(apiError(err, 'Failed to delete role.'), 'error');
      setConfirmDelete(null);
    }
  };

  const added = editor ? Object.keys(editor.perms).filter(k => !editor.original[k]).length : 0;
  const removed = editor ? Object.keys(editor.original).filter(k => !editor.perms[k]).length : 0;

  return (
    <div className="flex flex-col flex-grow min-h-0 gap-3">
      <div className="flex items-center gap-2">
        <p className="text-[12px] text-[var(--text-muted)] flex-1">
          A role is a saved set of permissions. Changing a role changes access for every user who has it, straight away.
        </p>
        {canManage && (
          <button onClick={() => openCreate()} className={btnPrimary}><Plus size={14} /><span>Add Role</span></button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-auto border border-[var(--border)] rounded-xl">
        <table className="erp-table min-w-[720px]">
          <thead>
            <tr>
              <th className="sticky top-0 z-10">Role</th>
              <th className="sticky top-0 z-10">Description</th>
              <th className="sticky top-0 z-10">Permissions</th>
              <th className="sticky top-0 z-10">Users</th>
              <th className="sticky top-0 z-10">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="text-center py-8 text-[12px] text-stone-400"><Loader2 size={16} className="inline animate-spin" /></td></tr>
            ) : roles.map((r, i) => (
              <tr key={r.id} className="row-enter" style={{ "--row-index": i } as React.CSSProperties}>
                <td className="whitespace-nowrap font-semibold text-[var(--text-primary)]">
                  {r.name}
                  {r.isLocked
                    ? <span className="ml-2 inline-flex items-center gap-0.5 text-[9.5px] font-bold uppercase text-rose-600"><Lock size={9} />Locked</span>
                    : r.isSystem && <span className="ml-2 text-[9.5px] font-bold uppercase text-stone-400">Built-in</span>}
                </td>
                <td className="text-[12px] text-[var(--text-secondary)]">{r.description || '—'}</td>
                <td className="text-[12px]">{r.isLocked ? 'All (always)' : r.permissionCount}</td>
                <td className="text-[12px]">{r.userCount}</td>
                <td className="whitespace-nowrap">
                  <div className="inline-flex gap-1">
                    {r.isLocked || !canManage ? (
                      <button onClick={() => openRole(r, 'view')} className={btnSecondary} style={{ padding: '5px 10px', fontSize: 11 }}><Eye size={11} />View</button>
                    ) : (
                      <button onClick={() => openRole(r, 'edit')} className={btnSecondary} style={{ padding: '5px 10px', fontSize: 11 }}><Edit2 size={11} />Edit</button>
                    )}
                    {canManage && !r.isLocked && (
                      <button onClick={() => openCreate(r)} className={btnSecondary} style={{ padding: '5px 10px', fontSize: 11 }} title="Create a new role starting from this one"><Copy size={11} />Copy</button>
                    )}
                    {canManage && !r.isSystem && (
                      <button onClick={() => setConfirmDelete(r)} disabled={r.userCount > 0}
                        title={r.userCount > 0 ? 'Move its users to another role first' : 'Delete role'}
                        className={`${btnSecondary} text-rose-600`} style={{ padding: '5px 10px', fontSize: 11 }}><Trash2 size={11} />Delete</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editor && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 bg-stone-900/40 backdrop-blur-sm" onClick={() => !saving && setEditor(null)}>
          <div className="w-full max-w-4xl max-h-[calc(100svh-24px)] bg-[var(--card-bg)] rounded-2xl shadow-2xl border border-[rgba(184,144,71,0.3)] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-[#b89047]" />
                <h3 className="text-[14px] font-bold text-[var(--text-primary)]">
                  {editor.mode === 'create' ? 'New role' : editor.mode === 'view' ? editor.name : `Edit role — ${editor.name}`}
                </h3>
              </div>
              <button onClick={() => setEditor(null)} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 border-0 bg-transparent cursor-pointer"><X size={15} /></button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
              {editor.mode !== 'view' && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Role name</span>
                    <input value={editor.name} disabled={editor.isSystem} maxLength={60}
                      onChange={e => setEditor({ ...editor, name: e.target.value })} className={inputBase} placeholder="e.g. Site Supervisor" />
                    {editor.isSystem && <span className="text-[10.5px] text-[var(--text-muted)]">Built-in role names can't be changed; permissions can.</span>}
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Description</span>
                    <input value={editor.description} maxLength={300}
                      onChange={e => setEditor({ ...editor, description: e.target.value })} className={inputBase} placeholder="What this role is for" />
                  </label>
                </div>
              )}
              {editor.mode === 'view' && roles.find(r => r.id === editor.roleId)?.isLocked && (
                <p className="text-[12px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">Super Admin is locked: it always has every permission and can't be edited or deleted.</p>
              )}
              <PermissionMatrix
                catalog={catalog}
                value={editor.perms}
                readOnly={editor.mode === 'view'}
                editorPerms={editorPerms}
                baseline={editor.mode === 'edit' ? editor.original : undefined}
                baselineLabel="saved role"
                onChange={perms => setEditor(e => e && ({ ...e, perms }))}
              />
            </div>

            {editor.mode !== 'view' && (
              <div className="flex items-center gap-2 px-5 py-3 border-t border-[var(--border)]">
                <span className="text-[11px] text-[var(--text-muted)] flex-1">
                  {editor.mode === 'edit' && (added || removed) ? `${added} added, ${removed} removed` : `${Object.keys(editor.perms).length} permissions selected`}
                </span>
                <button onClick={() => setEditor(null)} className={btnSecondary} disabled={saving}>Cancel</button>
                <button onClick={save} className={btnPrimary} disabled={saving}>
                  {saving ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                  {editor.mode === 'create' ? 'Create role' : 'Save changes'}
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}

      {confirmDelete && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-stone-900/40" onClick={() => setConfirmDelete(null)}>
          <div className="w-full max-w-[380px] bg-[var(--card-bg)] rounded-2xl shadow-xl p-6" onClick={e => e.stopPropagation()}>
            <h3 className="text-[14px] font-bold mb-2 text-[var(--text-primary)]">Delete role “{confirmDelete.name}”?</h3>
            <p className="text-[12px] text-[var(--text-secondary)] mb-4">This can't be undone.</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(null)} className={`${btnSecondary} flex-1 justify-center`}>Cancel</button>
              <button onClick={() => doDelete(confirmDelete)} className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-[12px] font-semibold text-white bg-rose-600 hover:bg-rose-700 border-0 cursor-pointer">Delete</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};
