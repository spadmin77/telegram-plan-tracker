import { useState } from 'react';
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  RotateCcw,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { getUserInitials } from '../lib/format';
import {
  ADMIN_ONLY_PERMISSIONS,
  ALL_PERMISSIONS,
  USER_CONFIGURABLE_PERMISSIONS,
  type ApprovalStatus,
  type AuthUser,
  type PermissionKey,
  type UserRole,
  type WorkspaceMode,
} from '../types';

const ADMIN_ONLY_SET = new Set<PermissionKey>(ADMIN_ONLY_PERMISSIONS);
import type { Strings } from '../lib/i18n';

const VIEW_ONLY_PRESET: PermissionKey[] = [
  'view_overview',
  'view_activities',
  'view_budget',
  'share_summary',
];

interface Props {
  currentUser: AuthUser;
  users: AuthUser[];
  defaultUserPermissions: PermissionKey[];
  requireApproval: boolean;
  t: Strings;
  loading: boolean;
  onToggleRequireApproval: (next: boolean) => Promise<void>;
  onUpdateDefaultPermissions: (permissions: PermissionKey[]) => Promise<void>;
  onUpdateUserRole: (telegramId: string, role: UserRole) => Promise<void>;
  onUpdateUserApproval: (
    telegramId: string,
    status: ApprovalStatus,
    workspaceMode?: WorkspaceMode
  ) => Promise<void>;
  onUpdateUserPermissions: (
    telegramId: string,
    permissions: PermissionKey[] | null
  ) => Promise<void>;
}

export function AdminTab({
  currentUser,
  users,
  defaultUserPermissions,
  requireApproval,
  t,
  loading,
  onToggleRequireApproval,
  onUpdateDefaultPermissions,
  onUpdateUserRole,
  onUpdateUserApproval,
  onUpdateUserPermissions,
}: Props) {
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const isSuperadmin = currentUser.role === 'superadmin';
  const defaultSet = new Set(defaultUserPermissions);
  const pendingUsers = users.filter((u) => u.approvalStatus === 'pending');

  const runBusy = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  const toggleDefaultPermission = (perm: PermissionKey) => {
    const next = defaultSet.has(perm)
      ? defaultUserPermissions.filter((p) => p !== perm)
      : [...defaultUserPermissions, perm];
    void runBusy(`def-${perm}`, () => onUpdateDefaultPermissions(next));
  };

  const toggleUserPermission = (user: AuthUser, perm: PermissionKey) => {
    const base = user.customPermissions ?? defaultUserPermissions;
    const baseSet = new Set(base);
    const next = baseSet.has(perm) ? base.filter((p) => p !== perm) : [...base, perm];
    void runBusy(`u-${user.telegramId}-${perm}`, () =>
      onUpdateUserPermissions(user.telegramId, next)
    );
  };

  const statusBadge = (status: ApprovalStatus) => {
    if (status === 'pending') {
      return (
        <span className="badge badge-tbd">
          <Clock size={11} aria-hidden="true" />
          {t.adminTab.pendingBadge}
        </span>
      );
    }
    if (status === 'blocked') {
      return (
        <span className="badge badge-blocked">
          <Ban size={11} aria-hidden="true" />
          {t.adminTab.blockedBadge}
        </span>
      );
    }
    return null;
  };

  return (
    <>
      {pendingUsers.length > 0 && (
        <section className="card compact-card pending-queue-card">
          <div className="card-header" style={{ marginBottom: 8 }}>
            <h2 className="card-title">{t.adminTab.pendingSection}</h2>
            <span className="badge badge-tbd tabular">{pendingUsers.length}</span>
          </div>
          <div className="user-list">
            {pendingUsers.map((u) => {
              const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ');
              return (
                <div key={u.telegramId} className="pending-item">
                  <div style={{ minWidth: 0 }}>
                    <div className="user-name">{fullName}</div>
                    <div className="user-meta tabular">
                      {u.username ? `@${u.username} · ` : ''}ID {u.telegramId}
                    </div>
                  </div>
                  <div className="approval-btn-row">
                    <button
                      type="button"
                      className="approval-btn approve"
                      disabled={busyKey !== null}
                      onClick={() =>
                        void runBusy(`app-own-${u.telegramId}`, () =>
                          onUpdateUserApproval(u.telegramId, 'approved', 'own')
                        )
                      }
                    >
                      <UserCheck size={13} aria-hidden="true" />
                      {t.adminTab.approveOwn}
                    </button>
                    <button
                      type="button"
                      className="approval-btn shared"
                      disabled={busyKey !== null}
                      onClick={() =>
                        void runBusy(`app-sh-${u.telegramId}`, () =>
                          onUpdateUserApproval(u.telegramId, 'approved', 'shared')
                        )
                      }
                    >
                      <Users size={13} aria-hidden="true" />
                      {t.adminTab.approveShared}
                    </button>
                    <button
                      type="button"
                      className="approval-btn block"
                      disabled={busyKey !== null}
                      onClick={() =>
                        void runBusy(`blk-${u.telegramId}`, () =>
                          onUpdateUserApproval(u.telegramId, 'blocked')
                        )
                      }
                    >
                      <Ban size={13} aria-hidden="true" />
                      {t.adminTab.blockUser}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card compact-card">
        <div className="card-header" style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <ShieldCheck size={17} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
            <h2 className="card-title">{t.adminTab.title}</h2>
          </div>
          <span className="badge badge-accent tabular">
            {defaultUserPermissions.filter((p) => !ADMIN_ONLY_SET.has(p)).length}/
            {USER_CONFIGURABLE_PERMISSIONS.length}
          </span>
        </div>

        <label className="perm-toggle-row compact-perm-row" style={{ marginBottom: 8, paddingBottom: 10 }}>
          <span className="perm-toggle-label" style={{ fontWeight: 600 }}>
            {t.adminTab.requireApproval}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={requireApproval}
            aria-label={t.adminTab.requireApproval}
            disabled={busyKey !== null}
            className={`switch switch-sm ${requireApproval ? 'on' : ''}`}
            onClick={() =>
              void runBusy('req-app', () => onToggleRequireApproval(!requireApproval))
            }
          >
            <span className="switch-thumb" />
          </button>
        </label>

        <div className="preset-row" style={{ marginBottom: 10 }}>
          <button
            type="button"
            className="preset-btn primary"
            disabled={busyKey !== null}
            onClick={() =>
              void runBusy('def-all', () =>
                onUpdateDefaultPermissions([...USER_CONFIGURABLE_PERMISSIONS])
              )
            }
          >
            {t.adminTab.allowAll}
          </button>
          <button
            type="button"
            className="preset-btn"
            disabled={busyKey !== null}
            onClick={() =>
              void runBusy('def-view', () => onUpdateDefaultPermissions([...VIEW_ONLY_PRESET]))
            }
          >
            {t.adminTab.readOnly}
          </button>
          <button
            type="button"
            className="preset-btn"
            disabled={busyKey !== null}
            onClick={() => void runBusy('def-none', () => onUpdateDefaultPermissions([]))}
          >
            {t.adminTab.revokeAll}
          </button>
        </div>

        <div className="matrix-wrap">
          <table className="matrix-table">
            <thead>
              <tr>
                <th>{t.adminTab.featureCol}</th>
                <th className="center">{t.adminTab.userCol}</th>
                <th className="center">{t.adminTab.adminCol}</th>
                <th className="center">{t.adminTab.superCol}</th>
              </tr>
            </thead>
            <tbody>
              {ALL_PERMISSIONS.map((perm) => {
                const isAdminOnly = ADMIN_ONLY_SET.has(perm);
                const checked = !isAdminOnly && defaultSet.has(perm);
                return (
                  <tr key={perm}>
                    <td>
                      {t.permissions[perm]}
                      {isAdminOnly && (
                        <span className="matrix-admin-tag"> ({t.adminTab.adminOnlyTag})</span>
                      )}
                    </td>
                    <td className="center">
                      {isAdminOnly ? (
                        <span className="matrix-dash" aria-label={t.adminTab.adminOnlyTag}>
                          —
                        </span>
                      ) : (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          aria-label={`${t.roles.user} — ${t.permissions[perm]}`}
                          disabled={busyKey !== null}
                          className={`switch switch-sm ${checked ? 'on' : ''}`}
                          onClick={() => toggleDefaultPermission(perm)}
                        >
                          <span className="switch-thumb" />
                        </button>
                      )}
                    </td>
                    <td className="center">
                      <span className="matrix-check" aria-label={t.adminTab.allowAll}>
                        <Check size={14} aria-hidden="true" />
                      </span>
                    </td>
                    <td className="center">
                      <span className="matrix-check super" aria-label={t.adminTab.allowAll}>
                        <Check size={14} aria-hidden="true" />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card compact-card">
        <div className="card-header" style={{ marginBottom: 10 }}>
          <h2 className="card-title">{t.adminTab.usersTitle}</h2>
          <span className="badge badge-neutral tabular">{users.length}</span>
        </div>

        {loading && users.length === 0 ? (
          <div className="login-loading">
            <div className="spinner" aria-hidden="true" />
          </div>
        ) : users.length === 0 ? (
          <p className="field-hint">{t.adminTab.emptyUsers}</p>
        ) : (
          <div className="user-list">
            {users.map((u) => {
              const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ');
              const initials = getUserInitials(u.firstName, u.lastName);
              const isExpanded = expandedUserId === u.telegramId;
              const isSelf = u.telegramId === currentUser.telegramId;
              const isMember = u.role === 'user';
              const isOwnWs = isMember && u.workspaceMode === 'own';
              const hasCustom = Array.isArray(u.customPermissions);
              const effSet = new Set(u.effectivePermissions);

              return (
                <article key={u.telegramId} className="user-card">
                  <button
                    type="button"
                    className="user-card-head compact-user-head"
                    onClick={() =>
                      setExpandedUserId((prev) => (prev === u.telegramId ? null : u.telegramId))
                    }
                  >
                    <div className="user-avatar-sm">{initials}</div>
                    <div className="user-info">
                      <div className="user-name-row">
                        <span className="user-name">{fullName}</span>
                        {isSelf && <span className="badge badge-neutral">{t.adminTab.youBadge}</span>}
                      </div>
                      <div className="user-meta-row">
                        <span className={`role-pill role-pill-${u.role}`}>
                          <Shield size={11} aria-hidden="true" />
                          {t.roles[u.role]}
                        </span>
                        {statusBadge(u.approvalStatus)}
                        {isMember && u.approvalStatus === 'approved' && (
                          <span className="badge badge-neutral">
                            {isOwnWs ? t.adminTab.ownPlan : t.adminTab.sharedPlan}
                          </span>
                        )}
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp size={16} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
                    ) : (
                      <ChevronDown size={16} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="user-card-body">
                      <div className="field-inline">
                        <label htmlFor={`role-${u.telegramId}`} className="field-label">
                          {t.adminTab.roleLabel}
                        </label>
                        {isSuperadmin ? (
                          <select
                            id={`role-${u.telegramId}`}
                            className="field-select compact-select"
                            value={u.role}
                            disabled={busyKey !== null}
                            onChange={(e) =>
                              void runBusy(`role-${u.telegramId}`, () =>
                                onUpdateUserRole(u.telegramId, e.target.value as UserRole)
                              )
                            }
                          >
                            <option value="user">{t.roles.user}</option>
                            <option value="admin">{t.roles.admin}</option>
                            <option value="superadmin">{t.roles.superadmin}</option>
                          </select>
                        ) : (
                          <span className="field-hint">{t.adminTab.superadminOnlyRole}</span>
                        )}
                      </div>

                      {!isSelf && (
                        <div className="approval-btn-row">
                          <button
                            type="button"
                            className={`approval-btn approve ${u.approvalStatus === 'approved' && u.workspaceMode === 'own' ? 'active' : ''}`}
                            disabled={busyKey !== null}
                            onClick={() =>
                              void runBusy(`u-own-${u.telegramId}`, () =>
                                onUpdateUserApproval(u.telegramId, 'approved', 'own')
                              )
                            }
                          >
                            <UserCheck size={13} aria-hidden="true" />
                            {t.adminTab.approveOwn}
                          </button>
                          <button
                            type="button"
                            className={`approval-btn shared ${u.approvalStatus === 'approved' && u.workspaceMode === 'shared' ? 'active' : ''}`}
                            disabled={busyKey !== null}
                            onClick={() =>
                              void runBusy(`u-sh-${u.telegramId}`, () =>
                                onUpdateUserApproval(u.telegramId, 'approved', 'shared')
                              )
                            }
                          >
                            <Users size={13} aria-hidden="true" />
                            {t.adminTab.approveShared}
                          </button>
                          <button
                            type="button"
                            className={`approval-btn block ${u.approvalStatus === 'blocked' ? 'active' : ''}`}
                            disabled={busyKey !== null}
                            onClick={() =>
                              void runBusy(`u-blk-${u.telegramId}`, () =>
                                onUpdateUserApproval(u.telegramId, 'blocked')
                              )
                            }
                          >
                            <Ban size={13} aria-hidden="true" />
                            {t.adminTab.blockUser}
                          </button>
                        </div>
                      )}

                      {!isMember || isOwnWs ? (
                        <div className="account-all-access" style={{ padding: '8px 10px', fontSize: 12.5 }}>
                          <ShieldCheck size={15} aria-hidden="true" />
                          <span>
                            {isOwnWs ? t.adminTab.ownPlan : t.adminTab.fullAccessAuto}
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="preset-row" style={{ marginBottom: 4 }}>
                            <button
                              type="button"
                              className="preset-btn primary"
                              disabled={busyKey !== null}
                              onClick={() =>
                                void runBusy(`u-all-${u.telegramId}`, () =>
                                  onUpdateUserPermissions(u.telegramId, [
                                    ...USER_CONFIGURABLE_PERMISSIONS,
                                  ])
                                )
                              }
                            >
                              {t.adminTab.allowAll}
                            </button>
                            <button
                              type="button"
                              className="preset-btn"
                              disabled={busyKey !== null}
                              onClick={() =>
                                void runBusy(`u-view-${u.telegramId}`, () =>
                                  onUpdateUserPermissions(u.telegramId, [...VIEW_ONLY_PRESET])
                                )
                              }
                            >
                              {t.adminTab.readOnly}
                            </button>
                            {hasCustom && (
                              <button
                                type="button"
                                className="preset-btn"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void runBusy(`u-def-${u.telegramId}`, () =>
                                    onUpdateUserPermissions(u.telegramId, null)
                                  )
                                }
                              >
                                <RotateCcw size={12} aria-hidden="true" />
                                {t.adminTab.resetToDefaults}
                              </button>
                            )}
                          </div>

                          <div className="perm-toggle-list">
                            {USER_CONFIGURABLE_PERMISSIONS.map((perm) => {
                              const checked = effSet.has(perm);
                              return (
                                <label key={perm} className="perm-toggle-row compact-perm-row">
                                  <span className="perm-toggle-label">{t.permissions[perm]}</span>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={checked}
                                    aria-label={`${fullName} — ${t.permissions[perm]}`}
                                    disabled={busyKey !== null}
                                    className={`switch switch-sm ${checked ? 'on' : ''}`}
                                    onClick={() => toggleUserPermission(u, perm)}
                                  >
                                    <span className="switch-thumb" />
                                  </button>
                                </label>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
