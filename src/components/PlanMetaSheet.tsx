import { useState } from 'react';
import { X } from 'lucide-react';
import type { PlanDocument, PlanMetaPatch } from '../types';
import type { Strings } from '../lib/i18n';

interface Props {
  plan: PlanDocument;
  t: Strings;
  onSave: (patch: PlanMetaPatch) => void;
  onClose: () => void;
}

export function PlanMetaSheet({ plan, t, onSave, onClose }: Props) {
  const [teamName, setTeamName] = useState(plan.teamName);
  const [organization, setOrganization] = useState(plan.organization);
  const [title, setTitle] = useState(plan.title);
  const [yearLabel, setYearLabel] = useState(plan.yearLabel);
  const [currencyLabel, setCurrencyLabel] = useState(plan.currencyLabel);

  const handleSubmit = () => {
    onSave({
      teamName: teamName.trim() || plan.teamName,
      organization: organization.trim() || plan.organization,
      title: title.trim() || plan.title,
      yearLabel: yearLabel.trim() || plan.yearLabel,
      currencyLabel: currencyLabel.trim() || plan.currencyLabel,
    });
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-meta-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="plan-meta-title" className="sheet-title">
            {t.planMeta.editTitle}
          </h2>
          <button type="button" className="sheet-close" aria-label={t.close} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body" style={{ gap: 12 }}>
          <div className="field">
            <label htmlFor="pm-team" className="field-label">
              {t.planMeta.teamName}
            </label>
            <input
              id="pm-team"
              type="text"
              className="field-input"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="pm-org" className="field-label">
              {t.planMeta.organization}
            </label>
            <input
              id="pm-org"
              type="text"
              className="field-input"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="pm-title" className="field-label">
              {t.planMeta.planTitle}
            </label>
            <input
              id="pm-title"
              type="text"
              className="field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="pm-year" className="field-label">
                {t.planMeta.year}
              </label>
              <input
                id="pm-year"
                type="text"
                className="field-input tabular"
                value={yearLabel}
                onChange={(e) => setYearLabel(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="pm-curr" className="field-label">
                {t.planMeta.currency}
              </label>
              <input
                id="pm-curr"
                type="text"
                className="field-input"
                value={currencyLabel}
                onChange={(e) => setCurrencyLabel(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="sheet-footer">
          <button type="button" className="secondary-btn compact-btn" onClick={onClose}>
            {t.cancel}
          </button>
          <button
            type="button"
            className="primary-btn compact-btn"
            style={{ flex: 1 }}
            onClick={handleSubmit}
          >
            {t.saveChanges}
          </button>
        </div>
      </div>
    </div>
  );
}
