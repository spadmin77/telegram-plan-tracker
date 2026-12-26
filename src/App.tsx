import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ClipboardList,
  Home,
  Lock,
  PieChart,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type {
  ActivitiesViewMode,
  ActivityFilter,
  AttendanceEntry,
  AuthConfig,
  AuthUser,
  CreatePlanInput,
  JoinRequestItem,
  Language,
  MemberStatus,
  PermissionKey,
  PlanActivity,
  PlanDocument,
  PlanMember,
  PlanMetaPatch,
  PlanSummary,
  RosterMember,
  TabId,
  TelegramWidgetUser,
} from './types';
import { createBlankPlan } from './data/initialPlan';
import { STRINGS } from './lib/i18n';
import { computePlanStats, getUserInitials } from './lib/format';
import { downloadTemplateXlsx, importActivitiesFromFile } from './lib/excel';
import {
  ApiError,
  api,
  getStoredActivePlanId,
  getStoredSessionToken,
  setStoredActivePlanId,
  setStoredSessionToken,
  type SessionStatePayload,
} from './lib/api';
import {
  applyTelegramThemeParams,
  confirmAction,
  getTelegramWebApp,
  hapticImpact,
  hapticNotify,
  hapticSelection,
  initTelegramApp,
  isRunningInTelegram,
  waitForTelegramInitData,
} from './lib/telegram';
import { OverviewTab } from './components/OverviewTab';
import { ActivitiesTab } from './components/ActivitiesTab';
import { BudgetTab } from './components/BudgetTab';
import { AdminTab } from './components/AdminTab';
import { SettingsTab } from './components/SettingsTab';
import { ActivitySheet } from './components/ActivitySheet';
import { AttendanceSheet } from './components/AttendanceSheet';
import { AccountSheet } from './components/AccountSheet';
import { PlanMetaSheet } from './components/PlanMetaSheet';
import { LoginScreen } from './components/LoginScreen';
import { GetStartedScreen } from './components/GetStartedScreen';
import { PlanSwitcherSheet } from './components/PlanSwitcherSheet';
import { CreatePlanSheet } from './components/CreatePlanSheet';
import { UserGuideSheet } from './components/UserGuideSheet';

const LANG_KEY = 'plan_tracker_lang';
const THEME_KEY = 'plan_tracker_theme';
const SIGNED_UP_KEY = 'plan_tracker_has_signed_up';
const GUIDE_SEEN_PREFIX = 'plan_tracker_guide_seen_';

function extractInitialInviteCode(): string {
  try {
    const startParam = getTelegramWebApp()?.initDataUnsafe?.start_param || '';
    if (startParam.toLowerCase().startsWith('join_')) {
      return startParam.slice(5).toUpperCase().replace(/[^A-Z0-9]/g, '');
    }
    const q = new URLSearchParams(window.location.search).get('join') || '';
    if (q) return q.toUpperCase().replace(/[^A-Z0-9]/g, '');
  } catch {
    // ignore
  }
  return '';
}

function formatInviteCodeDisplay(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length === 8) return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  return clean;
}

export function App() {
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [activePlanId, setActivePlanId] = useState<string | null>(() => getStoredActivePlanId());
  const [joinRequests, setJoinRequests] = useState<JoinRequestItem[]>([]);
  const [pendingByPlan, setPendingByPlan] = useState<Record<string, number>>({});
  const [pendingCreatorsCount, setPendingCreatorsCount] = useState(0);

  const [plan, setPlan] = useState<PlanDocument>(() => createBlankPlan());
  const [planMembers, setPlanMembers] = useState<PlanMember[]>([]);
  const [inviteCode, setInviteCode] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [addToGroupLink, setAddToGroupLink] = useState('');
  const [linkedChatTitle, setLinkedChatTitle] = useState('');
  const [linkedChatType, setLinkedChatType] = useState('');
  const [allowSubPlans, setAllowSubPlans] = useState(false);
  const [defaultMemberPerms, setDefaultMemberPerms] = useState<PermissionKey[]>([]);
  const [platformCreators, setPlatformCreators] = useState<AuthUser[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [subPlanParent, setSubPlanParent] = useState<PlanSummary | null>(null);
  const [subPlanMembers, setSubPlanMembers] = useState<RosterMember[]>([]);

  const openCreateSubPlanSheet = useCallback((parent: PlanSummary) => {
    setSubPlanParent(parent);
    setSubPlanMembers([]);
    setSwitcherOpen(false);
    setCreatePlanOpen(true);
    if (parent.role === 'owner' || parent.role === 'admin') {
      api
        .getPlanRoster(parent.id)
        .then((res) => setSubPlanMembers(res.members))
        .catch(() => {});
    }
  }, []);

  const [checkingStatus, setCheckingStatus] = useState(false);
  const [requestingCreator, setRequestingCreator] = useState(false);
  const [joiningPlan, setJoiningPlan] = useState(false);
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [hubNotice, setHubNotice] = useState<string | null>(null);
  const [hubError, setHubError] = useState<string | null>(null);

  const [initialInviteCode] = useState<string>(() =>
    formatInviteCodeDisplay(extractInitialInviteCode())
  );
  const autoJoinedRef = useRef(false);

  const [tab, setTab] = useState<TabId>('overview');
  const [lang, setLang] = useState<Language>(() => {
    try {
      return window.localStorage.getItem(LANG_KEY) === 'om' ? 'om' : 'en';
    } catch {
      return 'en';
    }
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const tg = getTelegramWebApp();
    if (tg && isRunningInTelegram() && tg.colorScheme) return tg.colorScheme;
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [viewMode, setViewMode] = useState<ActivitiesViewMode>('cards');
  const [sheetState, setSheetState] = useState<{ open: boolean; activity: PlanActivity | null }>({
    open: false,
    activity: null,
  });
  const [accountOpen, setAccountOpen] = useState(false);
  const [metaOpen, setMetaOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [createPlanOpen, setCreatePlanOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [hasSignedUpOnce, setHasSignedUpOnce] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIGNED_UP_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [attendanceActivity, setAttendanceActivity] = useState<PlanActivity | null>(null);
  const [roster, setRoster] = useState<RosterMember[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const t = STRINGS[lang];

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const activePlanSummary = useMemo(
    () => plans.find((p) => p.id === activePlanId) ?? plans[0] ?? null,
    [plans, activePlanId]
  );

  const permSet = useMemo(
    () => new Set<PermissionKey>(activePlanSummary?.effectivePermissions ?? []),
    [activePlanSummary]
  );

  const hasPerm = useCallback(
    (perm: PermissionKey) => {
      if (!activePlanSummary) return false;
      if (activePlanSummary.role === 'owner' || activePlanSummary.role === 'admin') return true;
      return permSet.has(perm);
    },
    [activePlanSummary, permSet]
  );

  const isPlanAdminOrOwner =
    activePlanSummary?.role === 'owner' || activePlanSummary?.role === 'admin';

  const totalPendingForActivePlan = useMemo(() => {
    if (!activePlanSummary) return 0;
    return (
      (pendingByPlan[activePlanSummary.id] || 0) +
      (authUser?.isSuperadmin ? pendingCreatorsCount : 0)
    );
  }, [activePlanSummary, pendingByPlan, authUser?.isSuperadmin, pendingCreatorsCount]);

  const totalPendingOtherPlans = useMemo(() => {
    return Object.entries(pendingByPlan).reduce(
      (sum, [pid, count]) => (pid === activePlanSummary?.id ? sum : sum + count),
      0
    );
  }, [pendingByPlan, activePlanSummary?.id]);

  const clearAllSessionState = useCallback(() => {
    setStoredSessionToken(null);
    setStoredActivePlanId(null);
    setAuthUser(null);
    setPlans([]);
    setActivePlanId(null);
    setJoinRequests([]);
    setPendingByPlan({});
    setPendingCreatorsCount(0);
    setPlan(createBlankPlan());
    setPlanMembers([]);
    setInviteCode('');
    setInviteLink('');
    setDefaultMemberPerms([]);
    setPlatformCreators([]);
    setSheetState({ open: false, activity: null });
    setAccountOpen(false);
    setMetaOpen(false);
    setSwitcherOpen(false);
    setCreatePlanOpen(false);
    setHubNotice(null);
    setHubError(null);
    setTab('overview');
  }, []);

  const loadPlanAdminData = useCallback(
    async (planId: string, isSuperadmin: boolean) => {
      setAdminLoading(true);
      try {
        const res = await api.getPlanMembers(planId);
        setPlanMembers(res.members);
        setInviteCode(res.inviteCode);
        setInviteLink(res.inviteLink);
        setAddToGroupLink(res.addToGroupLink || '');
        setLinkedChatTitle(res.linkedChatTitle || '');
        setLinkedChatType(res.linkedChatType || '');
        setAllowSubPlans(Boolean(res.allowSubPlans));
        setDefaultMemberPerms(res.defaultMemberPermissions);
        const pendingCount = res.members.filter((m) => m.status === 'pending').length;
        setPendingByPlan((prev) => ({ ...prev, [planId]: pendingCount }));
        if (isSuperadmin) {
          const creatorsRes = await api.superadminListCreators();
          setPlatformCreators(creatorsRes.users);
          setPendingCreatorsCount(
            creatorsRes.users.filter((u) => u.creatorStatus === 'pending').length
          );
        }
      } catch {
        // ignore secondary admin load error
      } finally {
        setAdminLoading(false);
      }
    },
    []
  );

  const loadActivePlanData = useCallback(
    async (planSummary: PlanSummary, user: AuthUser) => {
      setStoredActivePlanId(planSummary.id);
      setActivePlanId(planSummary.id);

      const pSet = new Set(planSummary.effectivePermissions);
      const isAdmin = planSummary.role === 'owner' || planSummary.role === 'admin';
      const canRead =
        isAdmin ||
        pSet.has('view_overview') ||
        pSet.has('view_activities') ||
        pSet.has('view_budget') ||
        pSet.has('share_summary') ||
        pSet.has('export_data');

      if (canRead) {
        try {
          const { plan: serverPlan, membership } = await api.getPlan(planSummary.id);
          setPlan(serverPlan);
          setPlans((prev) => prev.map((p) => (p.id === membership.id ? membership : p)));
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            clearAllSessionState();
            return;
          }
          if (err instanceof ApiError && err.code === 'PLAN_ACCESS_DENIED') {
            const refreshed = await api.listPlans().catch(() => null);
            if (refreshed) {
              setPlans(refreshed.plans);
              setJoinRequests(refreshed.joinRequests);
              setPendingByPlan(refreshed.pendingByPlan);
              setActivePlanId(refreshed.plans[0]?.id ?? null);
              setStoredActivePlanId(refreshed.plans[0]?.id ?? null);
            }
            return;
          }
        }
      } else {
        setPlan(createBlankPlan());
      }

      if (isAdmin) {
        await loadPlanAdminData(planSummary.id, user.isSuperadmin);
      } else {
        setPlanMembers([]);
        setInviteCode('');
        setInviteLink('');
        setDefaultMemberPerms([]);
      }
    },
    [clearAllSessionState, loadPlanAdminData]
  );

  const applySessionState = useCallback(
    async (payload: SessionStatePayload, preferredPlanId?: string | null) => {
      setAuthUser(payload.user);
      setPlans(payload.plans);
      setJoinRequests(payload.joinRequests);
      setPendingByPlan(payload.pendingByPlan);
      setPendingCreatorsCount(payload.pendingCreatorsCount);

      try {
        window.localStorage.setItem(SIGNED_UP_KEY, '1');
        setHasSignedUpOnce(true);
        const guideKey = `${GUIDE_SEEN_PREFIX}${payload.user.telegramId}`;
        if (!window.localStorage.getItem(guideKey)) {
          setGuideOpen(true);
        }
      } catch {
        // ignore storage errors
      }

      if (payload.plans.length === 0) {
        setActivePlanId(null);
        setStoredActivePlanId(null);
        setPlan(createBlankPlan());
        setPlanMembers([]);
        setInviteCode('');
        setInviteLink('');
        return;
      }

      const stored = preferredPlanId ?? getStoredActivePlanId();
      const target = payload.plans.find((p) => p.id === stored) ?? payload.plans[0];
      await loadActivePlanData(target, payload.user);
    },
    [loadActivePlanData]
  );

  const bootstrapAuth = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    initTelegramApp();

    try {
      const cfg = await api.getAuthConfig();
      setAuthConfig(cfg);

      // 1. Telegram Login Widget redirect callback (?id=...&auth_date=...&hash=...)
      const qs = new URLSearchParams(window.location.search);
      const qId = qs.get('id');
      const qAuthDate = qs.get('auth_date');
      const qHash = qs.get('hash');
      if (qId && qAuthDate && qHash && cfg.telegramLoginEnabled) {
        try {
          const widgetPayload: TelegramWidgetUser = {
            id: Number(qId),
            first_name: qs.get('first_name') || 'User',
            ...(qs.get('last_name') ? { last_name: qs.get('last_name')! } : {}),
            ...(qs.get('username') ? { username: qs.get('username')! } : {}),
            ...(qs.get('photo_url') ? { photo_url: qs.get('photo_url')! } : {}),
            auth_date: Number(qAuthDate),
            hash: qHash,
          };
          const session = await api.loginWithTelegramWidget(widgetPayload);
          setStoredSessionToken(session.token);
          window.history.replaceState({}, '', window.location.pathname);
          await applySessionState(session);
          return;
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Telegram widget verification failed');
        }
      }

      // 2. Existing server session token / HttpOnly cookie
      if (getStoredSessionToken() || document.cookie.includes('ber_session=')) {
        try {
          const me = await api.getMe();
          await applySessionState(me);
          return;
        } catch {
          setStoredSessionToken(null);
        }
      }

      // 3. In-app Telegram Mini App initData (checks tg.initData AND #tgWebAppData hash, with brief wait)
      const initData = await waitForTelegramInitData(700);
      if (initData.length > 0 && cfg.telegramWebAppVerifyEnabled) {
        try {
          const session = await api.loginWithTelegramWebApp(initData);
          setStoredSessionToken(session.token);
          await applySessionState(session);
          return;
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Telegram sign-in failed');
        }
      } else if (isRunningInTelegram()) {
        const tg = getTelegramWebApp();
        const platform = tg?.platform || 'unknown';
        const hashKeys = [...new URLSearchParams(window.location.hash.replace(/^#/, '')).keys()].join(',') || 'none';
        const qsKeys = [...new URLSearchParams(window.location.search).keys()].join(',') || 'none';
        setAuthError(
          `No Telegram initData (platform: ${platform}, v: ${tg?.version || '?'}, hash: [${hashKeys}], qs: [${qsKeys}]).`
        );
      }
    } catch {
      setAuthError(t.auth.serverUnreachable);
    } finally {
      setAuthLoading(false);
    }
  }, [applySessionState, t.auth.serverUnreachable]);

  useEffect(() => {
    void bootstrapAuth();

    const tg = getTelegramWebApp();
    if (tg && isRunningInTelegram()) {
      const handleThemeChange = () => {
        if (tg.colorScheme === 'dark' || tg.colorScheme === 'light') {
          setTheme(tg.colorScheme);
        }
      };
      tg.onEvent('themeChanged', handleThemeChange);
      return () => {
        tg.offEvent('themeChanged', handleThemeChange);
      };
    }
  }, [bootstrapAuth]);

  useEffect(() => {
    applyTelegramThemeParams(getTelegramWebApp(), theme);
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore
    }
    document.documentElement.lang = lang;
  }, [lang]);

  const handleApiError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        clearAllSessionState();
        return;
      }
      const message = err instanceof Error ? err.message : 'Error';
      hapticNotify('error');
      showToast(message);
    },
    [clearAllSessionState, showToast]
  );

  const syncPlanActivityCount = useCallback((planId: string, count: number) => {
    setPlans((prev) => prev.map((p) => (p.id === planId ? { ...p, activityCount: count } : p)));
  }, []);

  const handleWidgetAuth = useCallback(
    async (data: TelegramWidgetUser) => {
      setSigningIn(true);
      setAuthError(null);
      try {
        const session = await api.loginWithTelegramWidget(data);
        setStoredSessionToken(session.token);
        await applySessionState(session);
        hapticNotify('success');
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Telegram login failed');
        hapticNotify('error');
      } finally {
        setSigningIn(false);
      }
    },
    [applySessionState]
  );

  const handleDevLogin = async (role: 'superadmin' | 'creator' | 'guest') => {
    setSigningIn(true);
    setAuthError(null);
    setHubNotice(null);
    setHubError(null);
    try {
      const session = await api.loginDev(role);
      setStoredSessionToken(session.token);
      await applySessionState(session);
      hapticNotify('success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
      hapticNotify('error');
    } finally {
      setSigningIn(false);
    }
  };

  const handleCheckStatus = async () => {
    setCheckingStatus(true);
    setHubNotice(null);
    setHubError(null);
    try {
      const me = await api.getMe();
      await applySessionState(me, activePlanId);
      hapticNotify('success');
    } catch (err) {
      handleApiError(err);
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleRequestCreator = async () => {
    setRequestingCreator(true);
    setHubNotice(null);
    setHubError(null);
    try {
      const res = await api.requestCreatorAccess();
      setAuthUser(res.user);
      const msg = res.notified ? t.auth.requestSent : t.auth.requestCooldown;
      setHubNotice(msg);
      showToast(msg);
      hapticNotify('success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error';
      setHubError(msg);
      handleApiError(err);
    } finally {
      setRequestingCreator(false);
    }
  };

  const handleJoinByCode = useCallback(
    async (code: string): Promise<boolean> => {
      setJoiningPlan(true);
      setHubNotice(null);
      setHubError(null);
      try {
        const res = await api.joinPlanByInviteCode(code);
        setPlans(res.plans);
        setJoinRequests(res.joinRequests);
        setPendingByPlan(res.pendingByPlan);
        if (res.status === 'approved') {
          const msg = t.hub.joinApproved(res.teamName);
          showToast(msg);
          const target = res.plans.find((p) => p.id === res.planId);
          if (target && authUser) {
            setSwitcherOpen(false);
            await loadActivePlanData(target, authUser);
          }
        } else {
          const msg = t.hub.joinSuccess(res.teamName);
          setHubNotice(msg);
          showToast(msg);
        }
        hapticNotify('success');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Invalid invite code';
        setHubError(msg);
        hapticNotify('error');
        showToast(msg);
        return false;
      } finally {
        setJoiningPlan(false);
      }
    },
    [authUser, loadActivePlanData, showToast, t.hub]
  );

  // Auto-handle Telegram start_param invite link once after sign-in (switches directly if already a member)
  useEffect(() => {
    if (!authUser || autoJoinedRef.current) return;
    if (initialInviteCode && initialInviteCode.replace(/[^A-Z0-9]/g, '').length === 8) {
      autoJoinedRef.current = true;
      const existing = plans.find(
        (p) => (p.inviteCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '') === initialInviteCode.replace(/[^A-Z0-9]/g, '')
      );
      if (existing) {
        void loadActivePlanData(existing, authUser);
      } else {
        void handleJoinByCode(initialInviteCode);
      }
    }
  }, [authUser, initialInviteCode, plans, handleJoinByCode, loadActivePlanData]);

  const handleCreatePlan = async (input: CreatePlanInput) => {
    if (!authUser) return;
    setCreatingPlan(true);
    try {
      const res = await api.createPlan(input);
      setPlans((prev) => [res.planSummary, ...prev]);
      setPlan(res.plan);
      setActivePlanId(res.planSummary.id);
      setStoredActivePlanId(res.planSummary.id);
      setCreatePlanOpen(false);
      setSubPlanParent(null);
      setSwitcherOpen(false);
      setTab('overview');
      await loadPlanAdminData(res.planSummary.id, authUser.isSuperadmin);
      hapticNotify('success');
      showToast(t.toast.added);
    } catch (err) {
      handleApiError(err);
    } finally {
      setCreatingPlan(false);
    }
  };

  const handleSelectPlan = async (planId: string) => {
    if (!authUser) return;
    const target = plans.find((p) => p.id === planId);
    if (!target) return;
    setSwitcherOpen(false);
    setSearchQuery('');
    setFilter('all');
    hapticSelection();
    await loadActivePlanData(target, authUser);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore network failure during logout
    }
    clearAllSessionState();
  };

  const navItems = useMemo(() => {
    const items: { id: TabId; label: string; icon: React.ReactNode; badge?: number }[] = [];
    const statsTmp = computePlanStats(plan.activities);

    if (hasPerm('view_overview')) {
      items.push({ id: 'overview', label: t.tabs.overview, icon: <Home size={20} aria-hidden="true" /> });
    }
    if (hasPerm('view_activities')) {
      items.push({
        id: 'activities',
        label: t.tabs.activities,
        icon: <ClipboardList size={20} aria-hidden="true" />,
      });
    }
    if (hasPerm('view_budget')) {
      items.push({
        id: 'budget',
        label: t.tabs.budget,
        icon: <PieChart size={20} aria-hidden="true" />,
        badge: statsTmp.tbdCount > 0 ? statsTmp.tbdCount : undefined,
      });
    }
    if (isPlanAdminOrOwner) {
      items.push({
        id: 'admin',
        label: t.tabs.admin,
        icon: <ShieldCheck size={20} aria-hidden="true" />,
        badge: totalPendingForActivePlan > 0 ? totalPendingForActivePlan : undefined,
      });
    }
    items.push({
      id: 'settings',
      label: t.tabs.settings,
      icon: <Settings size={20} aria-hidden="true" />,
    });
    return items;
  }, [plan.activities, hasPerm, isPlanAdminOrOwner, totalPendingForActivePlan, t.tabs]);

  useEffect(() => {
    if (!authUser || !activePlanSummary) return;
    if (navItems.length === 0) return;
    if (!navItems.some((item) => item.id === tab)) {
      setTab(navItems[0].id);
    }
  }, [authUser, activePlanSummary, navItems, tab]);

  const stats = useMemo(() => computePlanStats(plan.activities), [plan.activities]);
  const nextOrder = useMemo(
    () => plan.activities.reduce((max, a) => Math.max(max, a.order), 0) + 1,
    [plan.activities]
  );

  const handleNavigateTab = (next: TabId, scrollToTbd = false) => {
    if (!navItems.some((item) => item.id === next)) return;
    hapticSelection();
    setTab(next);
    if ((next === 'admin' || next === 'settings') && isPlanAdminOrOwner && activePlanSummary && authUser) {
      void loadPlanAdminData(activePlanSummary.id, authUser.isSuperadmin);
    }
    if (next === 'budget' && scrollToTbd) {
      window.setTimeout(() => {
        document.getElementById('tbd-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSaveActivity = async (saved: PlanActivity) => {
    if (!activePlanSummary) return;
    const isExisting = plan.activities.some((a) => a.id === saved.id);
    try {
      if (isExisting) {
        const res = await api.updateActivity(activePlanSummary.id, saved.id, saved);
        setPlan(res.plan);
      } else {
        const { id: _id, order: _order, ...payload } = saved;
        const res = await api.createActivity(activePlanSummary.id, payload);
        setPlan(res.plan);
        syncPlanActivityCount(activePlanSummary.id, res.plan.activities.length);
      }
      setSheetState({ open: false, activity: null });
      hapticNotify('success');
      showToast(isExisting ? t.toast.saved : t.toast.added);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSavePlanMeta = async (patch: PlanMetaPatch) => {
    if (!activePlanSummary) return;
    try {
      const res = await api.updatePlanMeta(activePlanSummary.id, patch);
      setPlan(res.plan);
      setPlans((prev) =>
        prev.map((p) =>
          p.id === activePlanSummary.id
            ? {
                ...p,
                teamName: res.plan.teamName,
                organization: res.plan.organization,
                title: res.plan.title,
                yearLabel: res.plan.yearLabel,
                currencyLabel: res.plan.currencyLabel,
              }
            : p
        )
      );
      setMetaOpen(false);
      hapticNotify('success');
      showToast(t.toast.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDeleteActivity = async (id: string) => {
    if (!activePlanSummary) return;
    const target = plan.activities.find((a) => a.id === id);
    if (!target) return;
    const confirmed = await confirmAction(t.confirmDelete(target.title));
    if (!confirmed) return;

    try {
      const res = await api.deleteActivity(activePlanSummary.id, id);
      setPlan(res.plan);
      syncPlanActivityCount(activePlanSummary.id, res.plan.activities.length);
      setSheetState({ open: false, activity: null });
      hapticNotify('warning');
      showToast(t.toast.deleted);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleOpenAttendance = async (activity: PlanActivity) => {
    setAttendanceActivity(activity);
    if (!activePlanSummary) return;
    try {
      const res = await api.getPlanRoster(activePlanSummary.id);
      setRoster(res.members);
    } catch {
      // roster remains optional; custom names still work
    }
  };

  const handleSaveAttendance = async (
    activityId: string,
    date: string,
    entries: Record<string, AttendanceEntry>
  ) => {
    if (!activePlanSummary) return;
    try {
      const res = await api.saveAttendance(activePlanSummary.id, activityId, date, entries);
      setPlan(res.plan);
      setAttendanceActivity(res.activity);
      hapticNotify('success');
      showToast(t.attendance.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAdjustCompleted = async (id: string, delta: number) => {
    if (!activePlanSummary) return;
    hapticImpact('light');
    try {
      const res = await api.adjustProgress(activePlanSummary.id, id, delta);
      setPlan(res.plan);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleQuickSetCost = async (id: string, cost: number | null) => {
    if (!activePlanSummary) return;
    try {
      const res = await api.setActivityCost(activePlanSummary.id, id, cost);
      setPlan(res.plan);
      hapticNotify('success');
      showToast(t.toast.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleImportPlan = async (title: string | undefined, activities: PlanActivity[]) => {
    if (!activePlanSummary) return;
    try {
      const res = await api.importPlan(activePlanSummary.id, title, activities);
      setPlan(res.plan);
      syncPlanActivityCount(activePlanSummary.id, res.plan.activities.length);
      hapticNotify('success');
      showToast(t.shareTab.importSuccess(activities.length));
      if (hasPerm('view_activities')) setTab('activities');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await importActivitiesFromFile(file);
      await handleImportPlan(result.title, result.activities);
    } catch {
      hapticNotify('error');
      showToast(t.shareTab.importError);
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadTemplate = async () => {
    await downloadTemplateXlsx();
    hapticNotify('success');
    showToast(t.shareTab.templateDownloaded);
  };

  const handleResetPlan = async () => {
    if (!activePlanSummary) return;
    const confirmed = await confirmAction(t.shareTab.confirmReset);
    if (!confirmed) return;
    try {
      const res = await api.resetPlan(activePlanSummary.id);
      setPlan(res.plan);
      syncPlanActivityCount(activePlanSummary.id, 0);
      setSearchQuery('');
      setFilter('all');
      hapticNotify('warning');
      showToast(t.shareTab.resetDone);
      if (hasPerm('view_overview')) setTab('overview');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSendToTelegram = (summary: string) => {
    const app = getTelegramWebApp();
    if (!app) return;
    try {
      app.sendData(
        JSON.stringify({
          type: 'plan_summary',
          title: plan.title,
          totalBudget: stats.totalPlannedBudget,
          totalSessions: stats.totalQuantity,
          completedSessions: stats.completedSessions,
          tbdCount: stats.tbdCount,
          summary,
        })
      );
      hapticNotify('success');
      showToast(t.toast.sentToBot);
    } catch {
      showToast(t.shareTab.copied);
    }
  };

  const handleToggleAllowSubPlans = async (next: boolean) => {
    if (!activePlanSummary) return;
    try {
      const res = await api.setAllowSubPlans(activePlanSummary.id, next);
      setAllowSubPlans(res.allowSubPlans);
      setPlans((prev) =>
        prev.map((p) => (p.id === activePlanSummary.id ? { ...p, allowSubPlans: res.allowSubPlans } : p))
      );
      setPlan((prev) => ({ ...prev, allowSubPlans: res.allowSubPlans }));
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handlePostToGroup = async () => {
    if (!activePlanSummary) return;
    try {
      await api.broadcastPlanToGroup(activePlanSummary.id);
      hapticNotify('success');
      showToast(t.adminTab.postedToGroup);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUnlinkGroup = async () => {
    if (!activePlanSummary) return;
    try {
      await api.unlinkPlanGroup(activePlanSummary.id);
      setLinkedChatTitle('');
      setLinkedChatType('');
      setPlans((prev) =>
        prev.map((p) => (p.id === activePlanSummary.id ? { ...p, linkedChatTitle: '', linkedChatType: '', linkedChatId: null } : p))
      );
      hapticNotify('success');
      showToast(t.adminTab.groupUnlinked);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleRotateInvite = async () => {
    if (!activePlanSummary) return;
    try {
      const res = await api.rotateInviteCode(activePlanSummary.id);
      setInviteCode(res.inviteCode);
      setInviteLink(res.inviteLink);
      setPlans((prev) =>
        prev.map((p) => (p.id === activePlanSummary.id ? { ...p, inviteCode: res.inviteCode } : p))
      );
      hapticNotify('success');
      showToast(t.adminTab.inviteRotated);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateDefaultPermissions = async (permissions: PermissionKey[]) => {
    if (!activePlanSummary) return;
    try {
      const res = await api.setPlanDefaultPermissions(activePlanSummary.id, permissions);
      setDefaultMemberPerms(res.defaultMemberPermissions);
      setPlanMembers(res.members);
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateMemberRole = async (telegramId: string, role: 'member' | 'admin') => {
    if (!activePlanSummary) return;
    try {
      const res = await api.setPlanMemberRole(activePlanSummary.id, telegramId, role);
      setPlanMembers((prev) => prev.map((m) => (m.telegramId === telegramId ? res.member : m)));
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateMemberStatus = async (telegramId: string, status: MemberStatus) => {
    if (!activePlanSummary) return;
    try {
      const res = await api.setPlanMemberStatus(activePlanSummary.id, telegramId, status);
      setPlanMembers((prev) => {
        const next = prev.map((m) => (m.telegramId === telegramId ? res.member : m));
        const pendingCount = next.filter((m) => m.status === 'pending').length;
        setPendingByPlan((old) => ({ ...old, [activePlanSummary.id]: pendingCount }));
        return next;
      });
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateMemberPermissions = async (
    telegramId: string,
    permissions: PermissionKey[] | null
  ) => {
    if (!activePlanSummary) return;
    try {
      const res = await api.setPlanMemberPermissions(
        activePlanSummary.id,
        telegramId,
        permissions
      );
      setPlanMembers((prev) => prev.map((m) => (m.telegramId === telegramId ? res.member : m)));
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSetCreatorStatus = async (telegramId: string, status: 'approved' | 'revoked') => {
    try {
      const res = await api.superadminSetCreatorStatus(telegramId, status);
      setPlatformCreators((prev) => {
        const next = prev.map((u) =>
          u.telegramId === telegramId ? { ...res.user, ownedPlansCount: u.ownedPlansCount } : u
        );
        setPendingCreatorsCount(next.filter((u) => u.creatorStatus === 'pending').length);
        return next;
      });
      if (authUser?.telegramId === telegramId) {
        setAuthUser(res.user);
      }
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleCloseGuide = useCallback(() => {
    setGuideOpen(false);
    if (!authUser) return;
    try {
      window.localStorage.setItem(`${GUIDE_SEEN_PREFIX}${authUser.telegramId}`, '1');
    } catch {
      // ignore
    }
  }, [authUser]);

  if (!authUser && authLoading && (hasSignedUpOnce || Boolean(getStoredSessionToken()) || isRunningInTelegram())) {
    return (
      <div className="splash-screen" role="status" aria-live="polite">
        <div className="splash-mark" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="2.1" />
            <path d="M4 10h16M10 10v10" stroke="currentColor" strokeWidth="2.1" />
          </svg>
        </div>
        <div className="splash-title">Plan Tracker</div>
        <div className="spinner" aria-hidden="true" />
      </div>
    );
  }

  if (!authUser) {
    return (
      <LoginScreen
        config={authConfig}
        loading={authLoading}
        signingIn={signingIn}
        returningUser={hasSignedUpOnce}
        error={authError}
        lang={lang}
        theme={theme}
        t={t}
        onLanguageChange={(next) => {
          hapticSelection();
          setLang(next);
        }}
        onToggleTheme={() => {
          hapticSelection();
          setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
        }}
        onWidgetAuth={handleWidgetAuth}
        onDevLogin={handleDevLogin}
        onRetry={() => void bootstrapAuth()}
      />
    );
  }

  if (!activePlanSummary) {
    return (
      <>
        <GetStartedScreen
          user={authUser}
          joinRequests={joinRequests}
          initialInviteCode={initialInviteCode}
          lang={lang}
          theme={theme}
          t={t}
          checking={checkingStatus}
          requestingCreator={requestingCreator}
          joining={joiningPlan}
          notice={hubNotice}
          error={hubError}
          onLanguageChange={(next) => {
            hapticSelection();
            setLang(next);
          }}
          onToggleTheme={() => {
            hapticSelection();
            setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
          }}
          onJoinByCode={handleJoinByCode}
          onRequestCreator={handleRequestCreator}
          onOpenCreatePlan={() => setCreatePlanOpen(true)}
          onCheckStatus={() => void handleCheckStatus()}
          onLogout={() => void handleLogout()}
        />
        {createPlanOpen && (
          <CreatePlanSheet
            t={t}
            submitting={creatingPlan}
            onCreate={handleCreatePlan}
            onClose={() => setCreatePlanOpen(false)}
          />
        )}
        {guideOpen && <UserGuideSheet lang={lang} onClose={handleCloseGuide} />}
      </>
    );
  }

  const userInitials = getUserInitials(authUser.firstName, authUser.lastName);
  const hasOverlay =
    sheetState.open ||
    accountOpen ||
    metaOpen ||
    switcherOpen ||
    createPlanOpen ||
    guideOpen ||
    Boolean(attendanceActivity);

  return (
    <div className="app-shell">
      <header className="app-header">
        <button
          type="button"
          className="header-brand header-switcher-btn"
          aria-label={t.hub.switchPlanTitle}
          onClick={() => {
            hapticSelection();
            setSwitcherOpen(true);
          }}
        >
          <div className="brand-mark" aria-hidden="true">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="2.1" />
              <path d="M4 10h16M10 10v10" stroke="currentColor" strokeWidth="2.1" />
            </svg>
          </div>
          <div className="header-text">
            <div className="header-title header-title-row">
              <span className="header-title-text">{plan.teamName}</span>
              <ChevronDown size={13} className="header-chevron" aria-hidden="true" />
              {totalPendingOtherPlans > 0 && <span className="header-dot" aria-hidden="true" />}
            </div>
            <div className="header-sub">
              {t.appSubtitle} · {plan.yearLabel}
            </div>
          </div>
        </button>

        <div className="header-actions">
          <button
            type="button"
            className={`avatar-btn role-ring-${activePlanSummary.role}`}
            aria-label={`${t.auth.accountTitle} / ${t.auth.signOut}`}
            title={`${t.auth.accountTitle} / ${t.auth.signOut}`}
            onClick={() => {
              hapticSelection();
              setAccountOpen(true);
            }}
          >
            {authUser.photoUrl ? (
              <img src={authUser.photoUrl} alt={authUser.firstName} className="avatar-btn-img" />
            ) : (
              <span>{userInitials}</span>
            )}
          </button>
        </div>
      </header>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <Check size={15} aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      <input
        ref={importInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="sr-only"
        onChange={(e) => void handleImportFileChange(e)}
      />

      <main className={`app-main ${hasOverlay ? 'has-sheet' : ''}`}>
        {navItems.length === 0 ? (
          <section className="card empty-state">
            <div className="empty-icon">
              <Lock size={22} aria-hidden="true" />
            </div>
            <h2 className="empty-title">{t.auth.noFeaturesAssigned}</h2>
            <p className="empty-desc">{t.auth.noFeaturesDesc}</p>
            <button type="button" className="secondary-btn compact-btn" onClick={handleLogout}>
              {t.auth.signOut}
            </button>
          </section>
        ) : (
          <>
            {tab === 'overview' && hasPerm('view_overview') && (
              <OverviewTab
                plan={plan}
                stats={stats}
                t={t}
                lang={lang}
                telegramFirstName={authUser.firstName}
                canViewBudget={hasPerm('view_budget')}
                canViewActivities={hasPerm('view_activities')}
                canManagePlan={hasPerm('create_activity')}
                subPlans={plans.filter((p) => p.parentPlanId === activePlanSummary.id)}
                canAddSubPlan={
                  !activePlanSummary.parentPlanId &&
                  (isPlanAdminOrOwner ||
                    Boolean(activePlanSummary.allowSubPlans) ||
                    hasPerm('create_subplan'))
                }
                onAddSubPlan={() => openCreateSubPlanSheet(activePlanSummary)}
                onSelectSubPlan={(pid) => void handleSelectPlan(pid)}
                onAddActivity={() => setSheetState({ open: true, activity: null })}
                onSelectActivity={(a) => setSheetState({ open: true, activity: a })}
                onNavigateTab={handleNavigateTab}
              />
            )}

            {tab === 'activities' && hasPerm('view_activities') && (
              <ActivitiesTab
                plan={plan}
                stats={stats}
                t={t}
                lang={lang}
                searchQuery={searchQuery}
                filter={filter}
                viewMode={viewMode}
                canCreate={hasPerm('create_activity')}
                canTrackProgress={hasPerm('track_progress')}
                isPlanAdmin={Boolean(isPlanAdminOrOwner)}
                currentUserId={authUser.telegramId}
                onSearchChange={setSearchQuery}
                onFilterChange={(f) => {
                  hapticSelection();
                  setFilter(f);
                }}
                onViewModeChange={(m) => {
                  hapticSelection();
                  setViewMode(m);
                }}
                onSelectActivity={(a) => setSheetState({ open: true, activity: a })}
                onAddActivity={() => setSheetState({ open: true, activity: null })}
                onDownloadTemplate={() => void handleDownloadTemplate()}
                onImportClick={() => importInputRef.current?.click()}
                onAdjustCompleted={(id, delta) => void handleAdjustCompleted(id, delta)}
                onOpenAttendance={(a) => void handleOpenAttendance(a)}
              />
            )}

            {tab === 'budget' && hasPerm('view_budget') && (
              <BudgetTab
                plan={plan}
                stats={stats}
                t={t}
                canEditBudget={hasPerm('edit_budget')}
                onSelectActivity={(a) => setSheetState({ open: true, activity: a })}
                onQuickSetCost={(id, cost) => void handleQuickSetCost(id, cost)}
              />
            )}

            {tab === 'admin' && isPlanAdminOrOwner && (
              <AdminTab
                currentUser={authUser}
                activePlanRole={activePlanSummary.role}
                members={planMembers}
                defaultMemberPermissions={defaultMemberPerms}
                platformCreators={platformCreators}
                isSubPlan={Boolean(activePlanSummary.parentPlanId)}
                allowSubPlans={allowSubPlans}
                t={t}
                loading={adminLoading}
                onToggleAllowSubPlans={handleToggleAllowSubPlans}
                onUpdateDefaultPermissions={handleUpdateDefaultPermissions}
                onUpdateMemberRole={handleUpdateMemberRole}
                onUpdateMemberStatus={handleUpdateMemberStatus}
                onUpdateMemberPermissions={handleUpdateMemberPermissions}
                onSetCreatorStatus={handleSetCreatorStatus}
              />
            )}

            {tab === 'settings' && (
              <SettingsTab
                user={authUser}
                activePlan={activePlanSummary}
                plan={plan}
                isPlanAdmin={Boolean(isPlanAdminOrOwner)}
                inviteCode={inviteCode}
                inviteLink={inviteLink}
                addToGroupLink={addToGroupLink}
                linkedChatTitle={linkedChatTitle}
                linkedChatType={linkedChatType}
                canShare={hasPerm('share_summary')}
                canExport={hasPerm('export_data')}
                canImport={hasPerm('import_data')}
                canReset={hasPerm('reset_plan')}
                canViewReports={hasPerm('view_reports')}
                canSendAnnouncements={hasPerm('send_announcements')}
                lang={lang}
                theme={theme}
                t={t}
                onLanguageChange={(next) => {
                  hapticSelection();
                  setLang(next);
                }}
                onThemeChange={(next) => {
                  hapticSelection();
                  setTheme(next);
                }}
                onEditMeta={() => setMetaOpen(true)}
                onAnnouncementSaved={(text, updatedAt) =>
                  setPlan((prev) => ({
                    ...prev,
                    urgentAnnouncement: text,
                    announcementUpdatedAt: updatedAt,
                  }))
                }
                onImportClick={() => importInputRef.current?.click()}
                onSendToTelegram={handleSendToTelegram}
                onRotateInvite={handleRotateInvite}
                onPostToGroup={handlePostToGroup}
                onUnlinkGroup={handleUnlinkGroup}
                onResetPlan={() => void handleResetPlan()}
                onOpenGuide={() => setGuideOpen(true)}
                onLogout={() => void handleLogout()}
                onToast={showToast}
              />
            )}
          </>
        )}
      </main>

      {navItems.length > 0 && (
        <nav
          className="bottom-nav"
          aria-label="Main navigation"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, 1fr)` }}
        >
          {navItems.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`nav-item ${tab === item.id ? 'active' : ''}`}
              aria-current={tab === item.id ? 'page' : undefined}
              onClick={() => handleNavigateTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge !== undefined && <span className="nav-badge tabular">{item.badge}</span>}
            </button>
          ))}
        </nav>
      )}

      {sheetState.open && (
        <ActivitySheet
          activity={sheetState.activity}
          nextOrder={nextOrder}
          t={t}
          canEdit={hasPerm('edit_activity')}
          canEditBudget={hasPerm('edit_budget')}
          canTrackProgress={hasPerm('track_progress')}
          canDelete={hasPerm('delete_activity')}
          onSave={(a) => void handleSaveActivity(a)}
          onDelete={(id) => void handleDeleteActivity(id)}
          onClose={() => setSheetState({ open: false, activity: null })}
        />
      )}

      {attendanceActivity && (
        <AttendanceSheet
          key={attendanceActivity.id}
          activity={attendanceActivity}
          roster={roster}
          currencyLabel={plan.currencyLabel || t.currencyShort}
          canEdit={Boolean(isPlanAdminOrOwner)}
          t={t}
          onSave={handleSaveAttendance}
          onClose={() => setAttendanceActivity(null)}
        />
      )}

      {metaOpen && (
        <PlanMetaSheet
          plan={plan}
          t={t}
          onSave={(patch) => void handleSavePlanMeta(patch)}
          onClose={() => setMetaOpen(false)}
        />
      )}

      {accountOpen && (
        <AccountSheet
          user={authUser}
          activePlan={activePlanSummary}
          t={t}
          onLogout={() => void handleLogout()}
          onClose={() => setAccountOpen(false)}
        />
      )}

      {switcherOpen && (
        <PlanSwitcherSheet
          user={authUser}
          plans={plans}
          activePlanId={activePlanSummary.id}
          joinRequests={joinRequests}
          pendingByPlan={pendingByPlan}
          t={t}
          joining={joiningPlan}
          requestingCreator={requestingCreator}
          onSelectPlan={(pid) => void handleSelectPlan(pid)}
          onJoinByCode={handleJoinByCode}
          onRequestCreator={handleRequestCreator}
          onOpenCreatePlan={() => {
            setSubPlanParent(null);
            setSwitcherOpen(false);
            setCreatePlanOpen(true);
          }}
          onOpenCreateSubPlan={(parent) => openCreateSubPlanSheet(parent)}
          onClose={() => setSwitcherOpen(false)}
        />
      )}

      {createPlanOpen && (
        <CreatePlanSheet
          t={t}
          submitting={creatingPlan}
          parentPlan={subPlanParent}
          assignableMembers={subPlanMembers}
          currentUserId={authUser.telegramId}
          onCreate={handleCreatePlan}
          onClose={() => {
            setCreatePlanOpen(false);
            setSubPlanParent(null);
            setSubPlanMembers([]);
          }}
        />
      )}

      {guideOpen && (
        <UserGuideSheet
          lang={lang}
          onNavigate={(next) => {
            if (navItems.some((item) => item.id === next)) setTab(next);
          }}
          onOpenSwitcher={() => setSwitcherOpen(true)}
          onClose={handleCloseGuide}
        />
      )}
    </div>
  );
}

export default App;
