import type { ActivityCategory, Language, PlanActivity, PlanDocument } from '../types';

export function formatMoney(value: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatHumanDate(raw?: string | null): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export interface MemberParticipationSummary {
  totalSessions: number;
  recorded: number;
  present: number;
  absent: number;
  excused: number;
  paid: number;
  unpaid: number;
  paidAmount: number;
}

export function getMemberParticipation(
  activity: PlanActivity,
  userId?: string
): MemberParticipationSummary | null {
  if (!activity.attendanceEnabled || !userId) return null;
  const recs = activity.attendanceRecords || {};
  let recorded = 0;
  let present = 0;
  let absent = 0;
  let excused = 0;
  let paid = 0;
  let unpaid = 0;
  let paidAmount = 0;

  for (const entries of Object.values(recs)) {
    const mine = entries?.[userId];
    if (!mine) continue;
    recorded += 1;
    if (mine.status === 'present') present += 1;
    else if (mine.status === 'absent') absent += 1;
    else if (mine.status === 'excused') excused += 1;
    else if (mine.status === 'paid') {
      paid += 1;
      if (typeof mine.amount === 'number' && mine.amount > 0) paidAmount += mine.amount;
    } else if (mine.status === 'unpaid') unpaid += 1;
  }

  return {
    totalSessions: Math.max(1, activity.quantity),
    recorded,
    present,
    absent,
    excused,
    paid,
    unpaid,
    paidAmount,
  };
}

export function getUserInitials(firstName: string, lastName?: string): string {
  const f = (firstName.match(/[A-Za-z0-9]/) || [''])[0];
  const l = ((lastName || '').match(/[A-Za-z0-9]/) || [''])[0];
  return (f + l).toUpperCase() || 'TG';
}

export function formatPercent(part: number, total: number): string {
  if (total <= 0) return '0%';
  const pct = (part / total) * 100;
  if (pct > 0 && pct < 1) return '<1%';
  return `${pct.toFixed(pct % 1 === 0 ? 0 : 1)}%`;
}

export interface PlanStats {
  activityCount: number;
  totalQuantity: number;
  completedSessions: number;
  completedActivities: number;
  totalPlannedBudget: number;
  totalActualSpent: number;
  hasAnyActual: boolean;
  budgetedCount: number;
  freeCount: number;
  tbdCount: number;
  completionPercent: number;
}

export function computePlanStats(activities: PlanActivity[]): PlanStats {
  let totalQuantity = 0;
  let completedSessions = 0;
  let completedActivities = 0;
  let totalPlannedBudget = 0;
  let totalActualSpent = 0;
  let hasAnyActual = false;
  let budgetedCount = 0;
  let freeCount = 0;
  let tbdCount = 0;

  for (const item of activities) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const done = Math.min(qty, Math.max(0, Number(item.completedCount) || 0));
    totalQuantity += qty;
    completedSessions += done;
    if (qty > 0 && done >= qty) completedActivities += 1;

    if (item.plannedCost === null) {
      tbdCount += 1;
    } else if (item.plannedCost === 0) {
      freeCount += 1;
    } else {
      budgetedCount += 1;
      totalPlannedBudget += item.plannedCost;
    }

    if (item.actualCost !== null && !Number.isNaN(item.actualCost)) {
      hasAnyActual = true;
      totalActualSpent += item.actualCost;
    }
  }

  return {
    activityCount: activities.length,
    totalQuantity,
    completedSessions,
    completedActivities,
    totalPlannedBudget,
    totalActualSpent,
    hasAnyActual,
    budgetedCount,
    freeCount,
    tbdCount,
    completionPercent: totalQuantity > 0 ? Math.round((completedSessions / totalQuantity) * 100) : 0,
  };
}

export function guessCategory(title: string): ActivityCategory {
  const lower = title.toLowerCase();
  if (lower.includes('dilbata') || lower.includes('tajaajila') || lower.includes('faarf')) return 'worship';
  if (lower.includes('sooma') || lower.includes('kadhata') || lower.includes('kadhanna') || lower.includes('bulmaata')) return 'prayer';
  if (lower.includes('leenjii') || lower.includes('barnoota') || lower.includes('train')) return 'training';
  if (lower.includes('video') || lower.includes('clip') || lower.includes('media') || lower.includes('audio')) return 'media';
  if (lower.includes('gargaarsa') || lower.includes('qalleey') || lower.includes('charity') || lower.includes('help')) return 'charity';
  if (lower.includes('tokkumma') || lower.includes('fellowship') || lower.includes('wali wajjin')) return 'fellowship';
  if (lower.includes('buusii') || lower.includes('contribution') || lower.includes('dues') || lower.includes('tithe')) return 'contribution';
  return 'other';
}

export function buildTelegramSummaryText(plan: PlanDocument, lang: Language): string {
  const stats = computePlanStats(plan.activities);
  const currency = plan.currencyLabel || (lang === 'om' ? 'Qarshii' : 'ETB');
  const heading = plan.title?.trim() || plan.teamName?.trim() || (lang === 'om' ? 'Karoora' : 'Plan');
  const lines: string[] = [heading];

  if (plan.activities.length === 0) {
    lines.push(lang === 'om' ? 'Hojiiwwan hin galmoofne.' : 'No activities yet.');
    return lines.join('\n');
  }

  lines.push('─────────────────────');

  const sorted = [...plan.activities].sort((a, b) => a.order - b.order);
  for (const item of sorted) {
    const costLabel =
      item.plannedCost === null
        ? lang === 'om'
          ? 'Hin murtoofne'
          : 'TBD'
        : item.plannedCost === 0
          ? lang === 'om'
            ? `0 ${currency} (Bilisaa)`
            : `0 ${currency} (Free)`
          : `${formatMoney(item.plannedCost)} ${currency}`;
    const progressSuffix =
      item.completedCount > 0 ? ` [${item.completedCount}/${item.quantity}]` : '';
    lines.push(`${item.order}. ${item.title} (${item.quantity}x) — ${costLabel}${progressSuffix}`);
  }

  lines.push('─────────────────────');
  lines.push(
    `${lang === 'om' ? 'Baasii Waliigalaa' : 'Total Budget'}: ${formatMoney(stats.totalPlannedBudget)} ${currency}`
  );
  lines.push(
    `${lang === 'om' ? "Baay'ina Waliigalaa" : 'Total Sessions'}: ${stats.totalQuantity} (${lang === 'om' ? 'Raawwatame' : 'Done'}: ${stats.completedSessions})`
  );
  if (stats.tbdCount > 0) {
    lines.push(
      lang === 'om'
        ? `Hubachiisa: Hojiiwwan ${stats.tbdCount} baasiin isaanii hin murtoofne.`
        : `Note: ${stats.tbdCount} item(s) still need cost estimates.`
    );
  }
  return lines.join('\n');
}
