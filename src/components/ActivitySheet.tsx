import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { ActivityCategory, PlanActivity } from '../types';
import type { Strings } from '../lib/i18n';
import { guessCategory } from '../lib/format';
import { getTelegramWebApp, isRunningInTelegram } from '../lib/telegram';

type CostMode = 'value' | 'free' | 'tbd';

interface Props {
  activity: PlanActivity | null; // null = creating new activity
  nextOrder: number;
  t: Strings;
  canEdit: boolean;
  canEditBudget: boolean;
  canTrackProgress: boolean;
  canDelete: boolean;
  onSave: (activity: PlanActivity) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const ALL_CATEGORIES: ActivityCategory[] = [
  'worship',
  'prayer',
  'training',
  'media',
  'charity',
  'fellowship',
  'contribution',
  'other',
];

export function ActivitySheet({
  activity,
  nextOrder,
  t,
  canEdit,
  canEditBudget,
  canTrackProgress,
  canDelete,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const isNew = activity === null;
  const allowMeta = isNew || canEdit;
  const allowCost = isNew || canEdit || canEditBudget;
  const allowProgress = isNew || canEdit || canTrackProgress;
  const canSaveAny = isNew || canEdit || canEditBudget || canTrackProgress;

  const [title, setTitle] = useState(activity?.title ?? '');
  const [quantity, setQuantity] = useState(String(activity?.quantity ?? 1));
  const [completedCount, setCompletedCount] = useState(String(activity?.completedCount ?? 0));
  const [costMode, setCostMode] = useState<CostMode>(
    activity === null
      ? 'tbd'
      : activity.plannedCost === null
        ? 'tbd'
        : activity.plannedCost === 0
          ? 'free'
          : 'value'
  );
  const [plannedCost, setPlannedCost] = useState(
    activity && activity.plannedCost !== null && activity.plannedCost > 0
      ? String(activity.plannedCost)
      : ''
  );
  const [actualCost, setActualCost] = useState(
    activity && activity.actualCost !== null ? String(activity.actualCost) : ''
  );
  const [category, setCategory] = useState<ActivityCategory>(activity?.category ?? 'other');
  const [categoryTouched, setCategoryTouched] = useState(!isNew);
  const [quarter, setQuarter] = useState<PlanActivity['quarter']>(activity?.quarter ?? '');
  const [activityDate, setActivityDate] = useState(
    activity?.activityDate && /^\d{4}-\d{2}-\d{2}$/.test(activity.activityDate)
      ? activity.activityDate
      : new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState(activity?.notes ?? '');
  const [attendanceEnabled, setAttendanceEnabled] = useState(Boolean(activity?.attendanceEnabled));
  const [hasContribution, setHasContribution] = useState(
    Boolean(activity?.contributionAmount && activity.contributionAmount > 0)
  );
  const [contributionAmount, setContributionAmount] = useState(
    activity?.contributionAmount && activity.contributionAmount > 0
      ? String(activity.contributionAmount)
      : ''
  );
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setError(t.validation.titleRequired);
      return;
    }

    const qtyNum = Number(quantity.trim());
    if (!Number.isFinite(qtyNum) || qtyNum < 1) {
      setError(t.validation.quantityInvalid);
      return;
    }
    const cleanQty = Math.round(qtyNum);

    const doneNum = Number(completedCount.trim() || '0');
    const cleanDone = Number.isFinite(doneNum)
      ? Math.min(cleanQty, Math.max(0, Math.round(doneNum)))
      : 0;

    let cleanPlanned: number | null = null;
    if (costMode === 'free') {
      cleanPlanned = 0;
    } else if (costMode === 'value') {
      const parsed = Number(plannedCost.replace(/,/g, '').trim());
      if (plannedCost.trim() === '' || Number.isNaN(parsed) || parsed < 0) {
        setError(t.validation.costInvalid);
        return;
      }
      cleanPlanned = Math.round(parsed);
    }

    let cleanActual: number | null = null;
    if (actualCost.trim() !== '') {
      const parsedActual = Number(actualCost.replace(/,/g, '').trim());
      if (Number.isNaN(parsedActual) || parsedActual < 0) {
        setError(t.validation.costInvalid);
        return;
      }
      cleanActual = Math.round(parsedActual);
    }

    let cleanContribution: number | null = null;
    if (hasContribution && contributionAmount.trim() !== '') {
      const parsedContrib = Number(contributionAmount.replace(/,/g, '').trim());
      if (Number.isNaN(parsedContrib) || parsedContrib < 0) {
        setError(t.validation.costInvalid);
        return;
      }
      cleanContribution = parsedContrib > 0 ? Math.round(parsedContrib) : null;
    }

    setError(null);
    onSave({
      id: activity?.id ?? `act-${Date.now()}`,
      order: activity?.order ?? nextOrder,
      title: trimmed,
      titleEn: activity?.titleEn,
      quantity: cleanQty,
      completedCount: cleanDone,
      plannedCost: cleanPlanned,
      actualCost: cleanActual,
      category: categoryTouched ? category : guessCategory(trimmed),
      quarter,
      notes: notes.trim(),
      attendanceEnabled,
      attendanceMode:
        (categoryTouched ? category : guessCategory(trimmed)) === 'contribution' || cleanContribution !== null
          ? 'contribution'
          : 'attendance',
      contributionAmount: cleanContribution,
      activityDate,
      ...(activity?.completedDates ? { completedDates: activity.completedDates } : {}),
      ...(activity?.attendanceRecords ? { attendanceRecords: activity.attendanceRecords } : {}),
    });
  };

  // Wire Telegram native BackButton when inside Telegram
  useEffect(() => {
    const tg = getTelegramWebApp();
    if (!tg || !isRunningInTelegram()) return;
    tg.BackButton.show();
    const onBack = () => onClose();
    tg.BackButton.onClick(onBack);
    return () => {
      tg.BackButton.offClick(onBack);
      tg.BackButton.hide();
    };
  }, [onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="activity-sheet-title" className="sheet-title">
            {isNew ? t.newActivity : t.editActivity}
          </h2>
          <button
            type="button"
            className="sheet-close"
            aria-label={t.close}
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body">
          {error && (
            <div
              className="field-error"
              role="alert"
              style={{
                background: 'var(--danger-soft)',
                padding: '9px 12px',
                borderRadius: 10,
              }}
            >
              {error}
            </div>
          )}

          <div className="field">
            <label htmlFor="f-title" className="field-label">
              {t.fields.title}
            </label>
            <input
              id="f-title"
              type="text"
              className="field-input"
              placeholder={t.fields.titlePlaceholder}
              disabled={!allowMeta}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!categoryTouched) setCategory(guessCategory(e.target.value));
              }}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="f-qty" className="field-label">
                {t.fields.quantity}
              </label>
              <input
                id="f-qty"
                type="text"
                inputMode="numeric"
                className="field-input tabular"
                disabled={!allowMeta}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            <div className="field">
              <label htmlFor="f-done" className="field-label">
                {t.fields.completed}
              </label>
              <input
                id="f-done"
                type="text"
                inputMode="numeric"
                className="field-input tabular"
                disabled={!allowProgress}
                value={completedCount}
                onChange={(e) => setCompletedCount(e.target.value.replace(/\D/g, ''))}
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t.fields.costMode}</span>
            <div className="segmented" role="group" aria-label={t.fields.costMode}>
              <button
                type="button"
                className={`seg-btn ${costMode === 'value' ? 'active' : ''}`}
                disabled={!allowCost}
                onClick={() => setCostMode('value')}
              >
                {t.fields.costModeValue}
              </button>
              <button
                type="button"
                className={`seg-btn ${costMode === 'free' ? 'active' : ''}`}
                disabled={!allowCost}
                onClick={() => setCostMode('free')}
              >
                {t.fields.costModeFree}
              </button>
              <button
                type="button"
                className={`seg-btn ${costMode === 'tbd' ? 'active' : ''}`}
                disabled={!allowCost}
                onClick={() => setCostMode('tbd')}
              >
                {t.fields.costModeTbd}
              </button>
            </div>
          </div>

          {costMode === 'value' && (
            <div className="field">
              <label htmlFor="f-planned" className="field-label">
                {t.fields.plannedCost}
              </label>
              <input
                id="f-planned"
                type="text"
                inputMode="numeric"
                className="field-input tabular"
                placeholder="0"
                disabled={!allowCost}
                value={plannedCost}
                onChange={(e) => setPlannedCost(e.target.value.replace(/[^\d,]/g, ''))}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="f-actual" className="field-label">
              {t.fields.actualCost}
            </label>
            <input
              id="f-actual"
              type="text"
              inputMode="numeric"
              className="field-input tabular"
              placeholder="—"
              disabled={!allowCost}
              value={actualCost}
              onChange={(e) => setActualCost(e.target.value.replace(/[^\d,]/g, ''))}
            />
            <span className="field-hint">{t.fields.actualCostHint}</span>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="f-cat" className="field-label">
                {t.fields.category}
              </label>
              <select
                id="f-cat"
                className="field-select"
                disabled={!allowMeta}
                value={category}
                onChange={(e) => {
                  setCategoryTouched(true);
                  setCategory(e.target.value as ActivityCategory);
                }}
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t.categories[c]}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="f-quarter" className="field-label">
                {t.fields.quarter}
              </label>
              <select
                id="f-quarter"
                className="field-select"
                disabled={!allowMeta}
                value={quarter}
                onChange={(e) => setQuarter(e.target.value as PlanActivity['quarter'])}
              >
                <option value="">{t.fields.quarterNone}</option>
                <option value="Q1">Q1</option>
                <option value="Q2">Q2</option>
                <option value="Q3">Q3</option>
                <option value="Q4">Q4</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="f-activity-date" className="field-label">
              Date
            </label>
            <input
              id="f-activity-date"
              type="date"
              className="field-input"
              disabled={!allowMeta}
              value={activityDate}
              onChange={(e) => setActivityDate(e.target.value)}
            />
          </div>

          <label className="perm-toggle-row compact-perm-row" style={{ borderTop: '1px solid var(--border)', paddingTop: 9 }}>
            <span className="perm-toggle-label" style={{ fontWeight: 600 }}>
              {t.fields.attendanceToggle}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={attendanceEnabled}
              aria-label={t.fields.attendanceToggle}
              disabled={!allowMeta}
              className={`switch switch-sm ${attendanceEnabled ? 'on' : ''}`}
              onClick={() => setAttendanceEnabled((prev) => !prev)}
            >
              <span className="switch-thumb" />
            </button>
          </label>

          <label className="perm-toggle-row compact-perm-row" style={{ paddingTop: 6 }}>
            <span className="perm-toggle-label" style={{ fontWeight: 600 }}>
              Has contribution amount
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={hasContribution}
              aria-label="Has contribution amount"
              disabled={!allowCost}
              className={`switch switch-sm ${hasContribution ? 'on' : ''}`}
              onClick={() => setHasContribution((prev) => !prev)}
            >
              <span className="switch-thumb" />
            </button>
          </label>

          {hasContribution && (
            <div className="field">
              <label htmlFor="f-contrib" className="field-label">
                Contribution amount (per member)
              </label>
              <input
                id="f-contrib"
                type="text"
                inputMode="numeric"
                className="field-input tabular"
                placeholder="e.g. 500"
                disabled={!allowCost}
                value={contributionAmount}
                onChange={(e) => setContributionAmount(e.target.value.replace(/[^\d,]/g, ''))}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="f-notes" className="field-label">
              {t.fields.notes}
            </label>
            <textarea
              id="f-notes"
              className="field-textarea"
              placeholder={t.fields.notesPlaceholder}
              disabled={!allowMeta}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <div className="sheet-footer">
          {!isNew && activity && canDelete && (
            <button
              type="button"
              className="danger-btn"
              aria-label={t.deleteActivity}
              onClick={() => onDelete(activity.id)}
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="secondary-btn"
            style={!canSaveAny ? { flex: 1 } : undefined}
            onClick={onClose}
          >
            {canSaveAny ? t.cancel : t.close}
          </button>
          {canSaveAny && (
            <button
              type="button"
              className="primary-btn compact-btn"
              style={{ flex: 1 }}
              onClick={handleSubmit}
            >
              {t.saveChanges}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
