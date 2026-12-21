import { useState } from 'react';
import {
  Ban,
  Clock,
  KeyRound,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { AuthUser, JoinRequestItem, Language } from '../types';
import type { Strings } from '../lib/i18n';

interface Props {
  user: AuthUser;
  joinRequests: JoinRequestItem[];
  initialInviteCode?: string;
  lang: Language;
  theme: 'light' | 'dark';
  t: Strings;
  checking: boolean;
  requestingCreator: boolean;
  joining: boolean;
  notice: string | null;
  error: string | null;
  onLanguageChange: (lang: Language) => void;
  onToggleTheme: () => void;
  onJoinByCode: (code: string) => Promise<boolean>;
  onRequestCreator: () => Promise<void>;
  onOpenCreatePlan: () => void;
  onCheckStatus: () => void;
  onLogout: () => void;
}

export function GetStartedScreen({
  user,
  joinRequests,
  initialInviteCode = '',
  lang,
  theme,
  t,
  checking,
  requestingCreator,
  joining,
  notice,
  error,
  onLanguageChange,
  onToggleTheme,
  onJoinByCode,
  onRequestCreator,
  onOpenCreatePlan,
  onCheckStatus,
  onLogout,
}: Props) {
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');
  const canCreate = user.isSuperadmin || user.creatorStatus === 'approved';

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inviteCode.trim();
    if (!cleaned) return;
    const ok = await onJoinByCode(cleaned);
    if (ok) setInviteCode('');
  };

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
            <div className="header-title">Plan Tracker</div>
            <div className="header-sub">{fullName}</div>
          </div>
        </div>

        <div className="header-actions">
          <div className="lang-toggle" role="group" aria-label={t.shareTab.languageLabel}>
            <button
              type="button"
              className={`lang-btn ${lang === 'om' ? 'active' : ''}`}
              onClick={() => onLanguageChange('om')}
            >
              OM
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => onLanguageChange('en')}
            >
              EN
            </button>
          </div>
          <button
            type="button"
            className="icon-btn-header"
            aria-label={t.shareTab.themeLabel}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </button>
        </div>
      </header>

      <main className="hub-main">
        <section className="hero-card login-hero">
          <div className="hero-eyebrow">
            <span>{t.appSubtitle}</span>
            {user.isSuperadmin && <span className="tabular">{t.auth.superadminBadge}</span>}
          </div>
          <h1 className="login-heading">{t.hub.title}</h1>
          <p className="login-sub">{t.hub.subtitle}</p>
        </section>

        {notice && (
          <div className="hub-banner success" role="status">
            {notice}
          </div>
        )}
        {error && (
          <div className="hub-banner error" role="alert">
            {error}
          </div>
        )}

        <section className="card compact-card">
          <div className="card-header" style={{ marginBottom: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <KeyRound size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
              <h2 className="card-title">{t.hub.joinTitle}</h2>
            </div>
          </div>
          <p className="field-hint" style={{ margin: '0 0 8px' }}>
            {t.hub.joinDesc}
          </p>
          <form className="invite-form-row" onSubmit={(e) => void handleJoinSubmit(e)}>
            <input
              type="text"
              className="field-input invite-input tabular"
              placeholder={t.hub.invitePlaceholder}
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={12}
            />
            <button
              type="submit"
              className="primary-btn compact-btn"
              disabled={joining || inviteCode.replace(/[^A-Za-z0-9]/g, '').length < 8}
            >
              {joining ? t.hub.joining : t.hub.joinBtn}
            </button>
          </form>
        </section>

        <section className="card compact-card">
          <div className="card-header" style={{ marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              {user.creatorStatus === 'revoked' ? (
                <Ban size={15} style={{ color: 'var(--danger)', flexShrink: 0 }} aria-hidden="true" />
              ) : user.creatorStatus === 'pending' ? (
                <Clock size={15} style={{ color: 'var(--gold-text)', flexShrink: 0 }} aria-hidden="true" />
              ) : (
                <ShieldCheck size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
              )}
              <h2 className="card-title">
                {canCreate
                  ? t.hub.ownTitle
                  : user.creatorStatus === 'pending'
                    ? t.hub.creatorPendingTitle
                    : user.creatorStatus === 'revoked'
                      ? t.hub.creatorRevokedTitle
                      : t.hub.ownTitle}
              </h2>
            </div>
            {user.creatorStatus === 'pending' && (
              <span className="badge badge-tbd">{t.adminTab.pendingBadge}</span>
            )}
            {user.creatorStatus === 'revoked' && (
              <span className="badge badge-blocked">{t.adminTab.creatorRevokedBadge}</span>
            )}
          </div>

          {canCreate ? (
            <>
              <p className="field-hint" style={{ margin: '0 0 9px' }}>
                {t.hub.createPlanSubtitle}
              </p>
              <button
                type="button"
                className="primary-btn compact-btn"
                style={{ width: '100%' }}
                onClick={onOpenCreatePlan}
              >
                <Plus size={15} aria-hidden="true" />
                {t.hub.createPlanBtn}
              </button>
            </>
          ) : user.creatorStatus === 'pending' ? (
            <>
              <p className="field-hint" style={{ margin: '0 0 9px' }}>
                {t.hub.creatorPendingDesc}
              </p>
              <div className="btn-row">
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  disabled={checking}
                  onClick={onCheckStatus}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {t.auth.checkStatus}
                </button>
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  disabled={requestingCreator}
                  onClick={() => void onRequestCreator()}
                >
                  <Send size={14} aria-hidden="true" />
                  {t.hub.pingOwner}
                </button>
              </div>
            </>
          ) : user.creatorStatus === 'revoked' ? (
            <p className="field-hint" style={{ margin: 0 }}>
              {t.hub.creatorRevokedDesc}
            </p>
          ) : (
            <>
              <p className="field-hint" style={{ margin: '0 0 9px' }}>
                {t.hub.requestCreatorDesc}
              </p>
              <button
                type="button"
                className="secondary-btn compact-btn"
                style={{ width: '100%' }}
                disabled={requestingCreator}
                onClick={() => void onRequestCreator()}
              >
                <Send size={14} aria-hidden="true" />
                {t.hub.requestCreatorBtn}
              </button>
            </>
          )}
        </section>

        {joinRequests.length > 0 && (
          <section className="card compact-card">
            <div className="card-header" style={{ marginBottom: 6 }}>
              <h2 className="card-title">{t.hub.requestsTitle}</h2>
              <span className="badge badge-neutral tabular">{joinRequests.length}</span>
            </div>
            <div className="hub-req-list">
              {joinRequests.map((req) => (
                <div key={req.planId} className="hub-req-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="hub-req-title">{req.teamName}</div>
                    <div className="field-hint">
                      {[req.organization, req.yearLabel].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <span
                    className={`badge ${req.status === 'blocked' ? 'badge-blocked' : 'badge-tbd'}`}
                  >
                    {req.status === 'blocked' ? t.adminTab.blockedBadge : t.adminTab.pendingBadge}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="btn-row" style={{ marginTop: 2 }}>
          <button
            type="button"
            className="secondary-btn compact-btn"
            disabled={checking}
            onClick={onCheckStatus}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t.auth.checkStatus}
          </button>
          <button type="button" className="secondary-btn compact-btn" onClick={onLogout}>
            <LogOut size={14} aria-hidden="true" />
            {t.auth.signOut}
          </button>
        </div>
      </main>
    </div>
  );
}
