import type {
  AttendanceEntry,
  AuthConfig,
  AuthUser,
  ContributionReminderConfig,
  CreatePlanInput,
  JoinRequestItem,
  MemberStatus,
  PermissionKey,
  PlanActivity,
  PlanDocument,
  PlanMember,
  PlanMetaPatch,
  PlanSummary,
  RosterMember,
  TelegramWidgetUser,
} from '../types';

const TOKEN_KEY = 'plan_tracker_session_token';
const ACTIVE_PLAN_KEY = 'plan_tracker_active_plan_id';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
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

export function getStoredActivePlanId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_PLAN_KEY);
  } catch {
    return null;
  }
}

export function setStoredActivePlanId(planId: string | null): void {
  try {
    if (planId) window.localStorage.setItem(ACTIVE_PLAN_KEY, planId);
    else window.localStorage.removeItem(ACTIVE_PLAN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(path: string, init: RequestInit = {}, planId?: string | null): Promise<T> {
  const token = getStoredSessionToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const activePlanId = planId !== undefined ? planId : getStoredActivePlanId();
  if (activePlanId) {
    headers.set('X-Plan-Id', activePlanId);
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
    throw new ApiError(res.status, message, payload?.code);
  }

  return payload as T;
}

export interface SessionStatePayload {
  user: AuthUser;
  plans: PlanSummary[];
  joinRequests: JoinRequestItem[];
  pendingByPlan: Record<string, number>;
  pendingCreatorsCount: number;
}

export interface AuthSessionResponse extends SessionStatePayload {
  token: string;
}

export const api = {
  getAuthConfig(): Promise<AuthConfig> {
    return request<AuthConfig>('/api/auth/config', {}, null);
  },

  loginWithTelegramWebApp(initData: string): Promise<AuthSessionResponse> {
    return request<AuthSessionResponse>(
      '/api/auth/telegram-webapp',
      { method: 'POST', body: JSON.stringify({ initData }) },
      null
    );
  },

  loginWithTelegramWidget(data: TelegramWidgetUser): Promise<AuthSessionResponse> {
    return request<AuthSessionResponse>(
      '/api/auth/telegram-widget',
      { method: 'POST', body: JSON.stringify(data) },
      null
    );
  },

  loginDev(role: 'superadmin' | 'creator' | 'guest'): Promise<AuthSessionResponse> {
    return request<AuthSessionResponse>(
      '/api/auth/dev-login',
      { method: 'POST', body: JSON.stringify({ role }) },
      null
    );
  },

  getMe(): Promise<SessionStatePayload> {
    return request('/api/auth/me', {}, null);
  },

  logout(): Promise<{ ok: boolean }> {
    return request('/api/auth/logout', { method: 'POST' }, null);
  },

  requestCreatorAccess(): Promise<{ ok: boolean; notified: boolean; user: AuthUser }> {
    return request('/api/creator/request', { method: 'POST' }, null);
  },

  superadminListCreators(): Promise<{ users: AuthUser[] }> {
    return request('/api/superadmin/creators', {}, null);
  },

  superadminSetCreatorStatus(
    telegramId: string,
    status: 'approved' | 'revoked'
  ): Promise<{ user: AuthUser }> {
    return request(
      `/api/superadmin/creators/${encodeURIComponent(telegramId)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      null
    );
  },

  listPlans(): Promise<{
    plans: PlanSummary[];
    joinRequests: JoinRequestItem[];
    pendingByPlan: Record<string, number>;
  }> {
    return request('/api/plans', {}, null);
  },

  createPlan(input: CreatePlanInput): Promise<{ plan: PlanDocument; planSummary: PlanSummary }> {
    return request('/api/plans', { method: 'POST', body: JSON.stringify(input) }, null);
  },

  joinPlanByInviteCode(inviteCode: string): Promise<{
    ok: boolean;
    status: MemberStatus;
    planId: string;
    teamName: string;
    plans: PlanSummary[];
    joinRequests: JoinRequestItem[];
    pendingByPlan: Record<string, number>;
  }> {
    return request('/api/plans/join', { method: 'POST', body: JSON.stringify({ inviteCode }) }, null);
  },

  getPlan(planId: string): Promise<{ plan: PlanDocument; membership: PlanSummary }> {
    return request('/api/plan', {}, planId);
  },

  updatePlanMeta(planId: string, patch: PlanMetaPatch): Promise<{ plan: PlanDocument }> {
    return request('/api/plan/meta', { method: 'PATCH', body: JSON.stringify(patch) }, planId);
  },

  createActivity(
    planId: string,
    activity: Omit<PlanActivity, 'id' | 'order'>
  ): Promise<{ plan: PlanDocument; activity: PlanActivity }> {
    return request(
      '/api/plan/activities',
      { method: 'POST', body: JSON.stringify(activity) },
      planId
    );
  },

  updateActivity(
    planId: string,
    id: string,
    patch: Partial<PlanActivity>
  ): Promise<{ plan: PlanDocument; activity: PlanActivity }> {
    return request(
      `/api/plan/activities/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
      planId
    );
  },

  adjustProgress(
    planId: string,
    id: string,
    delta: number
  ): Promise<{ plan: PlanDocument; activity: PlanActivity }> {
    return request(
      `/api/plan/activities/${encodeURIComponent(id)}/progress`,
      { method: 'PATCH', body: JSON.stringify({ delta }) },
      planId
    );
  },

  setActivityCost(
    planId: string,
    id: string,
    plannedCost: number | null
  ): Promise<{ plan: PlanDocument; activity: PlanActivity }> {
    return request(
      `/api/plan/activities/${encodeURIComponent(id)}/cost`,
      { method: 'PATCH', body: JSON.stringify({ plannedCost }) },
      planId
    );
  },

  getPlanRoster(planId: string): Promise<{ members: RosterMember[] }> {
    return request('/api/plan/roster', {}, planId);
  },

  saveAttendance(
    planId: string,
    activityId: string,
    date: string,
    entries: Record<string, AttendanceEntry>
  ): Promise<{ plan: PlanDocument; activity: PlanActivity }> {
    return request(
      `/api/plan/activities/${encodeURIComponent(activityId)}/attendance`,
      { method: 'PUT', body: JSON.stringify({ date, entries }) },
      planId
    );
  },

  deleteActivity(planId: string, id: string): Promise<{ plan: PlanDocument }> {
    return request(
      `/api/plan/activities/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      planId
    );
  },

  importPlan(
    planId: string,
    title: string | undefined,
    activities: PlanActivity[]
  ): Promise<{ plan: PlanDocument }> {
    return request(
      '/api/plan/import',
      { method: 'POST', body: JSON.stringify({ title, activities }) },
      planId
    );
  },

  resetPlan(planId: string): Promise<{ plan: PlanDocument }> {
    return request('/api/plan/reset', { method: 'POST' }, planId);
  },

  getPlanMembers(planId: string): Promise<{
    members: PlanMember[];
    inviteCode: string;
    inviteLink: string;
    directAppLink?: string;
    addToGroupLink?: string;
    allowSubPlans?: boolean;
    linkedChatTitle?: string;
    linkedChatType?: string;
    defaultMemberPermissions: PermissionKey[];
  }> {
    return request(`/api/plans/${encodeURIComponent(planId)}/members`, {}, planId);
  },

  setAllowSubPlans(planId: string, allowSubPlans: boolean): Promise<{ allowSubPlans: boolean }> {
    return request(
      `/api/plans/${encodeURIComponent(planId)}/subplans-setting`,
      { method: 'PATCH', body: JSON.stringify({ allowSubPlans }) },
      planId
    );
  },

  broadcastPlanToGroup(planId: string): Promise<{ ok: boolean }> {
    return request(`/api/plans/${encodeURIComponent(planId)}/group/broadcast`, { method: 'POST' }, planId);
  },

  unlinkPlanGroup(planId: string): Promise<{ ok: boolean }> {
    return request(`/api/plans/${encodeURIComponent(planId)}/group/unlink`, { method: 'POST' }, planId);
  },

  getPlanAnnouncements(planId: string): Promise<{
    urgentAnnouncement: string;
    announcementUpdatedAt: string | null;
    contributionReminder: ContributionReminderConfig;
  }> {
    return request(`/api/plans/${encodeURIComponent(planId)}/announcements`, {}, planId);
  },

  savePlanAnnouncements(
    planId: string,
    payload: { urgentAnnouncement?: string; contributionReminder?: ContributionReminderConfig }
  ): Promise<{
    urgentAnnouncement: string;
    announcementUpdatedAt: string | null;
    contributionReminder: ContributionReminderConfig;
  }> {
    return request(
      `/api/plans/${encodeURIComponent(planId)}/announcements`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      planId
    );
  },

  sendUrgentAnnouncement(
    planId: string,
    text: string
  ): Promise<{ ok: boolean; sent: number; total: number; urgentAnnouncement: string }> {
    return request(
      `/api/plans/${encodeURIComponent(planId)}/announcements/send`,
      { method: 'POST', body: JSON.stringify({ text }) },
      planId
    );
  },

  sendContributionReminderNow(
    planId: string,
    message: string
  ): Promise<{ ok: boolean; sent: number; total: number }> {
    return request(
      `/api/plans/${encodeURIComponent(planId)}/reminders/send`,
      { method: 'POST', body: JSON.stringify({ message }) },
      planId
    );
  },

  rotateInviteCode(planId: string): Promise<{ inviteCode: string; inviteLink: string }> {
    return request(
      `/api/plans/${encodeURIComponent(planId)}/invite/rotate`,
      { method: 'POST' },
      planId
    );
  },

  setPlanDefaultPermissions(
    planId: string,
    permissions: PermissionKey[]
  ): Promise<{ defaultMemberPermissions: PermissionKey[]; members: PlanMember[] }> {
    return request(
      `/api/plans/${encodeURIComponent(planId)}/default-permissions`,
      { method: 'PATCH', body: JSON.stringify({ permissions }) },
      planId
    );
  },

  setPlanMemberStatus(
    planId: string,
    telegramId: string,
    status: MemberStatus
  ): Promise<{ member: PlanMember }> {
    return request(
      `/api/plans/${encodeURIComponent(planId)}/members/${encodeURIComponent(telegramId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      planId
    );
  },

  setPlanMemberRole(
    planId: string,
    telegramId: string,
    role: 'member' | 'admin'
  ): Promise<{ member: PlanMember }> {
    return request(
      `/api/plans/${encodeURIComponent(planId)}/members/${encodeURIComponent(telegramId)}/role`,
      { method: 'PATCH', body: JSON.stringify({ role }) },
      planId
    );
  },

  setPlanMemberPermissions(
    planId: string,
    telegramId: string,
    permissions: PermissionKey[] | null
  ): Promise<{ member: PlanMember }> {
    return request(
      `/api/plans/${encodeURIComponent(planId)}/members/${encodeURIComponent(telegramId)}/permissions`,
      { method: 'PATCH', body: JSON.stringify({ permissions }) },
      planId
    );
  },
};
