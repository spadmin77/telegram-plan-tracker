export type Language = 'om' | 'en';

export type PlanRole = 'owner' | 'admin' | 'member';

export type MemberStatus = 'pending' | 'approved' | 'blocked';

export type CreatorStatus = 'none' | 'pending' | 'approved' | 'revoked';

export type PermissionKey =
  | 'view_overview'
  | 'view_activities'
  | 'track_progress'
  | 'manage_attendance'
  | 'create_activity'
  | 'edit_activity'
  | 'delete_activity'
  | 'view_budget'
  | 'edit_budget'
  | 'view_reports'
  | 'create_subplan'
  | 'send_announcements'
  | 'share_summary'
  | 'export_data'
  | 'import_data'
  | 'reset_plan';

export const ADMIN_ONLY_PERMISSIONS: PermissionKey[] = [
  'create_activity',
  'edit_activity',
  'delete_activity',
  'manage_attendance',
  'import_data',
  'reset_plan',
];

export const USER_CONFIGURABLE_PERMISSIONS: PermissionKey[] = [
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

export const ALL_PERMISSIONS: PermissionKey[] = [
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

export interface ContributionReminderConfig {
  enabled: boolean;
  collectionDay: number | null;
  customDate: string;
  message: string;
  lastSentDate?: string;
}

export interface AuthUser {
  telegramId: string;
  firstName: string;
  lastName: string;
  username: string;
  photoUrl: string;
  isSuperadmin: boolean;
  creatorStatus: CreatorStatus;
  isDevAccount?: boolean;
  createdAt: string;
  lastLoginAt: string;
  creatorRequestedAt?: string | null;
  creatorApprovedAt?: string | null;
  ownedPlansCount?: number;
}

export interface PlanSummary {
  id: string;
  teamName: string;
  organization: string;
  title: string;
  yearLabel: string;
  currencyLabel: string;
  activityCount: number;
  totalPlannedBudget?: number;
  parentPlanId?: string | null;
  allowSubPlans?: boolean;
  linkedChatTitle?: string;
  linkedChatType?: string;
  linkedChatId?: string | null;
  role: PlanRole;
  status: MemberStatus;
  effectivePermissions: PermissionKey[];
  inviteCode?: string;
}

export interface JoinRequestItem {
  planId: string;
  teamName: string;
  organization: string;
  yearLabel: string;
  status: MemberStatus;
  requestedAt: string;
}

export interface PlanMember {
  telegramId: string;
  firstName: string;
  lastName: string;
  username: string;
  photoUrl: string;
  role: PlanRole;
  status: MemberStatus;
  customPermissions: PermissionKey[] | null;
  effectivePermissions: PermissionKey[];
  requestedAt: string;
  approvedAt: string | null;
}

export interface AuthConfig {
  telegramLoginEnabled: boolean;
  telegramWebAppVerifyEnabled: boolean;
  botUsername: string | null;
  devLoginEnabled: boolean;
  storageConfigured: boolean;
  allPermissions: PermissionKey[];
  adminOnlyPermissions: PermissionKey[];
  userConfigurablePermissions: PermissionKey[];
}

export interface PlanMetaPatch {
  title?: string;
  organization?: string;
  teamName?: string;
  yearLabel?: string;
  currencyLabel?: string;
}

export interface CreatePlanInput {
  teamName: string;
  organization?: string;
  title?: string;
  yearLabel?: string;
  currencyLabel?: string;
  parentPlanId?: string | null;
  assigneeUserId?: string;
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
  | 'contribution'
  | 'other';

export type AttendanceMode = 'attendance' | 'contribution';

export type AttendanceStatus = 'present' | 'absent' | 'excused' | 'paid' | 'unpaid';

export interface AttendanceEntry {
  name?: string;
  status: AttendanceStatus;
  amount?: number | null;
}

export interface RosterMember {
  id: string;
  name: string;
  username?: string;
}

export interface PlanActivity {
  id: string;
  order: number;
  title: string;
  titleEn?: string;
  quantity: number;
  completedCount: number;
  plannedCost: number | null;
  actualCost: number | null;
  category: ActivityCategory;
  notes: string;
  quarter?: 'Q1' | 'Q2' | 'Q3' | 'Q4' | '';
  activityDate?: string;
  completedDates?: string[];
  attendanceEnabled?: boolean;
  attendanceMode?: AttendanceMode;
  contributionAmount?: number | null;
  attendanceRecords?: Record<string, Record<string, AttendanceEntry>>;
}

export interface PlanDocument {
  id?: string;
  version: number;
  title: string;
  organization: string;
  teamName: string;
  yearLabel: string;
  sourceFileName: string;
  currencyLabel: string;
  updatedAt: string;
  activities: PlanActivity[];
  parentPlanId?: string | null;
  allowSubPlans?: boolean;
  linkedChatTitle?: string;
  linkedChatType?: string;
  linkedChatId?: string | null;
  urgentAnnouncement?: string;
  announcementUpdatedAt?: string | null;
  contributionReminder?: ContributionReminderConfig;
  role?: PlanRole;
  inviteCode?: string;
  defaultMemberPermissions?: PermissionKey[];
}

export type TabId = 'overview' | 'activities' | 'budget' | 'share' | 'admin' | 'settings';

export type ActivityFilter = 'all' | 'budgeted' | 'free' | 'tbd' | 'completed';

export type ActivitiesViewMode = 'cards' | 'table';
