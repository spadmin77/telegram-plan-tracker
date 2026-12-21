export const SHARED_WORKSPACE_ID = 'ws-shared';

export const ADMIN_ONLY_PERMISSIONS = [
  'create_activity',
  'edit_activity',
  'delete_activity',
  'import_data',
  'reset_plan',
];

export const USER_CONFIGURABLE_PERMISSIONS = [
  'view_overview',
  'view_activities',
  'track_progress',
  'view_budget',
  'edit_budget',
  'share_summary',
  'export_data',
];

export const ALL_PERMISSIONS = [
  'view_overview',
  'view_activities',
  'track_progress',
  'create_activity',
  'edit_activity',
  'delete_activity',
  'view_budget',
  'edit_budget',
  'share_summary',
  'export_data',
  'import_data',
  'reset_plan',
];

export const DEFAULT_USER_PERMISSIONS = [
  'view_overview',
  'view_activities',
  'view_budget',
  'share_summary',
];

export const ROLE_RANK = {
  user: 1,
  admin: 2,
  superadmin: 3,
};

const ADMIN_ONLY_SET = new Set(ADMIN_ONLY_PERMISSIONS);
const USER_ALLOWED_SET = new Set(USER_CONFIGURABLE_PERMISSIONS);
const ALL_ALLOWED_SET = new Set(ALL_PERMISSIONS);

export function isValidRole(role) {
  return role === 'user' || role === 'admin' || role === 'superadmin';
}

export function isValidApprovalStatus(status) {
  return status === 'pending' || status === 'approved' || status === 'blocked';
}

export function isValidWorkspaceMode(mode) {
  return mode === 'shared' || mode === 'own';
}

export function isWorkspaceAdmin(user) {
  if (!user || (user.approvalStatus && user.approvalStatus !== 'approved')) return false;
  return (
    user.role === 'superadmin' ||
    user.role === 'admin' ||
    user.workspaceMode === 'own'
  );
}

export function sanitizePermissions(input) {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((p) => typeof p === 'string' && ALL_ALLOWED_SET.has(p)))];
}

export function sanitizeUserPermissions(input) {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((p) => typeof p === 'string' && USER_ALLOWED_SET.has(p)))];
}

export function resolveEffectivePermissions(user, defaultUserPermissions) {
  if (user.approvalStatus && user.approvalStatus !== 'approved') {
    return [];
  }
  if (user.role === 'superadmin' || user.role === 'admin') {
    return [...ALL_PERMISSIONS];
  }
  // A subscriber approved for their own private workspace administers their own plan.
  if (user.workspaceMode === 'own') {
    return [...ALL_PERMISSIONS];
  }
  if (Array.isArray(user.customPermissions)) {
    return sanitizeUserPermissions(user.customPermissions);
  }
  return sanitizeUserPermissions(defaultUserPermissions);
}

export function hasPermission(user, defaultUserPermissions, permission) {
  if (user.approvalStatus && user.approvalStatus !== 'approved') {
    return false;
  }
  if (user.role === 'superadmin' || user.role === 'admin') return true;
  if (user.workspaceMode === 'own') return true;
  if (ADMIN_ONLY_SET.has(permission)) return false;
  const effective = resolveEffectivePermissions(user, defaultUserPermissions);
  return effective.includes(permission);
}

export function createBlankPlan({
  teamName = 'My Plan',
  organization = '',
  yearLabel = String(new Date().getFullYear()),
  currencyLabel = 'ETB',
} = {}) {
  const safeTeam = String(teamName || 'My Plan').trim().slice(0, 80) || 'My Plan';
  const safeOrg = String(organization || '').trim().slice(0, 120);
  const safeYear = String(yearLabel || new Date().getFullYear()).trim().slice(0, 16);
  const safeCurrency = String(currencyLabel || 'ETB').trim().slice(0, 20) || 'ETB';
  return {
    version: 1,
    title: safeOrg ? `${safeOrg} — ${safeTeam} (${safeYear})` : `${safeTeam} (${safeYear})`,
    organization: safeOrg,
    teamName: safeTeam,
    yearLabel: safeYear,
    sourceFileName: '',
    currencyLabel: safeCurrency,
    updatedAt: new Date().toISOString(),
    activities: [],
  };
}
