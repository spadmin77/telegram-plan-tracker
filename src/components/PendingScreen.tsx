import { Clock, LogOut, Moon, RefreshCw, Send, ShieldAlert, Sun } from 'lucide-react';
import type { AuthUser, Language } from '../types';
import type { Strings } from '../lib/i18n';

interface Props {
  user: AuthUser;
  lang: Language;
  theme: 'light' | 'dark';
  t: Strings;
  checking: boolean;
  notifying: boolean;
  notice: string | null;
  onLanguageChange: (lang: Language) => void;
  onToggleTheme: () => void;
  onCheckStatus: () => void;
  onNotifyAdmin: () => void;
  onLogout: () => void;
}

export function PendingScreen({
  user,
  lang,
  theme,
  t,
  checking,
  notifying,
  notice,
  onLanguageChange,
  onToggleTheme,
  onCheckStatus,
  onNotifyAdmin,
  onLogout,
}: Props) {
  const isBlocked = user.approvalStatus === 'blocked';
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');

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
            <div className="header-sub">{t.appSubtitle}</div>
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

      <main className="login-main">
        <section className="card compact-card status-card">
          <div className={`status-icon ${isBlocked ? 'blocked' : 'pending'}`}>
            {isBlocked ? (
              <ShieldAlert size={28} aria-hidden="true" />
            ) : (
              <Clock size={28} aria-hidden="true" />
            )}
          </div>
          <h1 className="status-title">
            {isBlocked ? t.auth.blockedTitle : t.auth.pendingTitle}
          </h1>
          <p className="status-desc">
            {isBlocked ? t.auth.blockedDesc : t.auth.pendingDesc}
          </p>

          <div className="status-meta">
            <div>
              <strong>{fullName}</strong>
              {user.username ? ` (@${user.username})` : ''}
            </div>
            <div className="tabular">
              {t.auth.telegramIdLabel}: {user.telegramId}
            </div>
          </div>

          {notice && (
            <div className="field-hint" role="status" style={{ color: 'var(--success-text)', fontWeight: 600 }}>
              {notice}
            </div>
          )}

          <div className="btn-stack" style={{ width: '100%' }}>
            {!isBlocked && (
              <div className="btn-row">
                <button
                  type="button"
                  className="primary-btn compact-btn"
                  disabled={checking}
                  onClick={onCheckStatus}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  {t.auth.checkStatus}
                </button>
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  disabled={notifying}
                  onClick={onNotifyAdmin}
                >
                  <Send size={15} aria-hidden="true" />
                  {t.auth.notifyAdmin}
                </button>
              </div>
            )}

            <button
              type="button"
              className="secondary-btn compact-btn"
              style={{ width: '100%' }}
              onClick={onLogout}
            >
              <LogOut size={15} aria-hidden="true" />
              {t.auth.signOut}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
