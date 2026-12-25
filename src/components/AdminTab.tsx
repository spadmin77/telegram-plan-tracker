import { useState } from 'react';
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  KeyRound,
  Link2,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { getUserInitials } from '../lib/format';
import {
  ADMIN_ONLY_PERMISSIONS,
  ALL_PERMISSIONS,
  USER_CONFIGURABLE_PERMISSIONS,
  type AuthUser,
  type CreatorStatus,
  type MemberStatus,
  type PermissionKey,
  type PlanMember,
  type PlanRole,
} from '../types';
import type { Strings } from '../lib/i18n';

const ADMIN_ONLY_SET = new Set<PermissionKey>(ADMIN_ONLY_PERMISSIONS);

const VIEW_ONLY_PRESET: PermissionKey[] = [
  'view_overview',
  'view_activities',
  'view_budget',
  'share_summary',
];

interface Props {
  currentUser: AuthUser;
  activePlanRole: PlanRole;
  isSubPlan: boolean;
  allowSubPlans: boolean;
  inviteCode: string;
  inviteLink: string;
  addToGroupLink: string;
  linkedChatTitle: string;
  linkedChatType: string;
  members: PlanMember[];
  defaultMemberPermissions: PermissionKey[];
  platformCreators: AuthUser[];
  t: Strings;
  loading: boolean;
  onRotateInvite: () => Promise<void>;
  onToggleAllowSubPlans: (next: boolean) => Promise<void>;
  onPostToGroup: () => Promise<void>;
  onUnlinkGroup: () => Promise<void>;
  onUpdateDefaultPermissions: (permissions: PermissionKey[]) => Promise<void>;
  onUpdateMemberRole: (telegramId: string, role: 'member' | 'admin') => Promise<void>;
  onUpdateMemberStatus: (telegramId: string, status: MemberStatus) => Promise<void>;
  onUpdateMemberPermissions: (
    telegramId: string,
    permissions: PermissionKey[] | null
  ) => Promise<void>;
  onSetCreatorStatus: (telegramId: string, status: 'approved' | 'revoked') => Promise<void>;
  onToast: (message: string) => void;
}

export function AdminTab({
  currentUser,
  activePlanRole,
  isSubPlan,
  allowSubPlans,
  inviteCode,
  inviteLink,
  addToGroupLink,
  linkedChatTitle,
  linkedChatType,
  members,
  defaultMemberPermissions,
  platformCreators,
  t,
  loading,
  onRotateInvite,
  onToggleAllowSubPlans,
  onPostToGroup,
  onUnlinkGroup,
  onUpdateDefaultPermissions,
  onUpdateMemberRole,
  onUpdateMemberStatus,
  onUpdateMemberPermissions,
  onSetCreatorStatus,
  onToast,
}: Props) {
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const isPlanOwner = activePlanRole === 'owner';
  const defaultSet = new Set(defaultMemberPermissions);
  const pendingMembers = members.filter((m) => m.status === 'pending');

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

  const toggleDefaultPermission = (perm: PermissionKey) => {
    const next = defaultSet.has(perm)
      ? defaultMemberPermissions.filter((p) => p !== perm)
      : [...defaultMemberPermissions, perm];
    void runBusy(`def-${perm}`, () => onUpdateDefaultPermissions(next));
  };

  const toggleMemberPermission = (member: PlanMember, perm: PermissionKey) => {
    const base = member.customPermissions ?? defaultMemberPermissions;
    const baseSet = new Set(base);
    const next = baseSet.has(perm) ? base.filter((p) => p !== perm) : [...base, perm];
    void runBusy(`m-${member.telegramId}-${perm}`, () =>
      onUpdateMemberPermissions(member.telegramId, next)
    );
  };

  const statusBadge = (status: MemberStatus) => {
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

  const creatorBadge = (status: CreatorStatus, isSuper: boolean) => {
    if (isSuper) {
      return <span className="role-pill role-pill-owner">{t.adminTab.appOwnerBadge}</span>;
    }
    if (status === 'pending') {
      return <span className="badge badge-tbd">{t.adminTab.creatorPendingBadge}</span>;
    }
    if (status === 'approved') {
      return <span className="badge badge-accent">{t.adminTab.creatorApprovedBadge}</span>;
    }
    if (status === 'revoked') {
      return <span className="badge badge-blocked">{t.adminTab.creatorRevokedBadge}</span>;
    }
    return <span className="badge badge-neutral">{t.adminTab.creatorNoneBadge}</span>;
  };

  return (
    <>
      {pendingMembers.length > 0 && (
        <section className="card compact-card pending-queue-card">
          <div className="card-header" style={{ marginBottom: 7 }}>
            <h2 className="card-title">{t.adminTab.pendingJoinTitle}</h2>
            <span className="badge badge-tbd tabular">{pendingMembers.length}</span>
          </div>
          <div className="user-list">
            {pendingMembers.map((m) => {
              const fullName = [m.firstName, m.lastName].filter(Boolean).join(' ');
              return (
                <div key={m.telegramId} className="pending-item">
                  <div style={{ minWidth: 0 }}>
                    <div className="user-name">{fullName}</div>
                    <div className="user-meta tabular">
                      {m.username ? `@${m.username} · ` : ''}ID {m.telegramId}
                    </div>
                  </div>
                  <div className="approval-btn-row two-col">
                    <button
                      type="button"
                      className="approval-btn approve"
                      disabled={busyKey !== null}
                      onClick={() =>
                        void runBusy(`app-${m.telegramId}`, () =>
                          onUpdateMemberStatus(m.telegramId, 'approved')
                        )
                      }
                    >
                      <UserCheck size={13} aria-hidden="true" />
                      {t.adminTab.approveMember}
                    </button>
                    <button
                      type="button"
                      className="approval-btn block"
                      disabled={busyKey !== null}
                      onClick={() =>
                        void runBusy(`blk-${m.telegramId}`, () =>
                          onUpdateMemberStatus(m.telegramId, 'blocked')
                        )
                      }
                    >
                      <Ban size={13} aria-hidden="true" />
                      {t.adminTab.rejectMember}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {inviteCode && (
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
          </div>

          {!isSubPlan && (
            <label className="perm-toggle-row compact-perm-row" style={{ marginTop: 6, paddingTop: 7, borderTop: '1px solid var(--border)', borderBottom: 0 }}>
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

      <section className="card compact-card">
        <div className="card-header" style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <ShieldCheck size={17} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
            <h2 className="card-title">{t.adminTab.title}</h2>
          </div>
          <span className="badge badge-accent tabular">
            {defaultMemberPermissions.filter((p) => !ADMIN_ONLY_SET.has(p)).length}/
            {USER_CONFIGURABLE_PERMISSIONS.length}
          </span>
        </div>

        <div className="preset-row" style={{ marginBottom: 8 }}>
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
                <th className="center">{t.adminTab.memberCol}</th>
                <th className="center">{t.adminTab.adminCol}</th>
                <th className="center">{t.adminTab.ownerCol}</th>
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
                          aria-label={`${t.roles.member} — ${t.permissions[perm]}`}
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
        <div className="card-header" style={{ marginBottom: 8 }}>
          <h2 className="card-title">{t.adminTab.membersTitle}</h2>
          <span className="badge badge-neutral tabular">{members.length}</span>
        </div>

        {loading && members.length === 0 ? (
          <div className="login-loading">
            <div className="spinner" aria-hidden="true" />
          </div>
        ) : members.length === 0 ? (
          <p className="field-hint">{t.adminTab.emptyMembers}</p>
        ) : (
          <div className="user-list">
            {members.map((m) => {
              const fullName = [m.firstName, m.lastName].filter(Boolean).join(' ');
              const initials = getUserInitials(m.firstName, m.lastName);
              const isExpanded = expandedUserId === m.telegramId;
              const isSelf = m.telegramId === currentUser.telegramId;
              const isMember = m.role === 'member';
              const isTargetOwner = m.role === 'owner';
              const canBlock = !isSelf && !isTargetOwner && (isPlanOwner || isMember);
              const hasCustom = Array.isArray(m.customPermissions);
              const effSet = new Set(m.effectivePermissions);

              return (
                <article key={m.telegramId} className="user-card">
                  <button
                    type="button"
                    className="user-card-head compact-user-head"
                    onClick={() =>
                      setExpandedUserId((prev) => (prev === m.telegramId ? null : m.telegramId))
                    }
                  >
                    <div className="user-avatar-sm">{initials}</div>
                    <div className="user-info">
                      <div className="user-name-row">
                        <span className="user-name">{fullName}</span>
                        {isSelf && <span className="badge badge-neutral">{t.adminTab.youBadge}</span>}
                      </div>
                      <div className="user-meta-row">
                        <span className={`role-pill role-pill-${m.role}`}>
                          <Shield size={11} aria-hidden="true" />
                          {t.roles[m.role]}
                        </span>
                        {statusBadge(m.status)}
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
                      {!isTargetOwner && (
                        <div className="field-inline">
                          <label htmlFor={`role-${m.telegramId}`} className="field-label">
                            {t.adminTab.roleLabel}
                          </label>
                          {isPlanOwner ? (
                            <select
                              id={`role-${m.telegramId}`}
                              className="field-select compact-select"
                              value={m.role}
                              disabled={busyKey !== null}
                              onChange={(e) =>
                                void runBusy(`role-${m.telegramId}`, () =>
                                  onUpdateMemberRole(
                                    m.telegramId,
                                    e.target.value as 'member' | 'admin'
                                  )
                                )
                              }
                            >
                              <option value="member">{t.roles.member}</option>
                              <option value="admin">{t.roles.admin}</option>
                            </select>
                          ) : (
                            <span className="field-hint">{t.adminTab.ownerOnlyRole}</span>
                          )}
                        </div>
                      )}

                      {canBlock && (
                        <div className="approval-btn-row two-col">
                          <button
                            type="button"
                            className={`approval-btn approve ${m.status === 'approved' ? 'active' : ''}`}
                            disabled={busyKey !== null}
                            onClick={() =>
                              void runBusy(`m-app-${m.telegramId}`, () =>
                                onUpdateMemberStatus(m.telegramId, 'approved')
                              )
                            }
                          >
                            <UserCheck size={13} aria-hidden="true" />
                            {t.adminTab.approveMember}
                          </button>
                          <button
                            type="button"
                            className={`approval-btn block ${m.status === 'blocked' ? 'active' : ''}`}
                            disabled={busyKey !== null}
                            onClick={() =>
                              void runBusy(`m-blk-${m.telegramId}`, () =>
                                onUpdateMemberStatus(m.telegramId, 'blocked')
                              )
                            }
                          >
                            <Ban size={13} aria-hidden="true" />
                            {t.adminTab.rejectMember}
                          </button>
                        </div>
                      )}

                      {!isMember ? (
                        <div className="account-all-access" style={{ padding: '7px 9px', fontSize: 12 }}>
                          <ShieldCheck size={14} aria-hidden="true" />
                          <span>{t.adminTab.fullAccessAuto}</span>
                        </div>
                      ) : (
                        <>
                          <div className="preset-row" style={{ marginBottom: 2 }}>
                            <button
                              type="button"
                              className="preset-btn primary"
                              disabled={busyKey !== null}
                              onClick={() =>
                                void runBusy(`m-all-${m.telegramId}`, () =>
                                  onUpdateMemberPermissions(m.telegramId, [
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
                                void runBusy(`m-view-${m.telegramId}`, () =>
                                  onUpdateMemberPermissions(m.telegramId, [...VIEW_ONLY_PRESET])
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
                                  void runBusy(`m-def-${m.telegramId}`, () =>
                                    onUpdateMemberPermissions(m.telegramId, null)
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
                                    onClick={() => toggleMemberPermission(m, perm)}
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

      {currentUser.isSuperadmin && (
        <section className="card compact-card">
          <div className="card-header" style={{ marginBottom: 4 }}>
            <h2 className="card-title">{t.adminTab.platformCreatorsTitle}</h2>
            <span className="badge badge-neutral tabular">{platformCreators.length}</span>
          </div>
          <p className="field-hint" style={{ margin: '0 0 8px' }}>
            {t.adminTab.platformCreatorsSubtitle}
          </p>
          <div className="user-list">
            {platformCreators.map((u) => {
              const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ');
              const isTargetSuper = u.isSuperadmin;
              return (
                <div key={u.telegramId} className="creator-item">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="user-name-row">
                      <span className="user-name">{fullName}</span>
                      {creatorBadge(u.creatorStatus, isTargetSuper)}
                    </div>
                    <div className="user-meta tabular">
                      {u.username ? `@${u.username} · ` : ''}
                      {t.adminTab.plansOwned(u.ownedPlansCount ?? 0)}
                    </div>
                  </div>
                  {!isTargetSuper && (
                    <div className="creator-btn-row">
                      {u.creatorStatus !== 'approved' && (
                        <button
                          type="button"
                          className="approval-btn approve"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runBusy(`c-app-${u.telegramId}`, () =>
                              onSetCreatorStatus(u.telegramId, 'approved')
                            )
                          }
                        >
                          <UserCheck size={12} aria-hidden="true" />
                          {t.adminTab.approveCreator}
                        </button>
                      )}
                      {u.creatorStatus !== 'revoked' && (
                        <button
                          type="button"
                          className="approval-btn block"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runBusy(`c-rev-${u.telegramId}`, () =>
                              onSetCreatorStatus(u.telegramId, 'revoked')
                            )
                          }
                        >
                          <UserX size={12} aria-hidden="true" />
                          {t.adminTab.revokeCreator}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
