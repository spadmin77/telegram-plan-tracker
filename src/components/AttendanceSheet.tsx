import { useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { AttendanceEntry, AttendanceStatus, PlanActivity, RosterMember } from '../types';
import type { Strings } from '../lib/i18n';
import { formatMoney } from '../lib/format';

interface Props {
  activity: PlanActivity;
  roster: RosterMember[];
  currencyLabel: string;
  canEdit: boolean;
  t: Strings;
  onSave: (activityId: string, date: string, entries: Record<string, AttendanceEntry>) => Promise<void>;
  onClose: () => void;
}

function defaultPeriod(isContribution: boolean): string {
  const iso = new Date().toISOString();
  return isContribution ? iso.slice(0, 7) : iso.slice(0, 10);
}

export function AttendanceSheet({
  activity,
  roster,
  currencyLabel,
  canEdit,
  t,
  onSave,
  onClose,
}: Props) {
  const isContribution = activity.attendanceMode === 'contribution';
  const [date, setDate] = useState(() => defaultPeriod(isContribution));
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);

  const [entries, setEntries] = useState<Record<string, AttendanceEntry>>(() => {
    const initial = activity.attendanceRecords?.[defaultPeriod(isContribution)];
    return initial ? { ...initial } : {};
  });

  useEffect(() => {
    const forDate = activity.attendanceRecords?.[date];
    setEntries(forDate ? { ...forDate } : {});
  }, [date, activity.attendanceRecords]);

  // Combine plan roster + any custom/offline names recorded on any date for this activity
  const people = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const m of roster) {
      map.set(m.id, { id: m.id, name: m.name });
    }
    const allDates = activity.attendanceRecords || {};
    for (const dayRecords of Object.values(allDates)) {
      for (const [key, entry] of Object.entries(dayRecords || {})) {
        if (!map.has(key)) {
          map.set(key, { id: key, name: entry.name || key });
        }
      }
    }
    for (const [key, entry] of Object.entries(entries)) {
      if (!map.has(key)) {
        map.set(key, { id: key, name: entry.name || key });
      }
    }
    return [...map.values()];
  }, [roster, activity.attendanceRecords, entries]);

  const setStatus = (person: { id: string; name: string }, status: AttendanceStatus) => {
    if (!canEdit) return;
    setEntries((prev) => ({
      ...prev,
      [person.id]: {
        ...prev[person.id],
        name: person.name,
        status,
      },
    }));
  };

  const setAmount = (person: { id: string; name: string }, raw: string) => {
    if (!canEdit) return;
    const digits = raw.replace(/[^\d]/g, '');
    const amount = digits ? Number(digits) : null;
    setEntries((prev) => ({
      ...prev,
      [person.id]: {
        name: person.name,
        status: prev[person.id]?.status || (amount && amount > 0 ? 'paid' : 'unpaid'),
        amount,
      },
    }));
  };

  const handleAddPerson = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned) return;
    const slug = `custom_${cleaned.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}_${Date.now().toString(36).slice(-4)}`;
    setEntries((prev) => ({
      ...prev,
      [slug]: {
        name: cleaned,
        status: isContribution ? 'paid' : 'present',
        amount: null,
      },
    }));
    setNewName('');
  };

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let paid = 0;
    let totalAmount = 0;
    for (const entry of Object.values(entries)) {
      if (entry.status === 'present') present++;
      if (entry.status === 'absent') absent++;
      if (entry.status === 'paid') {
        paid++;
        if (typeof entry.amount === 'number' && entry.amount > 0) totalAmount += entry.amount;
      }
    }
    return { present, absent, paid, totalAmount };
  }, [entries]);

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onSave(activity.id, date, entries);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="attendance-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <div style={{ minWidth: 0 }}>
            <h2 id="attendance-sheet-title" className="sheet-title">
              {isContribution ? t.attendance.contribTitle : t.attendance.title}
            </h2>
            <div className="field-hint" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {activity.title}
            </div>
          </div>
          <button type="button" className="sheet-close" aria-label={t.close} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body" style={{ gap: 9 }}>
          <div className="att-top-row">
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="att-date" className="field-label">
                {isContribution ? t.attendance.monthLabel : t.attendance.dateLabel}
              </label>
              <input
                id="att-date"
                type={isContribution ? 'month' : 'date'}
                className="field-input tabular"
                style={{ minHeight: 34, padding: '5px 8px' }}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="att-summary-pills tabular">
              {isContribution ? (
                <>
                  <span className="badge badge-free">{t.attendance.summaryPaid(summary.paid)}</span>
                  {summary.totalAmount > 0 && (
                    <span className="badge badge-accent">
                      {t.attendance.summaryTotal(`${formatMoney(summary.totalAmount)} ${currencyLabel}`)}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="badge badge-free">{t.attendance.summaryPresent(summary.present)}</span>
                  <span className="badge badge-blocked">{t.attendance.summaryAbsent(summary.absent)}</span>
                </>
              )}
            </div>
          </div>

          {canEdit && (
            <form className="invite-form-row" onSubmit={handleAddPerson}>
              <input
                type="text"
                className="field-input"
                style={{ minHeight: 34, height: 34 }}
                placeholder={t.attendance.addPersonPlaceholder}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={80}
              />
              <button
                type="submit"
                className="secondary-btn compact-btn"
                disabled={!newName.trim()}
              >
                <Plus size={14} aria-hidden="true" />
                {t.attendance.addPersonBtn}
              </button>
            </form>
          )}

          {people.length === 0 ? (
            <p className="field-hint" style={{ textAlign: 'center', margin: '10px 0' }}>
              {t.attendance.emptyList}
            </p>
          ) : (
            <div className="att-list">
              {people.map((person) => {
                const current = entries[person.id];
                const st = current?.status;
                return (
                  <div key={person.id} className="att-row">
                    <span className="att-name">{person.name}</span>
                    {isContribution ? (
                      <div className="att-controls">
                        <input
                          type="text"
                          inputMode="numeric"
                          className="field-input att-amt tabular"
                          placeholder={t.attendance.amountPlaceholder}
                          disabled={!canEdit}
                          value={current?.amount ?? ''}
                          onChange={(e) => setAmount(person, e.target.value)}
                        />
                        <button
                          type="button"
                          disabled={!canEdit}
                          className={`att-pill ${st === 'paid' ? 'on-paid' : ''}`}
                          onClick={() => setStatus(person, 'paid')}
                        >
                          {t.attendance.paid}
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit}
                          className={`att-pill ${st === 'unpaid' ? 'on-absent' : ''}`}
                          onClick={() => setStatus(person, 'unpaid')}
                        >
                          {t.attendance.unpaid}
                        </button>
                      </div>
                    ) : (
                      <div className="att-controls">
                        <button
                          type="button"
                          disabled={!canEdit}
                          className={`att-pill ${st === 'present' ? 'on-paid' : ''}`}
                          onClick={() => setStatus(person, 'present')}
                        >
                          {t.attendance.present}
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit}
                          className={`att-pill ${st === 'absent' ? 'on-absent' : ''}`}
                          onClick={() => setStatus(person, 'absent')}
                        >
                          {t.attendance.absent}
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit}
                          className={`att-pill ${st === 'excused' ? 'on-excused' : ''}`}
                          onClick={() => setStatus(person, 'excused')}
                        >
                          {t.attendance.excused}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="sheet-footer">
          <button type="button" className="secondary-btn compact-btn" onClick={onClose}>
            {canEdit ? t.cancel : t.close}
          </button>
          {canEdit && (
            <button
              type="button"
              className="primary-btn compact-btn"
              style={{ flex: 1 }}
              disabled={saving}
              onClick={() => void handleSubmit()}
            >
              {t.saveChanges}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
