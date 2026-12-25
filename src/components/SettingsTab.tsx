import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileDown,
  FileSpreadsheet,
  KeyRound,
  Link2,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Send,
  Settings2,
  Share2,
  Shield,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import type { AuthUser, ContributionReminderConfig, Language, PlanDocument, PlanSummary, RosterMember } from '../types';
import { api } from '../lib/api';
import type { Strings } from '../lib/i18n';
import { buildTelegramSummaryText, formatMoney } from '../lib/format';
import {
  downloadTemplateCsv,
  downloadTemplateXlsx,
  exportPlanToCsv,
  exportPlanToXlsx,
} from '../lib/excel';
import {
  buildPlanReport,
  downloadReportCsv,
  formatReportText,
  type ReportFilter,
  type ReportPeriod,
} from '../lib/reports';
import { getTelegramWebApp, isRunningInTelegram } from '../lib/telegram';

type SettingRowKey = 'plan' | 'invite' | 'announcements' | 'reports' | 'share' | 'export' | 'appearance' | 'account';

interface Props {
  user: AuthUser;
  activePlan: PlanSummary;
  plan: PlanDocument;
  isPlanAdmin: boolean;
  isSubPlan: boolean;
  allowSubPlans: boolean;
  inviteCode: string;
  inviteLink: string;
  addToGroupLink: string;
  linkedChatTitle: string;
  linkedChatType: string;
  canShare: boolean;
  canExport: boolean;
  canImport: boolean;
  canReset: boolean;
  canViewReports: boolean;
  canSendAnnouncements: boolean;
  lang: Language;
  theme: 'light' | 'dark';
  t: Strings;
  onLanguageChange: (lang: Language) => void;
  onThemeChange: (theme: 'light' | 'dark') => void;
  onEditMeta: () => void;
  onImportClick: () => void;
  onSendToTelegram: (summary: string) => void;
  onRotateInvite: () => Promise<void>;
  onToggleAllowSubPlans: (next: boolean) => Promise<void>;
  onPostToGroup: () => Promise<void>;
  onUnlinkGroup: () => Promise<void>;
  onResetPlan: () => void;
  onLogout: () => void;
  onToast: (message: string) => void;
}

export function SettingsTab({
  user,
  activePlan,
  plan,
  isPlanAdmin,
  isSubPlan,
  allowSubPlans,
  inviteCode,
  inviteLink,
  addToGroupLink,
  linkedChatTitle,
  linkedChatType,
  canShare,
  canExport,
  canImport,
  canReset,
  canViewReports,
  canSendAnnouncements,
  lang,
  theme,
  t,
  onLanguageChange,
  onThemeChange,
  onEditMeta,
  onImportClick,
  onSendToTelegram,
  onRotateInvite,
  onToggleAllowSubPlans,
  onPostToGroup,
  onUnlinkGroup,
  onResetPlan,
  onLogout,
  onToast,
}: Props) {
  const [openKey, setOpenKey] = useState<SettingRowKey | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [exporting, setExporting] = useState(false);

  const todayIso = new Date().toISOString();
  const [reportFilter, setReportFilter] = useState<ReportFilter>(() => ({
    period: 'monthly',
    date: todayIso.slice(0, 10),
    month: todayIso.slice(0, 7),
    quarter: 'Q1',
    year: todayIso.slice(0, 4),
    from: `${todayIso.slice(0, 7)}-01`,
    to: todayIso.slice(0, 10),
  }));

  const report = useMemo(() => buildPlanReport(plan, reportFilter), [plan, reportFilter]);

  const [urgentText, setUrgentText] = useState('');
  const [reminder, setReminder] = useState<ContributionReminderConfig>({
    enabled: false,
    collectionDay: 1,
    customDate: '',
    message: '',
  });
  const [annLoadedPlanId, setAnnLoadedPlanId] = useState<string | null>(null);
  const [dmRoster, setDmRoster] = useState<RosterMember[]>([]);
  const [dmSource, setDmSource] = useState<'announcement' | 'reminder'>('announcement');

  useEffect(() => {
    if (openKey !== 'announcements' || !canSendAnnouncements) return;
    if (annLoadedPlanId === activePlan.id) return;
    Promise.all([
      api.getPlanAnnouncements(activePlan.id),
      api.getPlanRoster(activePlan.id).catch(() => ({ members: [] })),
    ])
      .then(([res, rosterRes]) => {
        setUrgentText(res.urgentAnnouncement || '');
        setReminder(res.contributionReminder);
        setDmRoster(rosterRes.members.filter((m) => m.id !== user.telegramId));
        setAnnLoadedPlanId(activePlan.id);
      })
      .catch(() => {});
  }, [openKey, canSendAnnouncements, activePlan.id, annLoadedPlanId, user.telegramId]);

  const getPersonalDmText = () =>
    dmSource === 'announcement'
      ? urgentText.trim()
      : reminder.message.trim() ||
        `Reminder: monthly contribution collection for "${plan.teamName}" is coming up.`;

  const openPersonalDm = async (member: RosterMember) => {
    const rawMsg = getPersonalDmText();
    if (!rawMsg) {
      onToast(dmSource === 'announcement' ? 'Enter an announcement first' : 'Enter a reminder message first');
      return;
    }
    const tg = getTelegramWebApp();
    const cleanHandle = (member.username || '').trim().replace(/^@/, '');
    if (cleanHandle) {
      // Also copy as fallback in case the Telegram client ignores ?text= when an existing chat/draft exists
      await copyText(rawMsg, 'Opening DM (text also copied)');
      const url = `https://t.me/${cleanHandle}?text=${encodeURIComponent(rawMsg)}`;
      if (tg?.openTelegramLink && isRunningInTelegram()) {
        tg.openTelegramLink(url);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    await copyText(rawMsg, 'Message copied — paste in chat');
    window.location.href = `tg://user?id=${encodeURIComponent(member.id)}`;
  };

  const toggle = (key: SettingRowKey) => {
    setOpenKey((prev) => (prev === key ? null : key));
  };

  const runBusy = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  const copyText = async (value: string, toastMsg = t.adminTab.inviteCopied) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      onToast(toastMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      onToast(toastMsg);
    }
  };

  const summaryText = buildTelegramSummaryText(plan, lang);
  const inTelegram = isRunningInTelegram();
  const canDeviceShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');

  const handleCopySummary = async () => {
    await copyText(summaryText, t.shareTab.copied);
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleShareDevice = async () => {
    try {
      await navigator.share({ title: plan.title, text: summaryText });
    } catch {
      // cancelled
    }
  };

  const handleExportXlsx = async () => {
    setExporting(true);
    try {
      await exportPlanToXlsx(plan);
      onToast(t.toast.exportedXlsx);
    } finally {
      setExporting(false);
    }
  };

  const renderRowHeader = (
    key: SettingRowKey,
    icon: React.ReactNode,
    label: string,
    meta?: string
  ) => {
    const isOpen = openKey === key;
    return (
      <button
        type="button"
        className="settings-list-head"
        aria-expanded={isOpen}
        onClick={() => toggle(key)}
      >
        <span className="settings-list-icon">{icon}</span>
        <span className="settings-list-label">{label}</span>
        {meta && <span className="settings-list-meta tabular">{meta}</span>}
        {isOpen ? (
          <ChevronUp size={15} className="settings-list-chevron" aria-hidden="true" />
        ) : (
          <ChevronDown size={15} className="settings-list-chevron" aria-hidden="true" />
        )}
      </button>
    );
  };

  return (
    <section className="card settings-list-card">
      {isPlanAdmin && (
        <div className="settings-list-item">
          {renderRowHeader(
            'plan',
            <Settings2 size={15} aria-hidden="true" />,
            t.planMeta.editTitle,
            activePlan.yearLabel
          )}
          {openKey === 'plan' && (
            <div className="settings-list-body">
              <div className="field-hint">
                {activePlan.teamName}
                {activePlan.organization ? ` · ${activePlan.organization}` : ''} ·{' '}
                {activePlan.currencyLabel}
              </div>
              <button
                type="button"
                className="secondary-btn compact-btn"
                style={{ width: '100%' }}
                onClick={onEditMeta}
              >
                <Settings2 size={14} aria-hidden="true" />
                {t.planMeta.editTitle}
              </button>
              {!isSubPlan && (
                <label className="perm-toggle-row compact-perm-row" style={{ borderBottom: 0 }}>
                  <span className="perm-toggle-label" style={{ fontWeight: 600 }}>
                    {t.adminTab.allowSubPlansLabel}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={allowSubPlans}
                    aria-label={t.adminTab.allowSubPlansLabel}
                    disabled={busyKey !== null}
                    className={`switch switch-sm ${allowSubPlans ? 'on' : ''}`}
                    onClick={() => void runBusy('sub-allow', () => onToggleAllowSubPlans(!allowSubPlans))}
                  >
                    <span className="switch-thumb" />
                  </button>
                </label>
              )}
            </div>
          )}
        </div>
      )}

      {isPlanAdmin && inviteCode && (
        <div className="settings-list-item">
          {renderRowHeader(
            'invite',
            <KeyRound size={15} aria-hidden="true" />,
            t.adminTab.inviteTitle,
            inviteCode
          )}
          {openKey === 'invite' && (
            <div className="settings-list-body">
              <div className="invite-actions-row">
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  onClick={() => void copyText(inviteCode)}
                >
                  <Copy size={13} aria-hidden="true" />
                  {t.adminTab.copyCode}
                </button>
                {inviteLink && (
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    onClick={() => void copyText(inviteLink)}
                  >
                    <Link2 size={13} aria-hidden="true" />
                    {t.adminTab.copyLink}
                  </button>
                )}
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  disabled={busyKey !== null}
                  onClick={() => void runBusy('rotate-inv', onRotateInvite)}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  {t.adminTab.rotateCode}
                </button>
              </div>

              {linkedChatTitle ? (
                <div className="invite-group-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="field-hint" style={{ fontSize: 10.5 }}>
                      {t.adminTab.linkedGroupLabel} ({linkedChatType || 'group'})
                    </div>
                    <div className="switcher-name" style={{ fontSize: 12.5 }}>
                      {linkedChatTitle}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="preset-btn primary"
                    disabled={busyKey !== null}
                    onClick={() => void runBusy('post-grp', onPostToGroup)}
                  >
                    {t.adminTab.postToGroupBtn}
                  </button>
                  <button
                    type="button"
                    className="preset-btn"
                    disabled={busyKey !== null}
                    onClick={() => void runBusy('unlink-grp', onUnlinkGroup)}
                  >
                    {t.adminTab.unlinkGroupBtn}
                  </button>
                </div>
              ) : (
                <div className="invite-actions-row">
                  {addToGroupLink && (
                    <a
                      href={addToGroupLink}
                      target="_blank"
                      rel="noreferrer"
                      className="secondary-btn compact-btn"
                      style={{ textDecoration: 'none', flex: 1 }}
                    >
                      {t.adminTab.addToGroupBtn}
                    </a>
                  )}
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    onClick={() => void copyText(`/linkplan ${inviteCode}`)}
                  >
                    <Copy size={13} aria-hidden="true" />
                    {t.adminTab.copyGroupCmd}
                  </button>
                </div>
              )}
              <p className="field-hint" style={{ margin: 0 }}>
                {t.adminTab.autoApproveHint}
              </p>
            </div>
          )}
        </div>
      )}

      {canSendAnnouncements && (
        <div className="settings-list-item">
          {renderRowHeader(
            'announcements',
            <Bell size={15} aria-hidden="true" />,
            'Announcements & Reminders',
            reminder.enabled && reminder.collectionDay ? `Day ${reminder.collectionDay}` : undefined
          )}
          {openKey === 'announcements' && (
            <div className="settings-list-body">
              <div className="field">
                <label htmlFor="ann-urgent" className="field-label">
                  Urgent / Approval Announcement
                </label>
                <textarea
                  id="ann-urgent"
                  className="field-textarea"
                  placeholder="Sent to newly approved members and when you tap Send to All..."
                  value={urgentText}
                  onChange={(e) => setUrgentText(e.target.value)}
                  maxLength={1000}
                />
              </div>
              <div className="btn-row">
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  disabled={busyKey !== null}
                  onClick={() =>
                    void runBusy('ann-save', async () => {
                      await api.savePlanAnnouncements(activePlan.id, { urgentAnnouncement: urgentText });
                      onToast('Announcement saved');
                    })
                  }
                >
                  Save
                </button>
                <button
                  type="button"
                  className="primary-btn compact-btn"
                  disabled={busyKey !== null || !urgentText.trim()}
                  onClick={() =>
                    void runBusy('ann-send', async () => {
                      const res = await api.sendUrgentAnnouncement(activePlan.id, urgentText);
                      onToast(`Sent to ${res.sent}/${res.total} members`);
                    })
                  }
                >
                  <Send size={13} aria-hidden="true" />
                  Send to All
                </button>
              </div>

              <div className="switcher-divider" />

              <label className="perm-toggle-row compact-perm-row" style={{ borderBottom: 0 }}>
                <span className="perm-toggle-label" style={{ fontWeight: 600 }}>
                  Monthly contribution reminder
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reminder.enabled}
                  className={`switch switch-sm ${reminder.enabled ? 'on' : ''}`}
                  onClick={() => setReminder((prev) => ({ ...prev, enabled: !prev.enabled }))}
                >
                  <span className="switch-thumb" />
                </button>
              </label>

              <div className="field-row">
                <div className="field">
                  <label htmlFor="rem-day" className="field-label">Collection day (1–28)</label>
                  <input
                    id="rem-day"
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    className="field-input tabular"
                    style={{ minHeight: 34, padding: '4px 8px' }}
                    placeholder="e.g. 1"
                    value={reminder.collectionDay ?? ''}
                    onChange={(e) => {
                      const d = e.target.value.replace(/\D/g, '');
                      const n = d ? Math.min(28, Math.max(1, Number(d))) : null;
                      setReminder((prev) => ({ ...prev, collectionDay: n }));
                    }}
                  />
                </div>
                <div className="field">
                  <label htmlFor="rem-custom" className="field-label">Custom date</label>
                  <input
                    id="rem-custom"
                    type="date"
                    className="field-input tabular"
                    style={{ minHeight: 34, padding: '4px 6px', fontSize: 12.5 }}
                    value={reminder.customDate}
                    onChange={(e) => setReminder((prev) => ({ ...prev, customDate: e.target.value }))}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="rem-msg" className="field-label">Reminder message</label>
                <input
                  id="rem-msg"
                  type="text"
                  className="field-input"
                  style={{ minHeight: 34, padding: '4px 8px' }}
                  placeholder="Optional custom note..."
                  value={reminder.message}
                  onChange={(e) => setReminder((prev) => ({ ...prev, message: e.target.value }))}
                  maxLength={600}
                />
              </div>

              <div className="btn-row">
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  disabled={busyKey !== null}
                  onClick={() =>
                    void runBusy('rem-save', async () => {
                      await api.savePlanAnnouncements(activePlan.id, { contributionReminder: reminder });
                      onToast('Reminder schedule saved');
                    })
                  }
                >
                  Save Schedule
                </button>
                <button
                  type="button"
                  className="primary-btn compact-btn"
                  disabled={busyKey !== null}
                  onClick={() =>
                    void runBusy('rem-send', async () => {
                      const res = await api.sendContributionReminderNow(activePlan.id, reminder.message);
                      onToast(`Reminder sent to ${res.sent}/${res.total}`);
                    })
                  }
                >
                  <Send size={13} aria-hidden="true" />
                  Send Now
                </button>
              </div>
              <p className="field-hint" style={{ margin: 0 }}>
                Auto-sends privately the day before your collection day (and on the custom date).
              </p>

              <div className="switcher-divider" />

              <div className="field-inline">
                <span className="field-label">Send via Personal DM</span>
                <div className="segmented segmented-2" style={{ width: 170 }}>
                  <button
                    type="button"
                    className={`seg-btn ${dmSource === 'announcement' ? 'active' : ''}`}
                    onClick={() => setDmSource('announcement')}
                  >
                    Urgent
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${dmSource === 'reminder' ? 'active' : ''}`}
                    onClick={() => setDmSource('reminder')}
                  >
                    Reminder
                  </button>
                </div>
              </div>

              {dmRoster.length === 0 ? (
                <p className="field-hint" style={{ margin: 0 }}>
                  No other approved members in this plan yet.
                </p>
              ) : (
                <>
                  {getPersonalDmText() ? (
                    <div
                      className="field-hint"
                      style={{
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        padding: '6px 8px',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {getPersonalDmText()}
                    </div>
                  ) : (
                    <p className="field-hint" style={{ margin: 0, color: 'var(--danger)' }}>
                      {dmSource === 'announcement'
                        ? 'Type an urgent announcement above before tapping DM.'
                        : 'Type a reminder message above before tapping DM.'}
                    </p>
                  )}
                  <div className="report-rows">
                    {dmRoster.map((m) => (
                      <div key={m.id} className="report-row">
                        <span className="att-name">
                          {m.name}
                          {m.username ? (
                            <span className="field-hint"> @{m.username.replace(/^@/, '')}</span>
                          ) : null}
                        </span>
                        <button
                          type="button"
                          className="preset-btn primary"
                          disabled={!getPersonalDmText()}
                          style={{ height: 26, padding: '0 9px', flexShrink: 0 }}
                          onClick={() => void openPersonalDm(m)}
                        >
                          <Send size={11} aria-hidden="true" />
                          DM
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {canViewReports && (
        <div className="settings-list-item">
          {renderRowHeader(
            'reports',
            <BarChart3 size={15} aria-hidden="true" />,
            t.reports.title,
            report.label
          )}
          {openKey === 'reports' && (
            <div className="settings-list-body">
              <div className="report-period-grid" role="tablist" aria-label={t.reports.rangeLabel}>
                {(
                  [
                    ['daily', t.reports.daily],
                    ['weekly', t.reports.weekly],
                    ['monthly', t.reports.monthly],
                    ['quarterly', t.reports.quarterly],
                    ['yearly', t.reports.yearly],
                    ['custom', t.reports.custom],
                  ] as [ReportPeriod, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={reportFilter.period === id}
                    className={`seg-btn report-period-btn ${reportFilter.period === id ? 'active' : ''}`}
                    onClick={() => setReportFilter((prev) => ({ ...prev, period: id }))}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {(reportFilter.period === 'daily' || reportFilter.period === 'weekly') && (
                <div className="field">
                  <label htmlFor="rep-date" className="field-label">{t.reports.date}</label>
                  <input
                    id="rep-date"
                    type="date"
                    className="field-input tabular"
                    style={{ minHeight: 34, padding: '4px 8px' }}
                    value={reportFilter.date}
                    onChange={(e) => setReportFilter((prev) => ({ ...prev, date: e.target.value }))}
                  />
                </div>
              )}

              {reportFilter.period === 'monthly' && (
                <div className="field">
                  <label htmlFor="rep-month" className="field-label">{t.reports.month}</label>
                  <input
                    id="rep-month"
                    type="month"
                    className="field-input tabular"
                    style={{ minHeight: 34, padding: '4px 8px' }}
                    value={reportFilter.month}
                    onChange={(e) => setReportFilter((prev) => ({ ...prev, month: e.target.value }))}
                  />
                </div>
              )}

              {reportFilter.period === 'quarterly' && (
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="rep-q" className="field-label">{t.reports.quarter}</label>
                    <select
                      id="rep-q"
                      className="field-select"
                      style={{ minHeight: 34, padding: '4px 8px' }}
                      value={reportFilter.quarter}
                      onChange={(e) =>
                        setReportFilter((prev) => ({
                          ...prev,
                          quarter: e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4',
                        }))
                      }
                    >
                      <option value="Q1">Q1</option>
                      <option value="Q2">Q2</option>
                      <option value="Q3">Q3</option>
                      <option value="Q4">Q4</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="rep-q-year" className="field-label">{t.reports.year}</label>
                    <input
                      id="rep-q-year"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      className="field-input tabular"
                      style={{ minHeight: 34, padding: '4px 8px' }}
                      value={reportFilter.year}
                      onChange={(e) =>
                        setReportFilter((prev) => ({ ...prev, year: e.target.value.replace(/\D/g, '') }))
                      }
                    />
                  </div>
                </div>
              )}

              {reportFilter.period === 'yearly' && (
                <div className="field">
                  <label htmlFor="rep-year" className="field-label">{t.reports.year}</label>
                  <input
                    id="rep-year"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    className="field-input tabular"
                    style={{ minHeight: 34, padding: '4px 8px' }}
                    value={reportFilter.year}
                    onChange={(e) =>
                      setReportFilter((prev) => ({ ...prev, year: e.target.value.replace(/\D/g, '') }))
                    }
                  />
                </div>
              )}

              {reportFilter.period === 'custom' && (
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="rep-from" className="field-label">{t.reports.from}</label>
                    <input
                      id="rep-from"
                      type="date"
                      className="field-input tabular"
                      style={{ minHeight: 34, padding: '4px 6px', fontSize: 12.5 }}
                      value={reportFilter.from}
                      onChange={(e) => setReportFilter((prev) => ({ ...prev, from: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="rep-to" className="field-label">{t.reports.to}</label>
                    <input
                      id="rep-to"
                      type="date"
                      className="field-input tabular"
                      style={{ minHeight: 34, padding: '4px 6px', fontSize: 12.5 }}
                      value={reportFilter.to}
                      onChange={(e) => setReportFilter((prev) => ({ ...prev, to: e.target.value }))}
                    />
                  </div>
                </div>
              )}

              <div className="report-kpi-grid tabular">
                <div className="report-kpi">
                  <span className="report-kpi-label">{t.reports.activitiesMatched}</span>
                  <span className="report-kpi-val">{report.activityCount}</span>
                </div>
                <div className="report-kpi">
                  <span className="report-kpi-label">{t.reports.sessionsDone}</span>
                  <span className="report-kpi-val">
                    {report.completedSessions}/{report.totalQuantity}
                  </span>
                </div>
                <div className="report-kpi">
                  <span className="report-kpi-label">{t.reports.plannedBudget}</span>
                  <span className="report-kpi-val">
                    {formatMoney(report.plannedBudget)} {plan.currencyLabel || 'ETB'}
                  </span>
                </div>
                <div className="report-kpi">
                  <span className="report-kpi-label">{t.reports.actualSpent}</span>
                  <span className="report-kpi-val">
                    {formatMoney(report.actualSpent)} {plan.currencyLabel || 'ETB'}
                  </span>
                </div>
              </div>

              {(report.present + report.absent + report.excused > 0 ||
                report.paid + report.unpaid > 0 ||
                report.collectedAmount > 0) && (
                <div className="att-summary-pills tabular" style={{ justifyContent: 'flex-start', paddingBottom: 0 }}>
                  {report.present + report.absent + report.excused > 0 && (
                    <>
                      <span className="badge badge-free">{t.attendance.summaryPresent(report.present)}</span>
                      <span className="badge badge-blocked">{t.attendance.summaryAbsent(report.absent)}</span>
                      {report.excused > 0 && (
                        <span className="badge badge-tbd">
                          {t.attendance.excused}: {report.excused}
                        </span>
                      )}
                    </>
                  )}
                  {(report.paid + report.unpaid > 0 || report.collectedAmount > 0) && (
                    <>
                      <span className="badge badge-free">{t.attendance.summaryPaid(report.paid)}</span>
                      {report.collectedAmount > 0 && (
                        <span className="badge badge-accent">
                          {t.attendance.summaryTotal(`${formatMoney(report.collectedAmount)} ${plan.currencyLabel || 'ETB'}`)}
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}

              {report.rows.length === 0 ? (
                <p className="field-hint" style={{ margin: 0 }}>{t.reports.emptyRange}</p>
              ) : (
                <div className="report-rows">
                  {report.rows.slice(0, 8).map((r) => (
                    <div key={r.activity.id} className="report-row">
                      <span className="att-name">
                        {r.activity.order}. {r.activity.title}
                      </span>
                      <span className="field-hint tabular">
                        {r.activity.completedCount}/{r.activity.quantity}
                        {r.attendanceDates > 0 ? ` · ${t.reports.recordsCount(r.attendanceDates)}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="btn-row">
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  onClick={() => void copyText(formatReportText(plan, report), t.reports.copied)}
                >
                  <Copy size={13} aria-hidden="true" />
                  {t.reports.copyReport}
                </button>
                <button
                  type="button"
                  className="primary-btn compact-btn"
                  onClick={() => downloadReportCsv(plan, report)}
                >
                  <Download size={13} aria-hidden="true" />
                  {t.reports.exportCsv}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {canShare && plan.activities.length > 0 && (
        <div className="settings-list-item">
          {renderRowHeader(
            'share',
            <Share2 size={15} aria-hidden="true" />,
            t.shareTab.title
          )}
          {openKey === 'share' && (
            <div className="settings-list-body">
              <pre className="summary-preview compact-preview" style={{ margin: 0 }}>
                {summaryText}
              </pre>
              <button
                type="button"
                className="primary-btn compact-btn"
                style={{ width: '100%' }}
                onClick={() => void handleCopySummary()}
              >
                {copiedSummary ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copiedSummary ? t.shareTab.copied : t.shareTab.copySummary}
              </button>
              {(inTelegram || canDeviceShare) && (
                <div className="btn-row">
                  {inTelegram && (
                    <button
                      type="button"
                      className="secondary-btn compact-btn"
                      style={!canDeviceShare ? { gridColumn: '1 / -1' } : undefined}
                      onClick={() => onSendToTelegram(summaryText)}
                    >
                      <Send size={14} aria-hidden="true" />
                      {t.shareTab.sendToTelegram}
                    </button>
                  )}
                  {canDeviceShare && (
                    <button
                      type="button"
                      className="secondary-btn compact-btn"
                      style={!inTelegram ? { gridColumn: '1 / -1' } : undefined}
                      onClick={() => void handleShareDevice()}
                    >
                      <Share2 size={14} aria-hidden="true" />
                      {t.shareTab.shareViaDevice}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {(canExport || canImport) && (
        <div className="settings-list-item">
          {renderRowHeader(
            'export',
            <FileSpreadsheet size={15} aria-hidden="true" />,
            t.shareTab.exportSection
          )}
          {openKey === 'export' && (
            <div className="settings-list-body">
              {canExport && plan.activities.length > 0 && (
                <div className="btn-row">
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    disabled={exporting}
                    onClick={() => void handleExportXlsx()}
                  >
                    <Download size={14} aria-hidden="true" />
                    Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    onClick={() => {
                      exportPlanToCsv(plan);
                      onToast(t.toast.exportedCsv);
                    }}
                  >
                    <Download size={14} aria-hidden="true" />
                    CSV
                  </button>
                </div>
              )}
              {canImport && (
                <>
                  <div className="btn-row">
                    <button
                      type="button"
                      className="secondary-btn compact-btn"
                      onClick={() => {
                        void downloadTemplateXlsx();
                        onToast(t.shareTab.templateDownloaded);
                      }}
                    >
                      <FileDown size={14} aria-hidden="true" />
                      {t.shareTab.downloadTemplateXlsx}
                    </button>
                    <button
                      type="button"
                      className="secondary-btn compact-btn"
                      onClick={() => {
                        downloadTemplateCsv();
                        onToast(t.shareTab.templateDownloaded);
                      }}
                    >
                      <FileDown size={14} aria-hidden="true" />
                      {t.shareTab.downloadTemplateCsv}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="primary-btn compact-btn"
                    style={{ width: '100%' }}
                    onClick={onImportClick}
                  >
                    <Upload size={14} aria-hidden="true" />
                    {t.shareTab.importXlsx}
                  </button>
                  <p className="field-hint" style={{ margin: 0, textAlign: 'center' }}>
                    {t.shareTab.importDesc}
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      )}

      <div className="settings-list-item">
        {renderRowHeader(
          'appearance',
          theme === 'dark' ? <Moon size={15} aria-hidden="true" /> : <Sun size={15} aria-hidden="true" />,
          t.settingsTab.appearanceTitle,
          `${theme === 'dark' ? t.settingsTab.darkMode : t.settingsTab.lightMode} · ${lang.toUpperCase()}`
        )}
        {openKey === 'appearance' && (
          <div className="settings-list-body">
            <div className="field-inline">
              <span className="field-label">{t.shareTab.themeLabel}</span>
              <div className="segmented segmented-2" style={{ width: 170 }}>
                <button
                  type="button"
                  className={`seg-btn ${theme === 'light' ? 'active' : ''}`}
                  onClick={() => onThemeChange('light')}
                >
                  <Sun size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
                  {t.settingsTab.lightMode}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${theme === 'dark' ? 'active' : ''}`}
                  onClick={() => onThemeChange('dark')}
                >
                  <Moon size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
                  {t.settingsTab.darkMode}
                </button>
              </div>
            </div>
            <div className="field-inline">
              <span className="field-label">{t.shareTab.languageLabel}</span>
              <div className="segmented segmented-2" style={{ width: 170 }}>
                <button
                  type="button"
                  className={`seg-btn ${lang === 'en' ? 'active' : ''}`}
                  onClick={() => onLanguageChange('en')}
                >
                  EN
                </button>
                <button
                  type="button"
                  className={`seg-btn ${lang === 'om' ? 'active' : ''}`}
                  onClick={() => onLanguageChange('om')}
                >
                  OM
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="settings-list-item">
        {renderRowHeader(
          'account',
          <User size={15} aria-hidden="true" />,
          t.settingsTab.accountTitle,
          t.roles[activePlan.role]
        )}
        {openKey === 'account' && (
          <div className="settings-list-body">
            <div className="field-inline">
              <span className="field-hint">
                {fullName}
                {user.username ? ` (@${user.username})` : ''}
              </span>
              <span className={`role-pill role-pill-${activePlan.role}`}>
                <Shield size={11} aria-hidden="true" />
                {t.roles[activePlan.role]}
              </span>
            </div>
            <div className="btn-row">
              {canReset && (
                <button type="button" className="danger-btn compact-btn" onClick={onResetPlan}>
                  <RotateCcw size={14} aria-hidden="true" />
                  {t.shareTab.resetButton}
                </button>
              )}
              <button
                type="button"
                className="secondary-btn compact-btn"
                style={!canReset ? { gridColumn: '1 / -1' } : undefined}
                onClick={onLogout}
              >
                <LogOut size={14} aria-hidden="true" />
                {t.auth.signOut}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
