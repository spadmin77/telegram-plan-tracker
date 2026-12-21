import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { PlanActivity, PlanDocument } from '../types';
import type { Strings } from '../lib/i18n';
import { formatMoney, formatPercent, type PlanStats } from '../lib/format';
import { CategoryIcon } from './CategoryIcon';

interface Props {
  plan: PlanDocument;
  stats: PlanStats;
  t: Strings;
  canEditBudget: boolean;
  onSelectActivity: (activity: PlanActivity) => void;
  onQuickSetCost: (id: string, cost: number | null) => void;
}

export function BudgetTab({ plan, stats, t, canEditBudget, onSelectActivity, onQuickSetCost }: Props) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const ordered = [...plan.activities].sort((a, b) => a.order - b.order);
  const budgeted = [...ordered]
    .filter((a) => (a.plannedCost ?? 0) > 0)
    .sort((a, b) => (b.plannedCost ?? 0) - (a.plannedCost ?? 0));
  const tbdItems = ordered.filter((a) => a.plannedCost === null);

  const variance = stats.totalPlannedBudget - stats.totalActualSpent;
  const spentPct =
    stats.totalPlannedBudget > 0
      ? Math.min(100, Math.round((stats.totalActualSpent / stats.totalPlannedBudget) * 100))
      : 0;

  const handleQuickSave = (id: string) => {
    const raw = (drafts[id] ?? '').replace(/,/g, '').trim();
    if (!raw) return;
    const num = Number(raw);
    if (Number.isNaN(num) || num < 0) return;
    onQuickSetCost(id, Math.round(num));
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  return (
    <>
      <section className="hero-card" aria-label={t.budgetTab.title}>
        <div className="hero-eyebrow">
          <span>{t.budgetTab.title}</span>
          <span>{plan.yearLabel}</span>
        </div>
        <div className="hero-amount-label">{t.totalBudget}</div>
        <div className="hero-amount-row">
          <span className="hero-amount tabular">{formatMoney(stats.totalPlannedBudget)}</span>
          <span className="hero-currency">{plan.currencyLabel || t.currencyUnit}</span>
        </div>
        <p className="hero-org" style={{ marginTop: 6, marginBottom: 0 }}>
          {t.budgetTab.summaryNote}
        </p>

        {stats.hasAnyActual && (
          <>
            <div className="hero-progress" style={{ marginTop: 14 }}>
              <div className="hero-progress-bar">
                <div
                  className="hero-progress-fill"
                  style={{
                    width: `${spentPct}%`,
                    background: variance < 0 ? '#f87171' : '#34d399',
                  }}
                />
              </div>
            </div>
            <div className="hero-meta-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div>
                <div className="hero-stat-label">{t.actualSpent}</div>
                <div className="hero-stat-value tabular">
                  {formatMoney(stats.totalActualSpent)} {t.currencyShort}
                </div>
              </div>
              <div>
                <div className="hero-stat-label">
                  {variance < 0 ? t.overBudget : t.remainingBudget}
                </div>
                <div
                  className="hero-stat-value tabular"
                  style={{ color: variance < 0 ? '#fca5a5' : '#6ee7b7' }}
                >
                  {formatMoney(Math.abs(variance))} {t.currencyShort}
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      <div className="stats-trio">
        <div className="mini-stat">
          <div className="mini-stat-num tabular" style={{ color: 'var(--accent)' }}>
            {stats.budgetedCount}
          </div>
          <div className="mini-stat-label">{t.budgetTab.itemsBudgeted}</div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-num tabular" style={{ color: 'var(--success-text)' }}>
            {stats.freeCount}
          </div>
          <div className="mini-stat-label">{t.budgetTab.itemsFree}</div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-num tabular" style={{ color: 'var(--gold-text)' }}>
            {stats.tbdCount}
          </div>
          <div className="mini-stat-label">{t.budgetTab.itemsTbd}</div>
        </div>
      </div>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">{t.budgetTab.shareOfTotal}</h2>
        </div>
        {budgeted.length === 0 ? (
          <p className="field-hint">{t.budgetTab.noBudgetItems}</p>
        ) : (
          <div>
            {budgeted.map((item) => {
              const cost = item.plannedCost ?? 0;
              const pctNum =
                stats.totalPlannedBudget > 0 ? (cost / stats.totalPlannedBudget) * 100 : 0;
              return (
                <div
                  key={item.id}
                  className="budget-bar-item"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectActivity(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectActivity(item);
                    }
                  }}
                >
                  <div className="budget-bar-top">
                    <span className="budget-bar-name">
                      {item.order}. {item.title}
                    </span>
                    <span className="budget-bar-amount tabular">
                      {formatMoney(cost)} {t.currencyShort}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.max(2, pctNum)}%` }}
                    />
                  </div>
                  <div className="budget-bar-sub">
                    <span>{t.categories[item.category]} · {item.quantity}x</span>
                    <span className="tabular">
                      {formatPercent(cost, stats.totalPlannedBudget)}
                      {item.actualCost !== null
                        ? ` · ${t.actualSpent}: ${formatMoney(item.actualCost)} ${t.currencyShort}`
                        : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="card" id="tbd-section">
        <div className="card-header">
          <h2 className="card-title">{t.budgetTab.tbdSectionTitle}</h2>
          {tbdItems.length > 0 && (
            <span className="badge badge-tbd tabular">{tbdItems.length}</span>
          )}
        </div>
        {tbdItems.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'var(--success-text)', fontSize: 13.5, fontWeight: 600 }}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{t.budgetTab.tbdAllSet}</span>
          </div>
        ) : (
          <>
            {canEditBudget && (
              <p className="field-hint" style={{ marginTop: -4, marginBottom: 8 }}>
                {t.budgetTab.tbdSectionDesc}
              </p>
            )}
            {tbdItems.map((item) => {
              const value = drafts[item.id] ?? '';
              return (
                <div key={item.id} className="tbd-quick-row">
                  <div className="tbd-quick-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <CategoryIcon category={item.category} size={16} />
                      <div style={{ minWidth: 0 }}>
                        <div className="tbd-quick-title">
                          {item.order}. {item.title}
                        </div>
                        <div className="field-hint tabular">
                          {t.colQuantity}: {item.quantity}
                        </div>
                      </div>
                    </div>
                    {!canEditBudget && <span className="badge badge-tbd">{t.costTbd}</span>}
                  </div>
                  {canEditBudget && (
                    <div className="tbd-quick-form">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9,]*"
                        className="inline-input tabular"
                        placeholder={t.budgetTab.setCostPlaceholder}
                        aria-label={`${item.title} ${t.fields.plannedCost}`}
                        value={value}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: e.target.value.replace(/[^\d,]/g, ''),
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleQuickSave(item.id);
                        }}
                      />
                      <button
                        type="button"
                        className="primary-btn"
                        disabled={!value.trim()}
                        onClick={() => handleQuickSave(item.id)}
                      >
                        {t.budgetTab.save}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </section>
    </>
  );
}
