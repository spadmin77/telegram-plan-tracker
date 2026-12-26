import { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Language, PlanActivity, PlanDocument } from '../types';
import { formatHumanDate } from '../lib/format';

interface Props {
  plan: PlanDocument;
  lang: Language;
  onSelectActivity?: (activity: PlanActivity) => void;
}

interface DayEvent {
  id: string;
  kind: 'collection' | 'reminder' | 'activity';
  label: string;
  activity?: PlanActivity;
}

const WEEKDAYS_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAYS_OM = ['D', 'W', 'K', 'R', 'K', 'J', 'S'];

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_OM = [
  'Amajjii', 'Guraandhala', 'Bitootessa', 'Ebla', 'Caamsaa', 'Waxabajjii',
  'Adoolessa', 'Hagayya', 'Fuulbana', 'Onkololeessa', 'Sadaasa', 'Muddee',
];

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, monthIndex: number, day: number) {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

export function PlanCalendar({ plan, lang, onSelectActivity }: Props) {
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedIso, setSelectedIso] = useState<string | null>(null);

  const monthNames = lang === 'om' ? MONTHS_OM : MONTHS_EN;
  const weekdays = lang === 'om' ? WEEKDAYS_OM : WEEKDAYS_EN;

  const quarterCounts = useMemo(() => {
    const counts = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
    for (const act of plan.activities) {
      if (act.quarter && act.quarter in counts) {
        counts[act.quarter as keyof typeof counts] += 1;
      }
    }
    return counts;
  }, [plan.activities]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, DayEvent[]>();
    const push = (iso: string, ev: DayEvent) => {
      const list = map.get(iso);
      if (list) list.push(ev);
      else map.set(iso, [ev]);
    };

    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const reminder = plan.contributionReminder;

    if (reminder?.collectionDay && reminder.collectionDay >= 1) {
      const clamped = Math.min(reminder.collectionDay, daysInMonth);
      const iso = toIsoDate(viewYear, viewMonth, clamped);
      push(iso, {
        id: `col-${iso}`,
        kind: 'collection',
        label: lang === 'om' ? 'Guyyaa kaffaltii buusii' : 'Contribution due',
      });
    }

    if (reminder?.customDate && /^\d{4}-\d{2}-\d{2}$/.test(reminder.customDate)) {
      const prefix = `${viewYear}-${pad2(viewMonth + 1)}-`;
      if (reminder.customDate.startsWith(prefix)) {
        push(reminder.customDate, {
          id: `rem-${reminder.customDate}`,
          kind: 'reminder',
          label: reminder.message?.trim()
            ? reminder.message.trim()
            : lang === 'om'
              ? 'Yaadachiisa buusii'
              : 'Reminder',
        });
      }
    }

    const prefix = `${viewYear}-${pad2(viewMonth + 1)}-`;
    for (const act of plan.activities) {
      const recs = act.attendanceRecords;
      if (!recs || typeof recs !== 'object') continue;
      for (const dateKey of Object.keys(recs)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey.startsWith(prefix)) {
          const entryCount = Object.keys(recs[dateKey] || {}).length;
          if (entryCount > 0) {
            push(dateKey, {
              id: `act-${act.id}-${dateKey}`,
              kind: 'activity',
              label: `${act.title} (${entryCount})`,
              activity: act,
            });
          }
        }
      }
    }

    return map;
  }, [plan.activities, plan.contributionReminder, viewYear, viewMonth, lang]);

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setSelectedIso(null);
  };

  const activeIso = selectedIso || (eventsByDate.has(todayIso) ? todayIso : null);
  const selectedEvents = activeIso ? eventsByDate.get(activeIso) || [] : [];

  return (
    <section className="card compact-card plan-cal-card" aria-label="Plan calendar">
      <div className="plan-cal-head">
        <div className="plan-cal-title-wrap">
          <Calendar size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
          <h2 className="card-title">
            {lang === 'om' ? 'Kaaleendara' : 'Plan Calendar'}
          </h2>
        </div>
        <div className="plan-cal-nav">
          <button
            type="button"
            className="plan-cal-nav-btn"
            aria-label={lang === 'om' ? 'Ji’a darbe' : 'Previous month'}
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft size={14} aria-hidden="true" />
          </button>
          <span className="plan-cal-month tabular">
            {monthNames[viewMonth]} {viewYear}
          </span>
          <button
            type="button"
            className="plan-cal-nav-btn"
            aria-label={lang === 'om' ? 'Ji’a itti aanu' : 'Next month'}
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="plan-cal-quarters">
        {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
          <div key={q} className={`plan-cal-q ${quarterCounts[q] > 0 ? 'has-items' : ''}`}>
            <span>{q}</span>
            <span className="tabular">{quarterCounts[q]}</span>
          </div>
        ))}
      </div>

      <div className="plan-cal-grid" role="grid">
        {weekdays.map((w, idx) => (
          <div key={`${w}-${idx}`} className="plan-cal-dow" role="columnheader">
            {w}
          </div>
        ))}
        {cells.map((day, idx) => {
          if (day === null) {
            return <div key={`empty-${idx}`} className="plan-cal-cell empty" aria-hidden="true" />;
          }
          const iso = toIsoDate(viewYear, viewMonth, day);
          const evs = eventsByDate.get(iso);
          const isToday = iso === todayIso;
          const isSelected = iso === activeIso;
          return (
            <button
              key={iso}
              type="button"
              className={`plan-cal-cell ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${evs ? 'has-events' : ''}`}
              aria-label={formatHumanDate(iso)}
              onClick={() => setSelectedIso((prev) => (prev === iso ? null : iso))}
            >
              <span className="tabular">{day}</span>
              {evs && (
                <span className="plan-cal-dots" aria-hidden="true">
                  {evs.slice(0, 3).map((ev) => (
                    <span key={ev.id} className={`plan-cal-dot ${ev.kind}`} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeIso && (
        <div className="plan-cal-events">
          <div className="plan-cal-events-date">{formatHumanDate(activeIso)}</div>
          {selectedEvents.length === 0 ? (
            <div className="plan-cal-events-empty">
              {lang === 'om' ? 'Sagantaan hin jiru.' : 'No scheduled items.'}
            </div>
          ) : (
            selectedEvents.map((ev) =>
              ev.activity && onSelectActivity ? (
                <button
                  key={ev.id}
                  type="button"
                  className="plan-cal-event-row"
                  onClick={() => onSelectActivity(ev.activity!)}
                >
                  <span className={`plan-cal-dot ${ev.kind}`} aria-hidden="true" />
                  <span className="plan-cal-event-label">{ev.label}</span>
                </button>
              ) : (
                <div key={ev.id} className="plan-cal-event-row">
                  <span className={`plan-cal-dot ${ev.kind}`} aria-hidden="true" />
                  <span className="plan-cal-event-label">{ev.label}</span>
                </div>
              )
            )
          )}
        </div>
      )}
    </section>
  );
}
