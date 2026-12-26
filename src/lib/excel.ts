import type { ActivityCategory, PlanActivity, PlanDocument } from '../types';
import { TEMPLATE_HEADERS } from '../data/initialPlan';
import { computePlanStats, guessCategory } from './format';

const VALID_CATEGORIES = new Set<ActivityCategory>([
  'worship',
  'prayer',
  'training',
  'media',
  'charity',
  'fellowship',
  'contribution',
  'other',
]);

const VALID_QUARTERS = new Set<PlanActivity['quarter']>(['', 'Q1', 'Q2', 'Q3', 'Q4']);

function fileSlug(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

export async function downloadTemplateXlsx(): Promise<void> {
  const XLSX = await import('xlsx');

  const activitiesRows: (string | number)[][] = [[...TEMPLATE_HEADERS]];
  const ws = XLSX.utils.aoa_to_sheet(activitiesRows);
  ws['!cols'] = [
    { wch: 7 },
    { wch: 32 },
    { wch: 11 },
    { wch: 15 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 10 },
    { wch: 28 },
  ];

  const guideRows: (string | number)[][] = [
    ['Column', 'Required', 'Allowed Values / Format', 'Example'],
    ['No', 'Optional', 'Positive integer row number', 1],
    ['Activity', 'Yes', 'Short activity title', 'Quarterly Planning Meeting'],
    ['Quantity', 'Yes', 'Integer >= 1 (sessions / occurrences)', 4],
    ['Planned Cost', 'Optional', 'Number >= 0, 0 = Free, leave blank = TBD', 5000],
    ['Completed', 'Optional', 'Integer from 0 up to Quantity', 0],
    ['Actual Cost', 'Optional', 'Number >= 0 (leave blank if not spent yet)', ''],
    ['Category', 'Optional', 'worship | prayer | training | media | charity | fellowship | contribution | other', 'training'],
    ['Quarter', 'Optional', 'Q1 | Q2 | Q3 | Q4 (or leave blank)', 'Q1'],
    ['Notes', 'Optional', 'Any details, dates, or coordinator', 'Main hall'],
  ];
  const guideWs = XLSX.utils.aoa_to_sheet(guideRows);
  guideWs['!cols'] = [{ wch: 15 }, { wch: 11 }, { wch: 52 }, { wch: 28 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Activities');
  XLSX.utils.book_append_sheet(wb, guideWs, 'Instructions');
  XLSX.writeFile(wb, 'Plan_Import_Template.xlsx');
}

export function downloadTemplateCsv(): void {
  const blob = new Blob(['\uFEFF' + TEMPLATE_HEADERS.join(',') + '\r\n'], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Plan_Import_Template.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportPlanToXlsx(plan: PlanDocument): Promise<void> {
  const XLSX = await import('xlsx');
  const sorted = [...plan.activities].sort((a, b) => a.order - b.order);
  const stats = computePlanStats(sorted);

  const rows: (string | number)[][] = [
    [...TEMPLATE_HEADERS],
    ...sorted.map((item) => [
      item.order,
      item.title,
      item.quantity,
      item.plannedCost === null ? '' : item.plannedCost,
      item.completedCount,
      item.actualCost === null ? '' : item.actualCost,
      item.category,
      item.quarter || '',
      item.notes,
    ]),
    [
      '',
      'Total',
      stats.totalQuantity,
      stats.totalPlannedBudget,
      stats.completedSessions,
      stats.hasAnyActual ? stats.totalActualSpent : '',
      '',
      '',
      '',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 7 },
    { wch: 34 },
    { wch: 11 },
    { wch: 15 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 10 },
    { wch: 28 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Activities');
  const name = `${fileSlug(plan.teamName, 'Plan')}_${fileSlug(plan.yearLabel, 'Export')}.xlsx`;
  XLSX.writeFile(wb, name);
}

export function exportPlanToCsv(plan: PlanDocument): void {
  const sorted = [...plan.activities].sort((a, b) => a.order - b.order);
  const stats = computePlanStats(sorted);

  const escapeCsv = (val: string | number | null | undefined): string => {
    const raw = val === null || val === undefined ? '' : String(val);
    const str = typeof val === 'string' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    TEMPLATE_HEADERS.map(escapeCsv).join(','),
    ...sorted.map((item) =>
      [
        item.order,
        item.title,
        item.quantity,
        item.plannedCost === null ? '' : item.plannedCost,
        item.completedCount,
        item.actualCost === null ? '' : item.actualCost,
        item.category,
        item.quarter || '',
        item.notes,
      ]
        .map(escapeCsv)
        .join(',')
    ),
    [
      '',
      'Total',
      stats.totalQuantity,
      stats.totalPlannedBudget,
      stats.completedSessions,
      stats.hasAnyActual ? stats.totalActualSpent : '',
      '',
      '',
      '',
    ]
      .map(escapeCsv)
      .join(','),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileSlug(plan.teamName, 'Plan')}_${fileSlug(plan.yearLabel, 'Export')}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function parseNumericCell(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && !Number.isNaN(val)) return Math.max(0, val);
  const cleaned = String(val).replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isNaN(num) ? null : Math.max(0, num);
}

export async function importActivitiesFromFile(file: File): Promise<{
  title?: string;
  activities: PlanActivity[];
}> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const preferredSheet =
    wb.SheetNames.find((name) => name.toLowerCase() === 'activities') ||
    wb.SheetNames.find((name) => name.toLowerCase() !== 'instructions') ||
    wb.SheetNames[0];
  if (!preferredSheet) throw new Error('Empty workbook');
  const ws = wb.Sheets[preferredSheet];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  let title: string | undefined;
  let headerRowIdx = -1;

  for (let i = 0; i < Math.min(grid.length, 8); i++) {
    const row = grid[i] as unknown[];
    const joined = row.map((c) => String(c || '').trim().toLowerCase()).join(' ');
    if (
      joined.includes('activity') ||
      joined.includes('planned cost') ||
      joined.includes('hojii') ||
      joined.includes('baasii') ||
      joined.includes('t. lakk') ||
      joined.includes("baay'ina")
    ) {
      headerRowIdx = i;
      break;
    }
    if (!title && i === 0 && joined.length > 6) {
      const firstNonEmpty = row.find((c) => String(c || '').trim().length > 0);
      if (firstNonEmpty) title = String(firstNonEmpty).trim();
    }
  }

  const startRow = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;

  let noCol = 0;
  let titleCol = 1;
  let qtyCol = 2;
  let costCol = 3;
  let doneCol = -1;
  let actualCol = -1;
  let categoryCol = -1;
  let quarterCol = -1;
  let notesCol = -1;

  if (headerRowIdx >= 0) {
    const headerRow = grid[headerRowIdx] as unknown[];
    headerRow.forEach((cell, idx) => {
      const h = String(cell || '').trim().toLowerCase();
      if (!h) return;
      if (h.includes('lakk') || h === 'no' || h === '#') noCol = idx;
      else if (h.includes('hojii') || h.includes('activity') || h.includes('task')) titleCol = idx;
      else if (h.includes('baay') || h.includes('qty') || h.includes('quantity') || h.includes('count')) qtyCol = idx;
      else if (h.includes('dhugaa') || h.includes('actual')) actualCol = idx;
      else if (h.includes('baasii') || h.includes('cost') || h.includes('budget') || h.includes('planned')) costCol = idx;
      else if (h.includes('raaww') || h.includes('done') || h.includes('completed')) doneCol = idx;
      else if (h.includes('category') || h.includes('gosa')) categoryCol = idx;
      else if (h.includes('quarter') || h.includes('kurmaana')) quarterCol = idx;
      else if (h.includes('yaadannoo') || h.includes('note')) notesCol = idx;
    });
  }

  const activities: PlanActivity[] = [];

  for (let r = startRow; r < grid.length; r++) {
    const row = grid[r] as unknown[];
    const rawTitle = String(row[titleCol] ?? '').trim();
    if (!rawTitle) continue;
    const lowerTitle = rawTitle.toLowerCase();
    if (lowerTitle.includes('waliigalaa') || lowerTitle === 'total' || lowerTitle === 'grand total') {
      continue;
    }

    const orderNum = parseNumericCell(row[noCol]);
    const qtyNum = parseNumericCell(row[qtyCol]);
    const quantity = qtyNum !== null && qtyNum > 0 ? Math.round(qtyNum) : 1;
    const costNum = parseNumericCell(row[costCol]);
    const doneNum = doneCol >= 0 ? parseNumericCell(row[doneCol]) : null;
    const actualNum = actualCol >= 0 ? parseNumericCell(row[actualCol]) : null;
    const rawCat =
      categoryCol >= 0 ? String(row[categoryCol] ?? '').trim().toLowerCase() : '';
    const category: ActivityCategory = VALID_CATEGORIES.has(rawCat as ActivityCategory)
      ? (rawCat as ActivityCategory)
      : guessCategory(rawTitle);
    const rawQuarter =
      quarterCol >= 0 ? String(row[quarterCol] ?? '').trim().toUpperCase() : '';
    const quarter: PlanActivity['quarter'] = VALID_QUARTERS.has(
      rawQuarter as PlanActivity['quarter']
    )
      ? (rawQuarter as PlanActivity['quarter'])
      : '';
    const notesVal = notesCol >= 0 ? String(row[notesCol] ?? '').trim() : '';

    activities.push({
      id: `imp-${Date.now()}-${r}`,
      order: orderNum !== null && orderNum > 0 ? Math.round(orderNum) : activities.length + 1,
      title: rawTitle,
      quantity,
      completedCount: doneNum !== null ? Math.min(quantity, Math.round(doneNum)) : 0,
      plannedCost: costNum,
      actualCost: actualNum,
      category,
      notes: notesVal,
      quarter,
    });
  }

  if (activities.length === 0) {
    throw new Error('No activity rows found');
  }

  return { title, activities };
}
