import { api } from './http';

export type Scope = 'OWN' | 'ASSIGNED' | 'ALL';
export interface PermissionGrant { key: string; scope?: Scope }
export interface PermissionOverrideInput {
  key: string;
  effect: 'GRANT' | 'REVOKE';
  scope?: Scope;
  reason: string;
  expiresAt?: string | null;
}

export const userApi = {
  getUsers:   () => api.get('/users'),
  getRoles:   () => api.get('/users/roles'),
  getLogs:    () => api.get('/users/logs'),
  createUser: (data: { name: string; email: string; phone: string; roleId: string }) =>
    api.post('/users', data),
  updateUser: (id: string, data: { name: string; email: string; phone: string; roleId: string }) =>
    api.put(`/users/${id}`, data),
  deleteUser:  (id: string) => api.delete(`/users/${id}`),
  toggleBlock: (userId: string, action: 'block' | 'unblock') =>
    api.post(`/users/${userId}/${action}`),

  // ── Roles & permissions ────────────────────────────────────────────────────
  getMyPermissions: () => api.get('/users/me/permissions'),
  getPermissionCatalog: () => api.get('/users/permissions/catalog'),
  getRole:     (roleId: string) => api.get(`/users/roles/${roleId}`),
  createRole:  (data: { name: string; description?: string; permissions?: PermissionGrant[] }) =>
    api.post('/users/roles', data),
  updateRole:  (roleId: string, data: { name?: string; description?: string | null; permissions?: PermissionGrant[] }) =>
    api.put(`/users/roles/${roleId}`, data),
  deleteRole:  (roleId: string) => api.delete(`/users/roles/${roleId}`),
  getUserAccess: (userId: string) => api.get(`/users/${userId}/permissions`),
  setUserOverrides: (userId: string, overrides: PermissionOverrideInput[]) =>
    api.put(`/users/${userId}/permissions`, { overrides }),
};
