import type { PlanDocument } from '../types';

export const TEMPLATE_HEADERS = [
  'No',
  'Activity',
  'Quantity',
  'Planned Cost',
  'Completed',
  'Actual Cost',
  'Category',
  'Quarter',
  'Notes',
] as const;

export function createBlankPlan(): PlanDocument {
  const year = String(new Date().getFullYear());
  return {
    version: 1,
    title: `My Plan (${year})`,
    organization: '',
    teamName: 'My Plan',
    yearLabel: year,
    sourceFileName: '',
    currencyLabel: 'ETB',
    updatedAt: new Date().toISOString(),
    activities: [],
  };
}
