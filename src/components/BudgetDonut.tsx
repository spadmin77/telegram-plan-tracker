import type { PlanActivity } from '../types';
import { formatMoney, formatPercent } from '../lib/format';

const SEGMENT_COLORS = ['#1D5BA8', '#C98A12', '#0D9468', '#7E3AF2', '#D9534F', '#64748B'];

interface Props {
  activities: PlanActivity[];
  totalBudget: number;
  currencyShort: string;
  centerLabel: string;
}

export function BudgetDonut({ activities, totalBudget, currencyShort, centerLabel }: Props) {
  const budgeted = [...activities]
    .filter((a) => (a.plannedCost ?? 0) > 0)
    .sort((a, b) => (b.plannedCost ?? 0) - (a.plannedCost ?? 0));

  const size = 112;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="donut-layout">
      <div className="donut-wrap">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={centerLabel}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth={stroke}
          />
          {totalBudget > 0 &&
            budgeted.map((item, idx) => {
              const value = item.plannedCost ?? 0;
              const fraction = value / totalBudget;
              const dashLength = Math.max(2, fraction * circumference);
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += fraction * circumference;
              return (
                <circle
                  key={item.id}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={SEGMENT_COLORS[idx % SEGMENT_COLORS.length]}
                  strokeWidth={stroke}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
              );
            })}
        </svg>
        <div className="donut-center">
          <div className="donut-center-value tabular">{budgeted.length}</div>
          <div className="donut-center-label">{centerLabel}</div>
        </div>
      </div>

      <div className="donut-legend">
        {budgeted.map((item, idx) => {
          const val = item.plannedCost ?? 0;
          return (
            <div className="legend-item" key={item.id}>
              <div className="legend-left">
                <span
                  className="legend-dot"
                  style={{ background: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
                />
                <span className="legend-name">{item.title}</span>
              </div>
              <span className="legend-val tabular">
                {formatPercent(val, totalBudget)} · {formatMoney(val)} {currencyShort}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
