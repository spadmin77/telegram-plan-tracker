import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardList,
  Home,
  Lock,
  Moon,
  PieChart,
  Share2,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type {
  ActivitiesViewMode,
  ActivityFilter,
  ApprovalStatus,
  AuthConfig,
  AuthUser,
  Language,
  PermissionKey,
  PlanActivity,
  PlanDocument,
  PlanMetaPatch,
  TabId,
  TelegramWidgetUser,
  UserRole,
  WorkspaceMode,
} from './types';
import { createBlankPlan } from './data/initialPlan';
import { STRINGS } from './lib/i18n';
import { computePlanStats, getUserInitials } from './lib/format';
import { downloadTemplateXlsx, importActivitiesFromFile } from './lib/excel';
import { ApiError, api, getStoredSessionToken, setStoredSessionToken } from './lib/api';
import {
  applyTelegramThemeParams,
  confirmAction,
  getTelegramWebApp,
  hapticImpact,
  hapticNotify,
  hapticSelection,
  initTelegramApp,
  isRunningInTelegram,
} from './lib/telegram';
import { OverviewTab } from './components/OverviewTab';
import { ActivitiesTab } from './components/ActivitiesTab';
import { BudgetTab } from './components/BudgetTab';
import { ShareTab } from './components/ShareTab';
import { AdminTab } from './components/AdminTab';
import { ActivitySheet } from './components/ActivitySheet';
import { AccountSheet } from './components/AccountSheet';
import { PlanMetaSheet } from './components/PlanMetaSheet';
import { LoginScreen } from './components/LoginScreen';
import { PendingScreen } from './components/PendingScreen';

const LANG_KEY = 'plan_tracker_lang';
const THEME_KEY = 'plan_tracker_theme';

export function App() {
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [notifyingAdmin, setNotifyingAdmin] = useState(false);
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);

  const [plan, setPlan] = useState<PlanDocument>(() => createBlankPlan());
  const [adminUsers, setAdminUsers] = useState<AuthUser[]>([]);
  const [defaultUserPerms, setDefaultUserPerms] = useState<PermissionKey[]>([]);
  const [requireApproval, setRequireApproval] = useState(true);
  const [adminLoading, setAdminLoading] = useState(false);

  const [tab, setTab] = useState<TabId>('overview');
  const [lang, setLang] = useState<Language>(() => {
    try {
      return window.localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'om';
    } catch {
      return 'om';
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
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const t = STRINGS[lang];

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const permSet = useMemo(
    () => new Set<PermissionKey>(authUser?.effectivePermissions ?? []),
    [authUser]
  );

  const hasPerm = useCallback(
    (perm: PermissionKey) => {
      if (!authUser || authUser.approvalStatus !== 'approved') return false;
      if (authUser.role === 'superadmin' || authUser.role === 'admin') return true;
      if (authUser.workspaceMode === 'own') return true;
      return permSet.has(perm);
    },
    [authUser, permSet]
  );

  const isAdminOrAbove =
    authUser?.approvalStatus === 'approved' &&
    (authUser?.role === 'admin' || authUser?.role === 'superadmin');

  const pendingCount = useMemo(
    () => adminUsers.filter((u) => u.approvalStatus === 'pending').length,
    [adminUsers]
  );

  const loadAuthorizedData = useCallback(async (user: AuthUser) => {
    if (user.approvalStatus !== 'approved') return;

    const userPermSet = new Set(user.effectivePermissions);
    const canReadPlan =
      user.role === 'superadmin' ||
      user.role === 'admin' ||
      user.workspaceMode === 'own' ||
      userPermSet.has('view_overview') ||
      userPermSet.has('view_activities') ||
      userPermSet.has('view_budget') ||
      userPermSet.has('share_summary') ||
      userPermSet.has('export_data');

    if (canReadPlan) {
      try {
        const { plan: serverPlan } = await api.getPlan();
        setPlan(serverPlan);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setStoredSessionToken(null);
          setAuthUser(null);
        }
      }
    }

    if (user.role === 'admin' || user.role === 'superadmin') {
      setAdminLoading(true);
      try {
        const res = await api.adminGetUsers();
        setAdminUsers(res.users);
        setDefaultUserPerms(res.defaultUserPermissions);
        setRequireApproval(res.requireApproval);
      } catch {
        // ignore secondary error
      } finally {
        setAdminLoading(false);
      }
    }
  }, []);

  const bootstrapAuth = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    const tg = initTelegramApp();

    try {
      const cfg = await api.getAuthConfig();
      setAuthConfig(cfg);
      setRequireApproval(cfg.requireApproval);

      if (getStoredSessionToken() || document.cookie.includes('ber_session=')) {
        try {
          const me = await api.getMe();
          setAuthUser(me.user);
          setDefaultUserPerms(me.defaultUserPermissions);
          setRequireApproval(me.requireApproval);
          await loadAuthorizedData(me.user);
          return;
        } catch {
          setStoredSessionToken(null);
        }
      }

      if (tg && tg.initData && tg.initData.length > 0 && cfg.telegramWebAppVerifyEnabled) {
        try {
          const session = await api.loginWithTelegramWebApp(tg.initData);
          setStoredSessionToken(session.token);
          setAuthUser(session.user);
          setDefaultUserPerms(session.defaultUserPermissions);
          setRequireApproval(session.requireApproval);
          await loadAuthorizedData(session.user);
          return;
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Telegram sign-in failed');
        }
      }
    } catch {
      setAuthError(t.auth.serverUnreachable);
    } finally {
      setAuthLoading(false);
    }
  }, [loadAuthorizedData, t.auth.serverUnreachable]);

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
        setStoredSessionToken(null);
        setAuthUser(null);
        setSheetState({ open: false, activity: null });
        setAccountOpen(false);
        setMetaOpen(false);
        return;
      }
      const message = err instanceof Error ? err.message : 'Error';
      hapticNotify('error');
      showToast(message);
    },
    [showToast]
  );

  const handleWidgetAuth = useCallback(
    async (data: TelegramWidgetUser) => {
      setSigningIn(true);
      setAuthError(null);
      try {
        const session = await api.loginWithTelegramWidget(data);
        setStoredSessionToken(session.token);
        setAuthUser(session.user);
        setDefaultUserPerms(session.defaultUserPermissions);
        setRequireApproval(session.requireApproval);
        await loadAuthorizedData(session.user);
        hapticNotify('success');
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Telegram login failed');
        hapticNotify('error');
      } finally {
        setSigningIn(false);
      }
    },
    [loadAuthorizedData]
  );

  const handleDevLogin = async (role: UserRole | 'pending') => {
    setSigningIn(true);
    setAuthError(null);
    setPendingNotice(null);
    try {
      const session = await api.loginDev(role);
      setStoredSessionToken(session.token);
      setAuthUser(session.user);
      setDefaultUserPerms(session.defaultUserPermissions);
      setRequireApproval(session.requireApproval);
      await loadAuthorizedData(session.user);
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
    setPendingNotice(null);
    try {
      const me = await api.getMe();
      setAuthUser(me.user);
      setDefaultUserPerms(me.defaultUserPermissions);
      setRequireApproval(me.requireApproval);
      if (me.user.approvalStatus === 'approved') {
        await loadAuthorizedData(me.user);
        hapticNotify('success');
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleNotifyAdmin = async () => {
    setNotifyingAdmin(true);
    setPendingNotice(null);
    try {
      const res = await api.requestAccess();
      setAuthUser(res.user);
      setPendingNotice(res.notified ? t.auth.requestSent : t.auth.requestCooldown);
      hapticNotify('success');
    } catch (err) {
      handleApiError(err);
    } finally {
      setNotifyingAdmin(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore network failure during logout
    }
    setStoredSessionToken(null);
    setAuthUser(null);
    setAdminUsers([]);
    setAccountOpen(false);
    setMetaOpen(false);
    setSheetState({ open: false, activity: null });
    setPendingNotice(null);
    setTab('overview');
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
    if (
      hasPerm('share_summary') ||
      hasPerm('export_data') ||
      hasPerm('import_data') ||
      hasPerm('reset_plan')
    ) {
      items.push({ id: 'share', label: t.tabs.share, icon: <Share2 size={20} aria-hidden="true" /> });
    }
    if (isAdminOrAbove) {
      items.push({
        id: 'admin',
        label: t.tabs.admin,
        icon: <ShieldCheck size={20} aria-hidden="true" />,
        badge: pendingCount > 0 ? pendingCount : undefined,
      });
    }
    return items;
  }, [plan.activities, hasPerm, isAdminOrAbove, pendingCount, t.tabs]);

  useEffect(() => {
    if (!authUser || authUser.approvalStatus !== 'approved') return;
    if (navItems.length === 0) return;
    if (!navItems.some((item) => item.id === tab)) {
      setTab(navItems[0].id);
    }
  }, [authUser, navItems, tab]);

  const stats = useMemo(() => computePlanStats(plan.activities), [plan.activities]);
  const nextOrder = useMemo(
    () => plan.activities.reduce((max, a) => Math.max(max, a.order), 0) + 1,
    [plan.activities]
  );

  const handleNavigateTab = (next: TabId, scrollToTbd = false) => {
    if (!navItems.some((item) => item.id === next)) return;
    hapticSelection();
    setTab(next);
    if (next === 'admin' && isAdminOrAbove) {
      setAdminLoading(true);
      api
        .adminGetUsers()
        .then((res) => {
          setAdminUsers(res.users);
          setDefaultUserPerms(res.defaultUserPermissions);
          setRequireApproval(res.requireApproval);
        })
        .catch(handleApiError)
        .finally(() => setAdminLoading(false));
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
    const isExisting = plan.activities.some((a) => a.id === saved.id);
    try {
      if (isExisting) {
        const res = await api.updateActivity(saved.id, saved);
        setPlan(res.plan);
      } else {
        const { id: _id, order: _order, ...payload } = saved;
        const res = await api.createActivity(payload);
        setPlan(res.plan);
      }
      setSheetState({ open: false, activity: null });
      hapticNotify('success');
      showToast(isExisting ? t.toast.saved : t.toast.added);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSavePlanMeta = async (patch: PlanMetaPatch) => {
    try {
      const res = await api.updatePlanMeta(patch);
      setPlan(res.plan);
      setMetaOpen(false);
      hapticNotify('success');
      showToast(t.toast.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDeleteActivity = async (id: string) => {
    const target = plan.activities.find((a) => a.id === id);
    if (!target) return;
    const confirmed = await confirmAction(t.confirmDelete(target.title));
    if (!confirmed) return;

    try {
      const res = await api.deleteActivity(id);
      setPlan(res.plan);
      setSheetState({ open: false, activity: null });
      hapticNotify('warning');
      showToast(t.toast.deleted);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAdjustCompleted = async (id: string, delta: number) => {
    hapticImpact('light');
    try {
      const res = await api.adjustProgress(id, delta);
      setPlan(res.plan);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleQuickSetCost = async (id: string, cost: number | null) => {
    try {
      const res = await api.setActivityCost(id, cost);
      setPlan(res.plan);
      hapticNotify('success');
      showToast(t.toast.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleImportPlan = async (title: string | undefined, activities: PlanActivity[]) => {
    try {
      const res = await api.importPlan(title, activities);
      setPlan(res.plan);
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
    const confirmed = await confirmAction(t.shareTab.confirmReset);
    if (!confirmed) return;
    try {
      const res = await api.resetPlan();
      setPlan(res.plan);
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
          type: 'karoora_summary',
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

  const handleToggleRequireApproval = async (next: boolean) => {
    try {
      const res = await api.adminSetSettings({ requireApproval: next });
      setRequireApproval(res.requireApproval);
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateDefaultPermissions = async (permissions: PermissionKey[]) => {
    try {
      const res = await api.adminSetDefaultPermissions(permissions);
      setDefaultUserPerms(res.defaultUserPermissions);
      setAdminUsers(res.users);
      const updatedMe = res.users.find((u) => u.telegramId === authUser?.telegramId);
      if (updatedMe) setAuthUser(updatedMe);
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateUserRole = async (telegramId: string, role: UserRole) => {
    try {
      const res = await api.adminSetUserRole(telegramId, role);
      setAdminUsers((prev) => prev.map((u) => (u.telegramId === telegramId ? res.user : u)));
      if (authUser?.telegramId === telegramId) {
        setAuthUser(res.user);
      }
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateUserApproval = async (
    telegramId: string,
    status: ApprovalStatus,
    workspaceMode?: WorkspaceMode
  ) => {
    try {
      const res = await api.adminSetUserApproval(telegramId, status, workspaceMode);
      setAdminUsers((prev) => prev.map((u) => (u.telegramId === telegramId ? res.user : u)));
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateUserPermissions = async (
    telegramId: string,
    permissions: PermissionKey[] | null
  ) => {
    try {
      const res = await api.adminSetUserPermissions(telegramId, permissions);
      setAdminUsers((prev) => prev.map((u) => (u.telegramId === telegramId ? res.user : u)));
      if (authUser?.telegramId === telegramId) {
        setAuthUser(res.user);
      }
      hapticNotify('success');
      showToast(t.adminTab.saved);
    } catch (err) {
      handleApiError(err);
    }
  };

  if (!authUser) {
    return (
      <LoginScreen
        config={authConfig}
        loading={authLoading}
        signingIn={signingIn}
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

  if (authUser.approvalStatus !== 'approved') {
    return (
      <PendingScreen
        user={authUser}
        lang={lang}
        theme={theme}
        t={t}
        checking={checkingStatus}
        notifying={notifyingAdmin}
        notice={pendingNotice}
        onLanguageChange={(next) => {
          hapticSelection();
          setLang(next);
        }}
        onToggleTheme={() => {
          hapticSelection();
          setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
        }}
        onCheckStatus={() => void handleCheckStatus()}
        onNotifyAdmin={() => void handleNotifyAdmin()}
        onLogout={() => void handleLogout()}
      />
    );
  }

  const userInitials = getUserInitials(authUser.firstName, authUser.lastName);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="2.1" />
              <path d="M4 10h16M10 10v10" stroke="currentColor" strokeWidth="2.1" />
            </svg>
          </div>
          <div className="header-text">
            <div className="header-title">{plan.teamName}</div>
            <div className="header-sub">
              {t.appSubtitle} · {plan.yearLabel}
            </div>
          </div>
        </div>

        <div className="header-actions">
          <div className="lang-toggle" role="group" aria-label={t.shareTab.languageLabel}>
            <button
              type="button"
              className={`lang-btn ${lang === 'om' ? 'active' : ''}`}
              aria-pressed={lang === 'om'}
              onClick={() => {
                hapticSelection();
                setLang('om');
              }}
            >
              OM
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              aria-pressed={lang === 'en'}
              onClick={() => {
                hapticSelection();
                setLang('en');
              }}
            >
              EN
            </button>
          </div>
          <button
            type="button"
            className="icon-btn-header"
            aria-label={t.shareTab.themeLabel}
            onClick={() => {
              hapticSelection();
              setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
            }}
          >
            {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className={`avatar-btn role-ring-${authUser.role}`}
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

      <main className={`app-main ${sheetState.open || accountOpen || metaOpen ? 'has-sheet' : ''}`}>
        {navItems.length === 0 ? (
          <section className="card empty-state">
            <div className="empty-icon">
              <Lock size={22} aria-hidden="true" />
            </div>
            <h2 className="empty-title">{t.auth.noFeaturesAssigned}</h2>
            <p className="empty-desc">{t.auth.noFeaturesDesc}</p>
            <button type="button" className="secondary-btn" onClick={handleLogout}>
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
                onAddActivity={() => setSheetState({ open: true, activity: null })}
                onEditMeta={() => setMetaOpen(true)}
                onDownloadTemplate={() => void handleDownloadTemplate()}
                onImportClick={() => importInputRef.current?.click()}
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

            {tab === 'share' &&
              (hasPerm('share_summary') ||
                hasPerm('export_data') ||
                hasPerm('import_data') ||
                hasPerm('reset_plan')) && (
                <ShareTab
                  plan={plan}
                  t={t}
                  lang={lang}
                  canShare={hasPerm('share_summary')}
                  canExport={hasPerm('export_data')}
                  canImport={hasPerm('import_data')}
                  canReset={hasPerm('reset_plan')}
                  canEditMeta={hasPerm('edit_activity')}
                  onEditMeta={() => setMetaOpen(true)}
                  onImportClick={() => importInputRef.current?.click()}
                  onResetPlan={() => void handleResetPlan()}
                  onLogout={() => void handleLogout()}
                  onSendToTelegram={handleSendToTelegram}
                  onToast={showToast}
                />
              )}

            {tab === 'admin' && isAdminOrAbove && (
              <AdminTab
                currentUser={authUser}
                users={adminUsers}
                defaultUserPermissions={defaultUserPerms}
                requireApproval={requireApproval}
                t={t}
                loading={adminLoading}
                onToggleRequireApproval={handleToggleRequireApproval}
                onUpdateDefaultPermissions={handleUpdateDefaultPermissions}
                onUpdateUserRole={handleUpdateUserRole}
                onUpdateUserApproval={handleUpdateUserApproval}
                onUpdateUserPermissions={handleUpdateUserPermissions}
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
          t={t}
          onLogout={() => void handleLogout()}
          onClose={() => setAccountOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
