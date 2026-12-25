import { useEffect, useRef } from 'react';
import { AlertCircle, Moon, RefreshCw, Shield, Sun, User, UserCheck } from 'lucide-react';
import type { AuthConfig, Language, TelegramWidgetUser } from '../types';
import type { Strings } from '../lib/i18n';
import { isRunningInTelegram, getTelegramWebApp } from '../lib/telegram';

interface Props {
  config: AuthConfig | null;
  loading: boolean;
  signingIn: boolean;
  returningUser?: boolean;
  error: string | null;
  lang: Language;
  theme: 'light' | 'dark';
  t: Strings;
  onLanguageChange: (lang: Language) => void;
  onToggleTheme: () => void;
  onWidgetAuth: (data: TelegramWidgetUser) => void;
  onDevLogin: (role: 'superadmin' | 'creator' | 'guest') => void;
  onRetry: () => void;
}

declare global {
  interface Window {
    __berTelegramAuth?: (user: TelegramWidgetUser) => void;
  }
}

export function LoginScreen({
  config,
  loading,
  signingIn,
  returningUser = false,
  error,
  lang,
  theme,
  t,
  onLanguageChange,
  onToggleTheme,
  onWidgetAuth,
  onDevLogin,
  onRetry,
}: Props) {
  const widgetRef = useRef<HTMLDivElement>(null);
  const inTelegram = isRunningInTelegram();

  useEffect(() => {
    if (inTelegram || !config?.telegramLoginEnabled || !config.botUsername || !widgetRef.current) return;

    window.__berTelegramAuth = (user: TelegramWidgetUser) => {
      onWidgetAuth(user);
    };

    const container = widgetRef.current;
    container.innerHTML = '';

    const script = document.createElement('script');
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.async = true;
    script.setAttribute('data-telegram-login', config.botUsername);
    script.setAttribute('data-size', 'large');
    script.setAttribute('data-radius', '12');
    script.setAttribute('data-userpic', 'true');
    script.setAttribute('data-request-access', 'write');
    script.setAttribute('data-onauth', '__berTelegramAuth(user)');
    container.appendChild(script);

    return () => {
      container.innerHTML = '';
      delete window.__berTelegramAuth;
    };
  }, [inTelegram, config?.telegramLoginEnabled, config?.botUsername, onWidgetAuth]);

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
        {!returningUser && (
          <section className="hero-card login-hero">
            <div className="hero-eyebrow">
              <span>{t.appSubtitle}</span>
            </div>
            <h1 className="login-heading">{t.auth.loginTitle}</h1>
            <p className="login-sub">{t.auth.loginSubtitle}</p>
          </section>
        )}

        {error && (
          <section className="card login-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{error}</div>
            </div>
            <button type="button" className="secondary-btn" style={{ height: 34, padding: '0 11px', fontSize: 12.5 }} onClick={onRetry}>
              <RefreshCw size={14} aria-hidden="true" />
              {t.auth.retry}
            </button>
          </section>
        )}

        <section className="card login-card">
          {loading || signingIn ? (
            <div className="login-loading">
              <div className="spinner" aria-hidden="true" />
              <span>{signingIn ? t.auth.signingIn : t.auth.verifying}</span>
            </div>
          ) : inTelegram ? (
            <div className="login-widget-area">
              <p className="field-hint" style={{ textAlign: 'center', margin: 0 }}>
                {t.auth.telegramHint}
              </p>
              {config?.botUsername && (
                <button
                  type="button"
                  className="primary-btn compact-btn"
                  style={{ width: '100%' }}
                  onClick={() => {
                    const url = `https://t.me/${config.botUsername}?startapp=open`;
                    const tg = getTelegramWebApp();
                    if (tg?.openTelegramLink) {
                      tg.openTelegramLink(url);
                    } else {
                      window.location.href = url;
                    }
                  }}
                >
                  Open in @{config.botUsername}
                </button>
              )}
              <button
                type="button"
                className="secondary-btn compact-btn"
                style={{ width: '100%' }}
                onClick={onRetry}
              >
                <RefreshCw size={15} aria-hidden="true" />
                {t.auth.retry}
              </button>
            </div>
          ) : config?.telegramLoginEnabled ? (
            <div className="login-widget-area">
              <div ref={widgetRef} className="telegram-widget-slot" />
              <p className="field-hint" style={{ textAlign: 'center', margin: 0 }}>
                {t.auth.telegramHint}
              </p>
            </div>
          ) : (
            <div className="login-notice">
              <div className="login-notice-title">{t.auth.telegramNotConfiguredTitle}</div>
              <p className="field-hint" style={{ margin: 0 }}>
                {t.auth.telegramNotConfiguredDesc}
              </p>
              <p className="field-hint" style={{ margin: '6px 0 0' }}>
                {t.auth.telegramHint}
              </p>
            </div>
          )}
        </section>

        {config?.devLoginEnabled && !loading && (
          <section className="card dev-login-card">
            <div className="dev-badge">{t.auth.devModeTitle}</div>
            <p className="field-hint" style={{ margin: '4px 0 12px' }}>
              {t.auth.devModeDesc}
            </p>
            <div className="btn-stack">
              <button
                type="button"
                className="role-login-btn role-superadmin"
                disabled={signingIn}
                onClick={() => onDevLogin('superadmin')}
              >
                <Shield size={16} aria-hidden="true" />
                <span>{t.auth.devSignInAs(t.auth.devOwner)}</span>
              </button>
              <button
                type="button"
                className="role-login-btn role-admin"
                disabled={signingIn}
                onClick={() => onDevLogin('creator')}
              >
                <UserCheck size={16} aria-hidden="true" />
                <span>{t.auth.devSignInAs(t.auth.devCreator)}</span>
              </button>
              <button
                type="button"
                className="role-login-btn role-user"
                disabled={signingIn}
                onClick={() => onDevLogin('guest')}
              >
                <User size={16} aria-hidden="true" />
                <span>{t.auth.devSignInAs(t.auth.devUser)}</span>
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
