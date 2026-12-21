export const SHARED_WORKSPACE_ID = 'ws-beriyaansii';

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

export function isValidRole(role) {
  return role === 'user' || role === 'admin' || role === 'superadmin';
}

export function isValidApprovalStatus(status) {
  return status === 'pending' || status === 'approved' || status === 'blocked';
}

export function isValidWorkspaceMode(mode) {
  return mode === 'shared' || mode === 'own';
}

export function sanitizePermissions(input) {
  if (!Array.isArray(input)) return [];
  const allowed = new Set(ALL_PERMISSIONS);
  return [...new Set(input.filter((p) => typeof p === 'string' && allowed.has(p)))];
}

export function resolveEffectivePermissions(user, defaultUserPermissions) {
  if (user.approvalStatus && user.approvalStatus !== 'approved') {
    return [];
  }
  if (user.role === 'superadmin' || user.role === 'admin') {
    return [...ALL_PERMISSIONS];
  }
  // Users approved for their own private workspace can fully manage their own plan.
  if (user.workspaceMode === 'own') {
    return [...ALL_PERMISSIONS];
  }
  if (Array.isArray(user.customPermissions)) {
    return sanitizePermissions(user.customPermissions);
  }
  return sanitizePermissions(defaultUserPermissions);
}

export function hasPermission(user, defaultUserPermissions, permission) {
  if (user.approvalStatus && user.approvalStatus !== 'approved') {
    return false;
  }
  if (user.role === 'superadmin' || user.role === 'admin') return true;
  if (user.workspaceMode === 'own') return true;
  const effective = resolveEffectivePermissions(user, defaultUserPermissions);
  return effective.includes(permission);
}

export function createBlankPlan({
  teamName = 'My Team Plan',
  organization = '',
  yearLabel = String(new Date().getFullYear()),
  currencyLabel = 'ETB',
} = {}) {
  const safeTeam = String(teamName || 'My Team Plan').trim().slice(0, 80) || 'My Team Plan';
  const safeOrg = String(organization || safeTeam).trim().slice(0, 120) || safeTeam;
  const safeYear = String(yearLabel || new Date().getFullYear()).trim().slice(0, 16);
  const safeCurrency = String(currencyLabel || 'ETB').trim().slice(0, 20) || 'ETB';
  return {
    version: 1,
    title: `${safeOrg} — Annual Plan ${safeYear}`,
    organization: safeOrg,
    teamName: safeTeam,
    yearLabel: safeYear,
    sourceFileName: 'Custom plan',
    currencyLabel: safeCurrency,
    updatedAt: new Date().toISOString(),
    activities: [],
  };
}

export function createInitialPlan() {
  return {
    version: 1,
    title: 'Waldaa Guutuu Wangeelaa Buraayyuuttii Karoora Waggaa 2019 garee Beriyaansii',
    organization: 'Waldaa Guutuu Wangeelaa Buraayyuuttii',
    teamName: 'Garee Beriyaansii',
    yearLabel: '2019',
    sourceFileName: 'Karoora bara 2019 beriyaansii.xlsx',
    currencyLabel: 'Qarshii',
    updatedAt: new Date().toISOString(),
    activities: [
      {
        id: 'ber-1',
        order: 1,
        title: 'Tajaajila Dilbataa',
        titleEn: 'Sunday Service',
        quantity: 6,
        completedCount: 0,
        plannedCost: 0,
        actualCost: null,
        category: 'worship',
        notes: '',
        quarter: '',
      },
      {
        id: 'ber-2',
        order: 2,
        title: 'Soomaan Kadhata',
        titleEn: 'Fasting & Prayer',
        quantity: 4,
        completedCount: 0,
        plannedCost: 0,
        actualCost: null,
        category: 'prayer',
        notes: '',
        quarter: '',
      },
      {
        id: 'ber-3',
        order: 3,
        title: 'Leenjii',
        titleEn: 'Training',
        quantity: 2,
        completedCount: 0,
        plannedCost: null,
        actualCost: null,
        category: 'training',
        notes: '',
        quarter: '',
      },
      {
        id: 'ber-4',
        order: 4,
        title: 'Kadhanna Bulmaata',
        titleEn: 'Overnight Prayer Vigil',
        quantity: 4,
        completedCount: 0,
        plannedCost: null,
        actualCost: null,
        category: 'prayer',
        notes: '',
        quarter: '',
      },
      {
        id: 'ber-5',
        order: 5,
        title: 'Video Clip hojjechuu',
        titleEn: 'Produce Video Clip',
        quantity: 1,
        completedCount: 0,
        plannedCost: 100000,
        actualCost: null,
        category: 'media',
        notes: '',
        quarter: '',
      },
      {
        id: 'ber-6',
        order: 6,
        title: 'Gargaarsa namoota Haka-qalleeyyiif',
        titleEn: 'Support for People in Need',
        quantity: 1,
        completedCount: 0,
        plannedCost: null,
        actualCost: null,
        category: 'charity',
        notes: '',
        quarter: '',
      },
      {
        id: 'ber-7',
        order: 7,
        title: 'yeroo tokkumma wali wajjinii',
        titleEn: 'Fellowship Time Together',
        quantity: 2,
        completedCount: 0,
        plannedCost: 8000,
        actualCost: null,
        category: 'fellowship',
        notes: '',
        quarter: '',
      },
    ],
  };
}
