import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { AttendanceEntry, AttendanceStatus, PlanActivity, RosterMember } from '../types';
import type { Strings } from '../lib/i18n';
import { formatMoney } from '../lib/format';

interface Props {
  activity: PlanActivity;
  roster: RosterMember[];
  currencyLabel: string;
  canEdit: boolean;
  t: Strings;
  onSave: (activityId: string, sessionKey: string, entries: Record<string, AttendanceEntry>) => Promise<void>;
  onClose: () => void;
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
  const defaultContribAmount =
    typeof activity.contributionAmount === 'number' && activity.contributionAmount > 0
      ? activity.contributionAmount
      : null;
  const isContribution =
    activity.category === 'contribution' ||
    activity.attendanceMode === 'contribution' ||
    defaultContribAmount !== null;
  const totalSessions = Math.max(1, activity.quantity);
  const records = useMemo(() => activity.attendanceRecords || {}, [activity.attendanceRecords]);

  const filledSessionKeys = useMemo(() => {
    const set = new Set<string>();
    for (const [key, dayEntries] of Object.entries(records)) {
      if (dayEntries && Object.keys(dayEntries).length > 0) {
        set.add(key);
      }
    }
    return set;
  }, [records]);

  const initialSession = useMemo(() => {
    for (let i = 1; i <= totalSessions; i++) {
      if (!filledSessionKeys.has(`s${i}`)) return `s${i}`;
    }
    return 's1';
  }, [totalSessions, filledSessionKeys]);

  const [sessionKey, setSessionKey] = useState(initialSession);
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [entries, setEntries] = useState<Record<string, AttendanceEntry>>(() => {
    const initial = records[initialSession];
    return initial ? { ...initial } : {};
  });

  useEffect(() => {
    const forSession = records[sessionKey];
    setEntries(forSession ? { ...forSession } : {});
    setError(null);
  }, [sessionKey, records]);

  // Combine plan roster + any custom/offline names recorded on any session for this activity
  const people = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const m of roster) {
      map.set(m.id, { id: m.id, name: m.name });
    }
    for (const dayRecords of Object.values(records)) {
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
  }, [roster, records, entries]);

  const setStatus = (person: { id: string; name: string }, status: AttendanceStatus) => {
    if (!canEdit) return;
    setError(null);
    setEntries((prev) => {
      const existing = prev[person.id];
      const autoAmount =
        status === 'paid' && (existing?.amount === undefined || existing?.amount === null) && defaultContribAmount !== null
          ? defaultContribAmount
          : existing?.amount;
      return {
        ...prev,
        [person.id]: {
          ...existing,
          name: person.name,
          status,
          ...(autoAmount !== undefined ? { amount: autoAmount } : {}),
        },
      };
    });
  };

  const setAmount = (person: { id: string; name: string }, raw: string) => {
    if (!canEdit) return;
    setError(null);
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
    setError(null);
  };

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let excused = 0;
    let paid = 0;
    let unpaid = 0;
    let totalAmount = 0;
    for (const entry of Object.values(entries)) {
      if (entry.status === 'present') present++;
      if (entry.status === 'absent') absent++;
      if (entry.status === 'excused') excused++;
      if (entry.status === 'paid') {
        paid++;
        if (typeof entry.amount === 'number' && entry.amount > 0) totalAmount += entry.amount;
      }
      if (entry.status === 'unpaid') unpaid++;
    }
    const expected = defaultContribAmount !== null ? people.length * defaultContribAmount : 0;
    return { present, absent, excused, paid, unpaid, totalAmount, expected };
  }, [entries, defaultContribAmount, people.length]);

  const handleSubmit = async () => {
    if (people.length === 0) {
      setError(t.attendance.emptyList);
      return;
    }
    const unmarked = people.filter((p) => !entries[p.id]?.status);
    if (unmarked.length > 0) {
      setError(`Mark all ${people.length} member(s) before saving this session.`);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(activity.id, sessionKey, entries);
    } finally {
      setSaving(false);
    }
  };

  const filledCount = Array.from({ length: totalSessions }, (_, i) => `s${i + 1}`).filter((k) =>
    filledSessionKeys.has(k)
  ).length;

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
              {activity.title} · {filledCount}/{totalSessions}
            </div>
          </div>
          <button type="button" className="sheet-close" aria-label={t.close} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body" style={{ gap: 9 }}>
          <div className="session-pill-scroll" role="tablist" aria-label="Sessions">
            {Array.from({ length: totalSessions }, (_, i) => {
              const num = i + 1;
              const key = `s${num}`;
              const isFilled = filledSessionKeys.has(key);
              const isActive = sessionKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`session-pill tabular ${isActive ? 'active' : ''} ${isFilled ? 'filled' : ''}`}
                  onClick={() => setSessionKey(key)}
                >
                  {isFilled && <Check size={11} aria-hidden="true" />}
                  #{num}
                </button>
              );
            })}
          </div>

          <div className="att-summary-pills tabular" style={{ justifyContent: 'flex-start', paddingBottom: 0 }}>
            {isContribution ? (
              <>
                <span className="badge badge-free">{t.attendance.summaryPaid(summary.paid)}</span>
                <span className="badge badge-blocked">{t.attendance.unpaid}: {summary.unpaid}</span>
                {summary.expected > 0 && (
                  <span className="badge badge-neutral">
                    Expected: {formatMoney(summary.expected)} {currencyLabel}
                  </span>
                )}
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
                <span className="badge badge-tbd">
                  {t.attendance.excused}: {summary.excused}
                </span>
              </>
            )}
          </div>

          {error && (
            <div className="field-error" role="alert" style={{ background: 'var(--danger-soft)', padding: '7px 10px', borderRadius: 8 }}>
              {error}
            </div>
          )}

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
              {t.saveChanges} ({sessionKey.toUpperCase()})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
