import type { PlanActivity, PlanDocument } from '../types';
import { EXCEL_HEADERS } from '../data/initialPlan';
import { computePlanStats, guessCategory } from './format';

export async function exportPlanToXlsx(plan: PlanDocument): Promise<void> {
  const XLSX = await import('xlsx');
  const sorted = [...plan.activities].sort((a, b) => a.order - b.order);
  const stats = computePlanStats(sorted);

  const rows: (string | number | null)[][] = [
    [plan.title],
    [
      EXCEL_HEADERS.no,
      EXCEL_HEADERS.activity,
      EXCEL_HEADERS.quantity,
      EXCEL_HEADERS.cost,
      'Raawwatame',
      'Baasii Dhugaa',
      'Yaadannoo',
    ],
    ...sorted.map((item) => [
      item.order,
      item.title,
      item.quantity,
      item.plannedCost === null ? '' : item.plannedCost,
      item.completedCount,
      item.actualCost === null ? '' : item.actualCost,
      item.notes,
    ]),
    [
      '',
      EXCEL_HEADERS.total,
      stats.totalQuantity,
      stats.totalPlannedBudget,
      stats.completedSessions,
      stats.hasAnyActual ? stats.totalActualSpent : '',
      '',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 6 } }];
  ws['!cols'] = [
    { wch: 9 },
    { wch: 36 },
    { wch: 11 },
    { wch: 20 },
    { wch: 13 },
    { wch: 16 },
    { wch: 28 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  XLSX.writeFile(wb, `Karoora_Beriyaansii_${plan.yearLabel}.xlsx`);
}

export function exportPlanToCsv(plan: PlanDocument): void {
  const sorted = [...plan.activities].sort((a, b) => a.order - b.order);
  const stats = computePlanStats(sorted);

  const escapeCsv = (val: string | number | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    [EXCEL_HEADERS.no, EXCEL_HEADERS.activity, EXCEL_HEADERS.quantity, EXCEL_HEADERS.cost, 'Raawwatame', 'Baasii Dhugaa', 'Yaadannoo']
      .map(escapeCsv)
      .join(','),
    ...sorted.map((item) =>
      [
        item.order,
        item.title,
        item.quantity,
        item.plannedCost === null ? '' : item.plannedCost,
        item.completedCount,
        item.actualCost === null ? '' : item.actualCost,
        item.notes,
      ]
        .map(escapeCsv)
        .join(',')
    ),
    ['', EXCEL_HEADERS.total, stats.totalQuantity, stats.totalPlannedBudget, stats.completedSessions, stats.hasAnyActual ? stats.totalActualSpent : '', '']
      .map(escapeCsv)
      .join(','),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Karoora_Beriyaansii_${plan.yearLabel}.csv`;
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
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) throw new Error('Empty workbook');
  const ws = wb.Sheets[firstSheetName];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  let title: string | undefined;
  let headerRowIdx = -1;

  for (let i = 0; i < Math.min(grid.length, 8); i++) {
    const row = grid[i] as unknown[];
    const joined = row.map((c) => String(c || '').trim().toLowerCase()).join(' ');
    if (!title && i === 0 && joined.length > 10 && !joined.includes('t. lakk')) {
      const firstNonEmpty = row.find((c) => String(c || '').trim().length > 0);
      if (firstNonEmpty) title = String(firstNonEmpty).trim();
    }
    if (
      joined.includes('hojii') ||
      joined.includes('baasii') ||
      joined.includes('activity') ||
      joined.includes('t. lakk') ||
      joined.includes("baay'ina")
    ) {
      headerRowIdx = i;
      break;
    }
  }

  const startRow = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;

  // Detect column indices from header row (handles merged columns like A, B:D, E, F:G)
  let noCol = 0;
  let titleCol = 1;
  let qtyCol = 2;
  let costCol = 3;
  let doneCol = -1;
  let actualCol = -1;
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
      else if (h.includes('baasii') || h.includes('cost') || h.includes('budget') || h.includes('qarshii')) costCol = idx;
      else if (h.includes('raaww') || h.includes('done') || h.includes('completed')) doneCol = idx;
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
    const costNum = parseNumericCell(row[costCol]);
    const doneNum = doneCol >= 0 ? parseNumericCell(row[doneCol]) : null;
    const actualNum = actualCol >= 0 ? parseNumericCell(row[actualCol]) : null;
    const notesVal = notesCol >= 0 ? String(row[notesCol] ?? '').trim() : '';

    activities.push({
      id: `imp-${Date.now()}-${r}`,
      order: orderNum !== null && orderNum > 0 ? Math.round(orderNum) : activities.length + 1,
      title: rawTitle,
      quantity: qtyNum !== null && qtyNum > 0 ? Math.round(qtyNum) : 1,
      completedCount:
        doneNum !== null ? Math.min(Math.round(qtyNum ?? 1), Math.round(doneNum)) : 0,
      plannedCost: costNum,
      actualCost: actualNum,
      category: guessCategory(rawTitle),
      notes: notesVal,
      quarter: '',
    });
  }

  if (activities.length === 0) {
    throw new Error('No activity rows found');
  }

  return { title, activities };
}
