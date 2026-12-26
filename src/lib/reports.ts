import type { PlanActivity, PlanDocument } from '../types';
import { formatMoney } from './format';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

export interface ReportFilter {
  period: ReportPeriod;
  date: string; // YYYY-MM-DD (daily & weekly)
  month: string; // YYYY-MM (monthly)
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  year: string; // YYYY (quarterly & yearly)
  from: string; // YYYY-MM-DD (custom)
  to: string; // YYYY-MM-DD (custom)
}

export interface ReportActivityRow {
  activity: PlanActivity;
  attendanceDates: number;
  present: number;
  absent: number;
  excused: number;
  paid: number;
  unpaid: number;
  expectedAmount: number;
  collectedAmount: number;
}

export interface PlanReport {
  from: string;
  to: string;
  label: string;
  activityCount: number;
  totalQuantity: number;
  completedSessions: number;
  plannedBudget: number;
  actualSpent: number;
  present: number;
  absent: number;
  excused: number;
  paid: number;
  unpaid: number;
  expectedAmount: number;
  collectedAmount: number;
  rows: ReportActivityRow[];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function lastDayOfMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function resolveReportRange(filter: ReportFilter): { from: string; to: string; label: string } {
  const today = toYmd(new Date());
  if (filter.period === 'daily') {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(filter.date) ? filter.date : today;
    return { from: d, to: d, label: d };
  }
  if (filter.period === 'weekly') {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(filter.date) ? new Date(`${filter.date}T00:00:00`) : new Date();
    const dow = base.getDay(); // 0=Sun..6=Sat
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const start = new Date(base);
    start.setDate(base.getDate() + diffToMon);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const from = toYmd(start);
    const to = toYmd(end);
    return { from, to, label: `${from} → ${to}` };
  }
  if (filter.period === 'monthly') {
    const m = /^\d{4}-\d{2}$/.test(filter.month) ? filter.month : today.slice(0, 7);
    const [yStr, moStr] = m.split('-');
    const y = Number(yStr);
    const mo = Number(moStr);
    const endDay = lastDayOfMonth(y, mo);
    return { from: `${m}-01`, to: `${m}-${pad2(endDay)}`, label: m };
  }
  if (filter.period === 'quarterly') {
    const y = /^\d{4}$/.test(filter.year) ? Number(filter.year) : new Date().getFullYear();
    const qMap: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', [number, number]> = {
      Q1: [1, 3],
      Q2: [4, 6],
      Q3: [7, 9],
      Q4: [10, 12],
    };
    const [startM, endM] = qMap[filter.quarter];
    const from = `${y}-${pad2(startM)}-01`;
    const to = `${y}-${pad2(endM)}-${pad2(lastDayOfMonth(y, endM))}`;
    return { from, to, label: `${filter.quarter} ${y}` };
  }
  if (filter.period === 'yearly') {
    const y = /^\d{4}$/.test(filter.year) ? filter.year : String(new Date().getFullYear());
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: y };
  }
  const f = /^\d{4}-\d{2}-\d{2}$/.test(filter.from) ? filter.from : today;
  const t = /^\d{4}-\d{2}-\d{2}$/.test(filter.to) ? filter.to : f;
  return f <= t ? { from: f, to: t, label: `${f} → ${t}` } : { from: t, to: f, label: `${t} → ${f}` };
}

function recordKeyInRange(key: string, from: string, to: string): boolean {
  if (/^s\d+$/i.test(key)) {
    return true;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return key >= from && key <= to;
  }
  if (/^\d{4}-\d{2}$/.test(key)) {
    const fromMonth = from.slice(0, 7);
    const toMonth = to.slice(0, 7);
    return key >= fromMonth && key <= toMonth;
  }
  return false;
}

function quartersOverlap(quarter: PlanActivity['quarter'], from: string, to: string): boolean {
  if (!quarter) return true;
  const fromM = Number(from.slice(5, 7));
  const toM = Number(to.slice(5, 7));
  const fromY = Number(from.slice(0, 4));
  const toY = Number(to.slice(0, 4));
  if (fromY !== toY) return true;
  const ranges: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', [number, number]> = {
    Q1: [1, 3],
    Q2: [4, 6],
    Q3: [7, 9],
    Q4: [10, 12],
  };
  const [qs, qe] = ranges[quarter];
  return fromM <= qe && toM >= qs;
}

export function buildPlanReport(plan: PlanDocument, filter: ReportFilter): PlanReport {
  const { from, to, label } = resolveReportRange(filter);
  const rows: ReportActivityRow[] = [];

  let totalQuantity = 0;
  let completedSessions = 0;
  let plannedBudget = 0;
  let actualSpent = 0;
  let present = 0;
  let absent = 0;
  let excused = 0;
  let paid = 0;
  let unpaid = 0;
  let expectedAmount = 0;
  let collectedAmount = 0;

  const sorted = [...plan.activities].sort((a, b) => a.order - b.order);
  for (const act of sorted) {
    let aDates = 0;
    let aPresent = 0;
    let aAbsent = 0;
    let aExcused = 0;
    let aPaid = 0;
    let aUnpaid = 0;
    let aCollected = 0;

    const recs = act.attendanceRecords || {};
    for (const [dateKey, entries] of Object.entries(recs)) {
      if (!recordKeyInRange(dateKey, from, to)) continue;
      aDates++;
      for (const entry of Object.values(entries || {})) {
        if (entry.status === 'present') aPresent++;
        else if (entry.status === 'absent') aAbsent++;
        else if (entry.status === 'excused') aExcused++;
        else if (entry.status === 'paid') {
          aPaid++;
          if (typeof entry.amount === 'number' && entry.amount > 0) {
            aCollected += entry.amount;
          }
        } else if (entry.status === 'unpaid') aUnpaid++;
      }
    }

    const perMemberAmt =
      typeof act.contributionAmount === 'number' && act.contributionAmount > 0
        ? act.contributionAmount
        : 0;
    const aExpected = perMemberAmt > 0 ? (aPaid + aUnpaid) * perMemberAmt : 0;

    const matchesQuarter =
      filter.period === 'yearly' ||
      (filter.period === 'quarterly' && (!act.quarter || act.quarter === filter.quarter)) ||
      (filter.period !== 'quarterly' && quartersOverlap(act.quarter, from, to));

    const include = aDates > 0 || matchesQuarter;
    if (!include) continue;

    rows.push({
      activity: act,
      attendanceDates: aDates,
      present: aPresent,
      absent: aAbsent,
      excused: aExcused,
      paid: aPaid,
      unpaid: aUnpaid,
      expectedAmount: aExpected,
      collectedAmount: aCollected,
    });

    totalQuantity += act.quantity;
    completedSessions += act.completedCount;
    if (act.plannedCost && act.plannedCost > 0) plannedBudget += act.plannedCost;
    if (act.actualCost && act.actualCost > 0) actualSpent += act.actualCost;
    present += aPresent;
    absent += aAbsent;
    excused += aExcused;
    paid += aPaid;
    unpaid += aUnpaid;
    expectedAmount += aExpected;
    collectedAmount += aCollected;
  }

  return {
    from,
    to,
    label,
    activityCount: rows.length,
    totalQuantity,
    completedSessions,
    plannedBudget,
    actualSpent,
    present,
    absent,
    excused,
    paid,
    unpaid,
    expectedAmount,
    collectedAmount,
    rows,
  };
}

export function formatReportText(plan: PlanDocument, report: PlanReport): string {
  const cur = plan.currencyLabel || 'ETB';
  const lines = [
    `${plan.teamName} — Report (${report.label})`,
    `Range: ${report.from} to ${report.to}`,
    '─────────────────────',
    `Activities: ${report.activityCount}`,
    `Sessions: ${report.completedSessions}/${report.totalQuantity}`,
    `Planned Budget: ${formatMoney(report.plannedBudget)} ${cur}`,
    `Actual Spent: ${formatMoney(report.actualSpent)} ${cur}`,
  ];
  if (report.present + report.absent + report.excused > 0) {
    lines.push(`Attendance: Present ${report.present}, Absent ${report.absent}, Excused ${report.excused}`);
  }
  if (report.paid + report.unpaid > 0 || report.collectedAmount > 0 || report.expectedAmount > 0) {
    const remaining = Math.max(0, report.expectedAmount - report.collectedAmount);
    lines.push(
      `Contributions: Paid ${report.paid}, Unpaid ${report.unpaid}, Expected ${formatMoney(report.expectedAmount)} ${cur}, Collected ${formatMoney(report.collectedAmount)} ${cur}, Remaining ${formatMoney(remaining)} ${cur}`
    );
  }
  return lines.join('\n');
}

export function downloadReportCsv(plan: PlanDocument, report: PlanReport): void {
  const esc = (v: string | number | null | undefined) => {
    const raw = v === null || v === undefined ? '' : String(v);
    const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = [
    'No',
    'Activity',
    'Quarter',
    'Quantity',
    'Completed',
    'Planned Cost',
    'Actual Cost',
    'Present',
    'Absent',
    'Excused',
    'Paid',
    'Unpaid',
    'Expected',
    'Collected',
    'Remaining',
  ];
  const lines = [
    headers.map(esc).join(','),
    ...report.rows.map((r) =>
      [
        r.activity.order,
        r.activity.title,
        r.activity.quarter || '',
        r.activity.quantity,
        r.activity.completedCount,
        r.activity.plannedCost ?? '',
        r.activity.actualCost ?? '',
        r.present,
        r.absent,
        r.excused,
        r.paid,
        r.unpaid,
        r.expectedAmount,
        r.collectedAmount,
        Math.max(0, r.expectedAmount - r.collectedAmount),
      ]
        .map(esc)
        .join(',')
    ),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const slug = (plan.teamName || 'Plan').replace(/[^a-zA-Z0-9]+/g, '_');
  link.download = `${slug}_Report_${report.from}_${report.to}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
