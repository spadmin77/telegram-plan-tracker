import crypto from 'node:crypto';

export const ADMIN_ONLY_PERMISSIONS = [
  'create_activity',
  'edit_activity',
  'delete_activity',
  'manage_attendance',
  'import_data',
  'reset_plan',
];

export const USER_CONFIGURABLE_PERMISSIONS = [
  'view_overview',
  'view_activities',
  'track_progress',
  'view_budget',
  'edit_budget',
  'view_reports',
  'create_subplan',
  'send_announcements',
  'share_summary',
  'export_data',
];

export const ALL_PERMISSIONS = [
  'view_overview',
  'view_activities',
  'track_progress',
  'manage_attendance',
  'create_activity',
  'edit_activity',
  'delete_activity',
  'view_budget',
  'edit_budget',
  'view_reports',
  'create_subplan',
  'send_announcements',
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

export const PLAN_ROLE_RANK = {
  member: 1,
  admin: 2,
  owner: 3,
};

const ADMIN_ONLY_SET = new Set(ADMIN_ONLY_PERMISSIONS);
const USER_ALLOWED_SET = new Set(USER_CONFIGURABLE_PERMISSIONS);
const ALL_ALLOWED_SET = new Set(ALL_PERMISSIONS);

// Unambiguous Crockford-like alphabet (no 0/O/1/I)
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generatePlanId() {
  return `p_${crypto.randomBytes(4).toString('hex')}`;
}

export function generateInviteCode() {
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export function normalizeInviteCode(input) {
  const cleaned = String(input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (cleaned.length !== 8) return cleaned;
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
}

export function isValidPlanRole(role) {
  return role === 'member' || role === 'admin' || role === 'owner';
}

export function isValidMemberStatus(status) {
  return status === 'pending' || status === 'approved' || status === 'blocked';
}

export function isValidCreatorStatus(status) {
  return status === 'none' || status === 'pending' || status === 'approved' || status === 'revoked';
}

export function isPlanAdmin(membership) {
  return Boolean(
    membership &&
      membership.status === 'approved' &&
      (membership.role === 'owner' || membership.role === 'admin')
  );
}

export function isPlanOwner(membership) {
  return Boolean(membership && membership.status === 'approved' && membership.role === 'owner');
}

export function sanitizePermissions(input) {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((p) => typeof p === 'string' && ALL_ALLOWED_SET.has(p)))];
}

export function sanitizeUserPermissions(input) {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((p) => typeof p === 'string' && USER_ALLOWED_SET.has(p)))];
}

export function resolveMembershipPermissions(membership, defaultMemberPermissions) {
  if (!membership || membership.status !== 'approved') {
    return [];
  }
  if (membership.role === 'owner' || membership.role === 'admin') {
    return [...ALL_PERMISSIONS];
  }
  if (Array.isArray(membership.customPermissions)) {
    return sanitizeUserPermissions(membership.customPermissions);
  }
  return sanitizeUserPermissions(defaultMemberPermissions);
}

export function hasPlanPermission(membership, defaultMemberPermissions, permission) {
  if (!membership || membership.status !== 'approved') {
    return false;
  }
  if (membership.role === 'owner' || membership.role === 'admin') return true;
  if (ADMIN_ONLY_SET.has(permission)) return false;
  const effective = resolveMembershipPermissions(membership, defaultMemberPermissions);
  return effective.includes(permission);
}

export function createBlankPlan({
  id = generatePlanId(),
  teamName = 'New Plan',
  organization = '',
  title = '',
  yearLabel = String(new Date().getFullYear()),
  currencyLabel = 'ETB',
  creatorId = '',
  inviteCode = generateInviteCode(),
  defaultMemberPermissions = DEFAULT_USER_PERMISSIONS,
  parentPlanId = null,
  allowSubPlans = false,
} = {}) {
  const safeTeam = String(teamName || 'New Plan').trim().slice(0, 80) || 'New Plan';
  const safeOrg = String(organization || '').trim().slice(0, 120);
  const safeYear = String(yearLabel || new Date().getFullYear()).trim().slice(0, 16);
  const safeCurrency = String(currencyLabel || 'ETB').trim().slice(0, 20) || 'ETB';
  const safeTitle =
    String(title || '').trim().slice(0, 200) ||
    (safeOrg ? `${safeOrg} — ${safeTeam} (${safeYear})` : `${safeTeam} (${safeYear})`);
  const now = new Date().toISOString();

  return {
    id,
    version: 1,
    title: safeTitle,
    organization: safeOrg,
    teamName: safeTeam,
    yearLabel: safeYear,
    sourceFileName: '',
    currencyLabel: safeCurrency,
    creatorId: String(creatorId || ''),
    inviteCode,
    parentPlanId: parentPlanId ? String(parentPlanId) : null,
    allowSubPlans: Boolean(allowSubPlans) && !parentPlanId,
    linkedChatId: null,
    linkedChatTitle: '',
    linkedChatType: '',
    linkedMessageId: null,
    urgentAnnouncement: '',
    announcementUpdatedAt: null,
    contributionReminder: {
      enabled: false,
      collectionDay: null,
      customDate: '',
      message: '',
      lastSentDate: '',
    },
    defaultMemberPermissions: sanitizeUserPermissions(defaultMemberPermissions),
    createdAt: now,
    updatedAt: now,
    activities: [],
  };
}
