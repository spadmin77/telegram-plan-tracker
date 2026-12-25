import { useState } from 'react';
import { Check, Clock, CornerDownRight, KeyRound, Plus, Send, X } from 'lucide-react';
import type { AuthUser, JoinRequestItem, PlanSummary } from '../types';
import type { Strings } from '../lib/i18n';

interface Props {
  user: AuthUser;
  plans: PlanSummary[];
  activePlanId: string | null;
  joinRequests: JoinRequestItem[];
  pendingByPlan: Record<string, number>;
  t: Strings;
  joining: boolean;
  requestingCreator: boolean;
  onSelectPlan: (planId: string) => void;
  onJoinByCode: (code: string) => Promise<boolean>;
  onRequestCreator: () => Promise<void>;
  onOpenCreatePlan: () => void;
  onOpenCreateSubPlan: (parent: PlanSummary) => void;
  onClose: () => void;
}

export function PlanSwitcherSheet({
  user,
  plans,
  activePlanId,
  joinRequests,
  pendingByPlan,
  t,
  joining,
  requestingCreator,
  onSelectPlan,
  onJoinByCode,
  onRequestCreator,
  onOpenCreatePlan,
  onOpenCreateSubPlan,
  onClose,
}: Props) {
  const [inviteCode, setInviteCode] = useState('');
  const canCreate = user.isSuperadmin || user.creatorStatus === 'approved';
  const topPlans = plans.filter((p) => !p.parentPlanId);
  const subPlansByParent = new Map<string, PlanSummary[]>();
  const orphanSubs: PlanSummary[] = [];
  for (const p of plans) {
    if (!p.parentPlanId) continue;
    if (plans.some((parent) => parent.id === p.parentPlanId)) {
      const list = subPlansByParent.get(p.parentPlanId) || [];
      list.push(p);
      subPlansByParent.set(p.parentPlanId, list);
    } else {
      orphanSubs.push(p);
    }
  }

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inviteCode.trim();
    if (!cleaned) return;
    const ok = await onJoinByCode(cleaned);
    if (ok) setInviteCode('');
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-switcher-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="plan-switcher-title" className="sheet-title">
            {t.hub.switchPlanTitle}
          </h2>
          <button type="button" className="sheet-close" aria-label={t.close} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body" style={{ gap: 10 }}>
          <div className="field">
            <span className="field-label">
              {t.hub.yourPlans} ({plans.length})
            </span>
            <div className="switcher-list">
              {[...topPlans, ...orphanSubs].map((p) => {
                const isActive = p.id === activePlanId;
                const pendingCount = pendingByPlan[p.id] || 0;
                const subs = subPlansByParent.get(p.id) || [];
                const canAddSub =
                  !p.parentPlanId &&
                  (p.role === 'owner' ||
                    p.role === 'admin' ||
                    Boolean(p.allowSubPlans) ||
                    p.effectivePermissions.includes('create_subplan'));
                return (
                  <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <button
                      type="button"
                      className={`switcher-row ${isActive ? 'active' : ''}`}
                      onClick={() => onSelectPlan(p.id)}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="switcher-name-row">
                          <span className="switcher-name">{p.teamName}</span>
                          {isActive && (
                            <Check size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
                          )}
                        </div>
                        <div className="switcher-meta">
                          <span className={`role-pill role-pill-${p.role}`}>{t.roles[p.role]}</span>
                          <span className="field-hint tabular">
                            {p.yearLabel} · {t.hub.activitiesCount(p.activityCount)}
                          </span>
                          {pendingCount > 0 && (
                            <span className="badge badge-tbd tabular">
                              {t.hub.pendingJoinCount(pendingCount)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                    {subs.map((sub) => {
                      const subActive = sub.id === activePlanId;
                      const subPending = pendingByPlan[sub.id] || 0;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          className={`switcher-row switcher-sub-row ${subActive ? 'active' : ''}`}
                          onClick={() => onSelectPlan(sub.id)}
                        >
                          <CornerDownRight size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden="true" />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="switcher-name-row">
                              <span className="switcher-name">{sub.teamName}</span>
                              {subActive && (
                                <Check size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
                              )}
                            </div>
                            <div className="switcher-meta">
                              <span className={`role-pill role-pill-${sub.role}`}>{t.roles[sub.role]}</span>
                              <span className="field-hint tabular">
                                {t.hub.activitiesCount(sub.activityCount)}
                              </span>
                              {subPending > 0 && (
                                <span className="badge badge-tbd tabular">
                                  {t.hub.pendingJoinCount(subPending)}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {canAddSub && (
                      <button
                        type="button"
                        className="switcher-add-sub-btn"
                        onClick={() => onOpenCreateSubPlan(p)}
                      >
                        <Plus size={12} aria-hidden="true" />
                        {t.hub.addSubPlanBtn}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="switcher-divider" />

          <div className="field">
            <span className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <KeyRound size={12} aria-hidden="true" />
              {t.hub.joinTitle}
            </span>
            <form className="invite-form-row" onSubmit={(e) => void handleJoin(e)}>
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
                className="secondary-btn compact-btn"
                disabled={joining || inviteCode.replace(/[^A-Za-z0-9]/g, '').length < 8}
              >
                {joining ? t.hub.joining : t.hub.joinBtn}
              </button>
            </form>
          </div>

          {joinRequests.length > 0 && (
            <div className="hub-req-list">
              {joinRequests.map((req) => (
                <div key={req.planId} className="hub-req-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="hub-req-title">{req.teamName}</div>
                  </div>
                  <span
                    className={`badge ${req.status === 'blocked' ? 'badge-blocked' : 'badge-tbd'}`}
                  >
                    {req.status === 'blocked' ? t.adminTab.blockedBadge : t.adminTab.pendingBadge}
                  </span>
                </div>
              ))}
            </div>
          )}

          {canCreate ? (
            <button
              type="button"
              className="primary-btn compact-btn"
              style={{ width: '100%' }}
              onClick={onOpenCreatePlan}
            >
              <Plus size={15} aria-hidden="true" />
              {t.hub.createPlanBtn}
            </button>
          ) : user.creatorStatus === 'pending' ? (
            <div className="hub-banner pending">
              <Clock size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{t.hub.creatorPendingTitle}</span>
            </div>
          ) : user.creatorStatus === 'none' ? (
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
          ) : null}
        </div>
      </div>
    </div>
  );
}
