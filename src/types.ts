export type Language = 'om' | 'en';

export type UserRole = 'superadmin' | 'admin' | 'user';

export type ApprovalStatus = 'pending' | 'approved' | 'blocked';

export type WorkspaceMode = 'own' | 'shared';

export type PermissionKey =
  | 'view_overview'
  | 'view_activities'
  | 'track_progress'
  | 'create_activity'
  | 'edit_activity'
  | 'delete_activity'
  | 'view_budget'
  | 'edit_budget'
  | 'share_summary'
  | 'export_data'
  | 'import_data'
  | 'reset_plan';

export const ADMIN_ONLY_PERMISSIONS: PermissionKey[] = [
  'create_activity',
  'edit_activity',
  'delete_activity',
  'import_data',
  'reset_plan',
];

export const USER_CONFIGURABLE_PERMISSIONS: PermissionKey[] = [
  'view_overview',
  'view_activities',
  'track_progress',
  'view_budget',
  'edit_budget',
  'share_summary',
  'export_data',
];

export const ALL_PERMISSIONS: PermissionKey[] = [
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

export interface AuthUser {
  telegramId: string;
  firstName: string;
  lastName: string;
  username: string;
  photoUrl: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  workspaceMode: WorkspaceMode;
  customPermissions: PermissionKey[] | null;
  effectivePermissions: PermissionKey[];
  isDevAccount?: boolean;
  createdAt: string;
  lastLoginAt: string;
  requestedAt?: string;
  approvedAt?: string | null;
}

export interface AuthConfig {
  telegramLoginEnabled: boolean;
  telegramWebAppVerifyEnabled: boolean;
  botUsername: string | null;
  devLoginEnabled: boolean;
  requireApproval: boolean;
  allPermissions: PermissionKey[];
}

export interface PlanMetaPatch {
  title?: string;
  organization?: string;
  teamName?: string;
  yearLabel?: string;
  currencyLabel?: string;
}

export interface TelegramWidgetUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

export type ActivityCategory =
  | 'worship'
  | 'prayer'
  | 'training'
  | 'media'
  | 'charity'
  | 'fellowship'
  | 'other';

export interface PlanActivity {
  id: string;
  order: number;
  title: string;
  titleEn?: string;
  quantity: number;
  completedCount: number;
  /**
   * Planned cost in Ethiopian Birr (Qarshii).
   * `0` means explicitly free / zero cost.
   * `null` means blank / budget not yet determined (TBD).
   */
  plannedCost: number | null;
  actualCost: number | null;
  category: ActivityCategory;
  notes: string;
  quarter?: 'Q1' | 'Q2' | 'Q3' | 'Q4' | '';
}

export interface PlanDocument {
  version: number;
  title: string;
  organization: string;
  teamName: string;
  yearLabel: string;
  sourceFileName: string;
  currencyLabel: string;
  updatedAt: string;
  activities: PlanActivity[];
}

export type TabId = 'overview' | 'activities' | 'budget' | 'share' | 'admin';

export type ActivityFilter = 'all' | 'budgeted' | 'free' | 'tbd' | 'completed';

export type ActivitiesViewMode = 'cards' | 'table';
