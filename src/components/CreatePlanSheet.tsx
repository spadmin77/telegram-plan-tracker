import { useState } from 'react';
import { X } from 'lucide-react';
import type { CreatePlanInput, RosterMember } from '../types';
import type { Strings } from '../lib/i18n';

interface Props {
  t: Strings;
  submitting: boolean;
  parentPlan?: { id: string; teamName: string; organization?: string; yearLabel?: string; currencyLabel?: string } | null;
  assignableMembers?: RosterMember[];
  currentUserId?: string;
  onCreate: (input: CreatePlanInput) => Promise<void>;
  onClose: () => void;
}

export function CreatePlanSheet({
  t,
  submitting,
  parentPlan = null,
  assignableMembers = [],
  currentUserId = '',
  onCreate,
  onClose,
}: Props) {
  const [teamName, setTeamName] = useState('');
  const [organization, setOrganization] = useState(parentPlan?.organization || '');
  const [title, setTitle] = useState('');
  const [yearLabel, setYearLabel] = useState(parentPlan?.yearLabel || String(new Date().getFullYear()));
  const [currencyLabel, setCurrencyLabel] = useState(parentPlan?.currencyLabel || 'ETB');
  const [assigneeUserId, setAssigneeUserId] = useState(currentUserId);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeTeam = teamName.trim();
    if (!safeTeam) {
      setError(t.hub.planNameRequired);
      return;
    }
    setError(null);
    await onCreate({
      teamName: safeTeam,
      organization: organization.trim(),
      title: title.trim(),
      yearLabel: yearLabel.trim() || String(new Date().getFullYear()),
      currencyLabel: currencyLabel.trim() || 'ETB',
      ...(parentPlan ? { parentPlanId: parentPlan.id } : {}),
      ...(parentPlan && assigneeUserId && assigneeUserId !== currentUserId
        ? { assigneeUserId }
        : {}),
    });
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-plan-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="sheet-panel" onSubmit={(e) => void handleSubmit(e)}>
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="create-plan-title" className="sheet-title">
            {parentPlan ? t.hub.createSubPlanTitle : t.hub.createPlanTitle}
          </h2>
          <button type="button" className="sheet-close" aria-label={t.close} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body" style={{ gap: 9 }}>
          <p className="field-hint" style={{ margin: 0 }}>
            {parentPlan ? t.hub.subPlanOf(parentPlan.teamName) : t.hub.createPlanSubtitle}
          </p>

          <div className="field">
            <label htmlFor="cp-team" className="field-label">
              {t.planMeta.teamName} *
            </label>
            <input
              id="cp-team"
              type="text"
              className="field-input"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              maxLength={80}
              autoFocus
            />
            {error && <span className="field-error">{error}</span>}
          </div>

          {parentPlan && assignableMembers.length > 0 && (
            <div className="field">
              <label htmlFor="cp-assignee" className="field-label">
                Assign to member
              </label>
              <select
                id="cp-assignee"
                className="field-select"
                value={assigneeUserId}
                onChange={(e) => setAssigneeUserId(e.target.value)}
              >
                <option value={currentUserId}>Myself</option>
                {assignableMembers
                  .filter((m) => m.id !== currentUserId)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.username ? ` (@${m.username})` : ''}
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div className="field">
            <label htmlFor="cp-org" className="field-label">
              {t.planMeta.organization}
            </label>
            <input
              id="cp-org"
              type="text"
              className="field-input"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              maxLength={120}
            />
          </div>

          <div className="field">
            <label htmlFor="cp-title" className="field-label">
              {t.planMeta.planTitle}
            </label>
            <input
              id="cp-title"
              type="text"
              className="field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="cp-year" className="field-label">
                {t.planMeta.year}
              </label>
              <input
                id="cp-year"
                type="text"
                className="field-input tabular"
                value={yearLabel}
                onChange={(e) => setYearLabel(e.target.value)}
                maxLength={16}
              />
            </div>
            <div className="field">
              <label htmlFor="cp-curr" className="field-label">
                {t.planMeta.currency}
              </label>
              <input
                id="cp-curr"
                type="text"
                className="field-input"
                value={currencyLabel}
                onChange={(e) => setCurrencyLabel(e.target.value)}
                maxLength={20}
              />
            </div>
          </div>
        </div>

        <div className="sheet-footer">
          <button type="button" className="secondary-btn compact-btn" onClick={onClose}>
            {t.cancel}
          </button>
          <button
            type="submit"
            className="primary-btn compact-btn"
            style={{ flex: 1 }}
            disabled={submitting}
          >
            {parentPlan ? t.hub.addSubPlanBtn : t.hub.createPlanBtn}
          </button>
        </div>
      </form>
    </div>
  );
}
