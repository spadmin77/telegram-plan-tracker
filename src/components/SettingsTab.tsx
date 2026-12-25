import { useState } from 'react';
import {
  Copy,
  KeyRound,
  Link2,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Settings2,
  Shield,
  Sun,
} from 'lucide-react';
import type { AuthUser, Language, PlanSummary } from '../types';
import type { Strings } from '../lib/i18n';

interface Props {
  user: AuthUser;
  activePlan: PlanSummary;
  isPlanAdmin: boolean;
  isSubPlan: boolean;
  allowSubPlans: boolean;
  inviteCode: string;
  inviteLink: string;
  addToGroupLink: string;
  linkedChatTitle: string;
  linkedChatType: string;
  canReset: boolean;
  lang: Language;
  theme: 'light' | 'dark';
  t: Strings;
  onLanguageChange: (lang: Language) => void;
  onThemeChange: (theme: 'light' | 'dark') => void;
  onEditMeta: () => void;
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
  isPlanAdmin,
  isSubPlan,
  allowSubPlans,
  inviteCode,
  inviteLink,
  addToGroupLink,
  linkedChatTitle,
  linkedChatType,
  canReset,
  lang,
  theme,
  t,
  onLanguageChange,
  onThemeChange,
  onEditMeta,
  onRotateInvite,
  onToggleAllowSubPlans,
  onPostToGroup,
  onUnlinkGroup,
  onResetPlan,
  onLogout,
  onToast,
}: Props) {
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const runBusy = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  const copyText = async (value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      onToast(t.adminTab.inviteCopied);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      onToast(t.adminTab.inviteCopied);
    }
  };

  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');

  return (
    <>
      {isPlanAdmin && (
        <section className="card compact-card">
          <div className="card-header" style={{ marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Settings2 size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
              <h2 className="card-title">{t.planMeta.editTitle}</h2>
            </div>
          </div>
          <div className="field-hint" style={{ marginBottom: 8 }}>
            {activePlan.teamName}
            {activePlan.organization ? ` · ${activePlan.organization}` : ''} · {activePlan.yearLabel} ·{' '}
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
            <label
              className="perm-toggle-row compact-perm-row"
              style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)', borderBottom: 0 }}
            >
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
        </section>
      )}

      {isPlanAdmin && inviteCode && (
        <section className="card compact-card">
          <div className="card-header" style={{ marginBottom: 7 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <KeyRound size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
              <h2 className="card-title">{t.adminTab.inviteTitle}</h2>
            </div>
            <span className="invite-code-pill tabular">{inviteCode}</span>
          </div>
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

          <div className="invite-group-box">
            {linkedChatTitle ? (
              <>
                <div className="invite-group-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="field-hint" style={{ fontSize: 10.5 }}>
                      {t.adminTab.linkedGroupLabel} ({linkedChatType || 'group'})
                    </div>
                    <div className="switcher-name" style={{ fontSize: 12.5 }}>{linkedChatTitle}</div>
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
                <p className="field-hint" style={{ margin: '6px 0 0' }}>
                  {t.adminTab.autoApproveHint}
                </p>
              </>
            ) : (
              <>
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
                <p className="field-hint" style={{ margin: '6px 0 0' }}>
                  {t.adminTab.autoApproveHint}
                </p>
              </>
            )}
          </div>
        </section>
      )}

      <section className="card compact-card">
        <div className="card-header" style={{ marginBottom: 8 }}>
          <h2 className="card-title">{t.settingsTab.appearanceTitle}</h2>
        </div>
        <div className="field" style={{ gap: 8 }}>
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
      </section>

      <section className="card compact-card">
        <div className="card-header" style={{ marginBottom: 7 }}>
          <h2 className="card-title">{t.settingsTab.accountTitle}</h2>
          <span className={`role-pill role-pill-${activePlan.role}`}>
            <Shield size={11} aria-hidden="true" />
            {t.roles[activePlan.role]}
          </span>
        </div>
        <div className="field-hint" style={{ marginBottom: 9 }}>
          {fullName}
          {user.username ? ` (@${user.username})` : ''}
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
      </section>
    </>
  );
}
