export interface User {
  id: string;
  phone: string;
  email: string;
  name: string;
  role: string;
  roleId?: string;
  /** Effective permissions: { key: 'OWN' | 'ASSIGNED' | 'ALL' } — resolved by the backend */
  permissions?: Record<string, 'OWN' | 'ASSIGNED' | 'ALL'>;
  /** Office geo-fence to watch, sent by the server (null/absent = not enforced for this user) */
  geoFence?: { lat: number; lng: number; radiusMeters: number } | null;
  isBlocked: boolean;
  isOnline?: boolean;
  lastLoginAt?: string | null;
  lastLogoutAt?: string | null;
  /** Last activity (any signed-in request); online = active in the last few minutes */
  lastSeenAt?: string | null;
  lastLoginLatitude?: number | null;
  lastLoginLongitude?: number | null;
}
