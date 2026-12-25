import { useState } from 'react';
import {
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
import type { AuthUser, Language, PlanDocument, PlanSummary } from '../types';
import type { Strings } from '../lib/i18n';
import { buildTelegramSummaryText } from '../lib/format';
import {
  downloadTemplateCsv,
  downloadTemplateXlsx,
  exportPlanToCsv,
  exportPlanToXlsx,
} from '../lib/excel';
import { isRunningInTelegram } from '../lib/telegram';

type SettingRowKey = 'plan' | 'invite' | 'share' | 'export' | 'appearance' | 'account';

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
