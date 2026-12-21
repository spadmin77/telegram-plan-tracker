import { Check, Lock, LogOut, Shield, X } from 'lucide-react';
import { getUserInitials } from '../lib/format';
import { ALL_PERMISSIONS, type AuthUser, type PlanSummary } from '../types';
import type { Strings } from '../lib/i18n';

interface Props {
  user: AuthUser;
  activePlan: PlanSummary | null;
  t: Strings;
  onLogout: () => void;
  onClose: () => void;
}

export function AccountSheet({ user, activePlan, t, onLogout, onClose }: Props) {
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');
  const initials = getUserInitials(user.firstName, user.lastName);
  const role = activePlan?.role ?? 'member';
  const isPrivileged = role === 'owner' || role === 'admin';
  const effectivePermissions = activePlan?.effectivePermissions ?? [];
  const permSet = new Set(effectivePermissions);

  const creatorBadge = user.isSuperadmin
    ? { label: t.auth.superadminBadge, cls: 'role-pill-owner' }
    : user.creatorStatus === 'approved'
      ? { label: t.auth.creatorApproved, cls: 'badge badge-accent' }
      : user.creatorStatus === 'pending'
        ? { label: t.auth.creatorPending, cls: 'badge badge-tbd' }
        : user.creatorStatus === 'revoked'
          ? { label: t.auth.creatorRevoked, cls: 'badge badge-blocked' }
          : null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="account-sheet-title" className="sheet-title">
            {t.auth.accountTitle}
          </h2>
          <button type="button" className="sheet-close" aria-label={t.close} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body" style={{ gap: 10 }}>
          <div className="account-profile">
            {user.photoUrl ? (
              <img src={user.photoUrl} alt={fullName} className="account-avatar-img" />
            ) : (
              <div className="account-avatar">{initials}</div>
            )}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="account-name">{fullName}</div>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 4 }}>
                {activePlan && (
                  <span className={`role-pill role-pill-${role}`}>
                    <Shield size={11} aria-hidden="true" />
                    {t.roles[role]}
                  </span>
                )}
                {creatorBadge && <span className={creatorBadge.cls}>{creatorBadge.label}</span>}
                {user.username && <span className="field-hint">@{user.username}</span>}
              </div>
              {activePlan && (
                <div className="field-hint" style={{ marginTop: 3 }}>
                  {activePlan.teamName} · {activePlan.yearLabel}
                </div>
              )}
            </div>
          </div>

          {activePlan &&
            (isPrivileged ? (
              <div className="account-all-access">
                <Check size={15} aria-hidden="true" />
                <span>{t.auth.allFeaturesEnabled}</span>
              </div>
            ) : (
              <div className="field">
                <span className="field-label tabular">
                  {t.auth.accessSummary} ({effectivePermissions.length}/{ALL_PERMISSIONS.length})
                </span>
                <div className="perm-chip-grid">
                  {ALL_PERMISSIONS.map((perm) => {
                    const enabled = permSet.has(perm);
                    return (
                      <span
                        key={perm}
                        className={`perm-chip ${enabled ? 'enabled' : 'locked'}`}
                      >
                        {enabled ? (
                          <Check size={12} aria-hidden="true" />
                        ) : (
                          <Lock size={12} aria-hidden="true" />
                        )}
                        {t.permissions[perm]}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
        </div>

        <div className="sheet-footer">
          <button type="button" className="secondary-btn compact-btn" onClick={onClose}>
            {t.close}
          </button>
          <button
            type="button"
            className="danger-btn compact-btn"
            style={{ flex: 1 }}
            onClick={onLogout}
          >
            <LogOut size={15} aria-hidden="true" />
            {t.auth.signOut}
          </button>
        </div>
      </div>
    </div>
  );
}
