import type {
  ApprovalStatus,
  AuthConfig,
  AuthUser,
  PermissionKey,
  PlanActivity,
  PlanDocument,
  PlanMetaPatch,
  TelegramWidgetUser,
  UserRole,
  WorkspaceMode,
} from '../types';

const TOKEN_KEY = 'karoora_beriyaansii_session_token';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getStoredSessionToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredSessionToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await res.json() : null;

  if (!res.ok) {
    const message = payload?.error || `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }

  return payload as T;
}

export interface AuthSessionResponse {
  token: string;
  user: AuthUser;
  defaultUserPermissions: PermissionKey[];
  requireApproval: boolean;
}

export const api = {
  getAuthConfig(): Promise<AuthConfig> {
    return request<AuthConfig>('/api/auth/config');
  },

  loginWithTelegramWebApp(initData: string): Promise<AuthSessionResponse> {
    return request<AuthSessionResponse>('/api/auth/telegram-webapp', {
      method: 'POST',
      body: JSON.stringify({ initData }),
    });
  },

  loginWithTelegramWidget(data: TelegramWidgetUser): Promise<AuthSessionResponse> {
    return request<AuthSessionResponse>('/api/auth/telegram-widget', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  loginDev(role: UserRole | 'pending'): Promise<AuthSessionResponse> {
    return request<AuthSessionResponse>('/api/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
  },

  getMe(): Promise<{ user: AuthUser; defaultUserPermissions: PermissionKey[]; requireApproval: boolean }> {
    return request('/api/auth/me');
  },

  requestAccess(): Promise<{ ok: boolean; notified: boolean; user: AuthUser }> {
    return request('/api/auth/request-access', { method: 'POST' });
  },

  logout(): Promise<{ ok: boolean }> {
    return request('/api/auth/logout', { method: 'POST' });
  },

  getPlan(): Promise<{ workspaceId: string; plan: PlanDocument }> {
    return request('/api/plan');
  },

  updatePlanMeta(patch: PlanMetaPatch): Promise<{ plan: PlanDocument }> {
    return request('/api/plan/meta', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  createActivity(activity: Omit<PlanActivity, 'id' | 'order'>): Promise<{ plan: PlanDocument; activity: PlanActivity }> {
    return request('/api/plan/activities', {
      method: 'POST',
      body: JSON.stringify(activity),
    });
  },

  updateActivity(id: string, patch: Partial<PlanActivity>): Promise<{ plan: PlanDocument; activity: PlanActivity }> {
    return request(`/api/plan/activities/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  adjustProgress(id: string, delta: number): Promise<{ plan: PlanDocument; activity: PlanActivity }> {
    return request(`/api/plan/activities/${encodeURIComponent(id)}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ delta }),
    });
  },

  setActivityCost(id: string, plannedCost: number | null): Promise<{ plan: PlanDocument; activity: PlanActivity }> {
    return request(`/api/plan/activities/${encodeURIComponent(id)}/cost`, {
      method: 'PATCH',
      body: JSON.stringify({ plannedCost }),
    });
  },

  deleteActivity(id: string): Promise<{ plan: PlanDocument }> {
    return request(`/api/plan/activities/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  importPlan(title: string | undefined, activities: PlanActivity[]): Promise<{ plan: PlanDocument }> {
    return request('/api/plan/import', {
      method: 'POST',
      body: JSON.stringify({ title, activities }),
    });
  },

  resetPlan(): Promise<{ plan: PlanDocument }> {
    return request('/api/plan/reset', {
      method: 'POST',
    });
  },

  adminGetUsers(): Promise<{
    users: AuthUser[];
    defaultUserPermissions: PermissionKey[];
    requireApproval: boolean;
    allPermissions: PermissionKey[];
  }> {
    return request('/api/admin/users');
  },

  adminSetSettings(patch: { requireApproval: boolean }): Promise<{ requireApproval: boolean }> {
    return request('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  adminSetUserApproval(
    telegramId: string,
    status: ApprovalStatus,
    workspaceMode?: WorkspaceMode
  ): Promise<{ user: AuthUser }> {
    return request(`/api/admin/users/${encodeURIComponent(telegramId)}/approval`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(workspaceMode ? { workspaceMode } : {}) }),
    });
  },

  adminSetDefaultPermissions(permissions: PermissionKey[]): Promise<{
    defaultUserPermissions: PermissionKey[];
    users: AuthUser[];
  }> {
    return request('/api/admin/default-permissions', {
      method: 'PATCH',
      body: JSON.stringify({ permissions }),
    });
  },

  adminSetUserRole(telegramId: string, role: UserRole): Promise<{ user: AuthUser }> {
    return request(`/api/admin/users/${encodeURIComponent(telegramId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  },

  adminSetUserPermissions(
    telegramId: string,
    permissions: PermissionKey[] | null
  ): Promise<{ user: AuthUser }> {
    return request(`/api/admin/users/${encodeURIComponent(telegramId)}/permissions`, {
      method: 'PATCH',
      body: JSON.stringify({ permissions }),
    });
  },
};
