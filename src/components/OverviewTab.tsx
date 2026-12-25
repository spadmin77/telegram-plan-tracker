import { AlertCircle, ChevronRight, CornerDownRight, Download, FileSpreadsheet, Plus, Settings2, Upload } from 'lucide-react';
import type { Language, PlanActivity, PlanDocument, PlanSummary, TabId } from '../types';
import type { Strings } from '../lib/i18n';
import { formatMoney, type PlanStats } from '../lib/format';
import { CategoryIcon } from './CategoryIcon';
import { BudgetDonut } from './BudgetDonut';

interface Props {
  plan: PlanDocument;
  stats: PlanStats;
  t: Strings;
  lang: Language;
  telegramFirstName?: string;
  canViewBudget: boolean;
  canViewActivities: boolean;
  canManagePlan: boolean;
  subPlans: PlanSummary[];
  canAddSubPlan: boolean;
  onAddSubPlan: () => void;
  onSelectSubPlan: (planId: string) => void;
  onAddActivity: () => void;
  onEditMeta: () => void;
  onDownloadTemplate: () => void;
  onImportClick: () => void;
  onSelectActivity: (activity: PlanActivity) => void;
  onNavigateTab: (tab: TabId, filterTbd?: boolean) => void;
}

export function OverviewTab({
  plan,
  stats,
  t,
  lang,
  telegramFirstName,
  canViewBudget,
  canViewActivities,
  canManagePlan,
  subPlans,
  canAddSubPlan,
  onAddSubPlan,
  onSelectSubPlan,
  onAddActivity,
  onEditMeta,
  onDownloadTemplate,
  onImportClick,
  onSelectActivity,
  onNavigateTab,
}: Props) {
  const ordered = [...plan.activities].sort((a, b) => a.order - b.order);
  const currency = plan.currencyLabel || t.currencyUnit;

  return (
    <>
      <div className="greeting-line">
        <span>
          {telegramFirstName ? `${t.greetingPrefix}, ${telegramFirstName}` : plan.teamName}
        </span>
        {plan.sourceFileName && (
          <span className="source-pill">
            <FileSpreadsheet size={12} aria-hidden="true" />
            {plan.sourceFileName}
          </span>
        )}
      </div>

      <section className="hero-card" aria-label={t.totalBudget}>
        <div className="hero-eyebrow">
          <span>
            {t.appSubtitle} · {plan.yearLabel}
          </span>
          <span className="tabular">{stats.completionPercent}%</span>
        </div>
        {plan.organization && <p className="hero-org">{plan.organization}</p>}

        <div className="hero-amount-label">{t.totalBudget}</div>
        <div className="hero-amount-row">
          <span className="hero-amount tabular">{formatMoney(stats.totalPlannedBudget)}</span>
          <span className="hero-currency">{currency}</span>
        </div>

        <div className="hero-progress" aria-label={t.completionRate}>
          <div className="hero-progress-bar">
            <div
              className="hero-progress-fill"
              style={{ width: `${stats.completionPercent}%` }}
            />
          </div>
        </div>

        <div className="hero-meta-grid">
          <div>
            <div className="hero-stat-label">{t.totalActivities}</div>
            <div className="hero-stat-value tabular">{stats.activityCount}</div>
          </div>
          <div>
            <div className="hero-stat-label">{t.totalQuantity}</div>
            <div className="hero-stat-value tabular">{stats.totalQuantity}</div>
          </div>
          <div>
            <div className="hero-stat-label">{t.sessionsCompleted}</div>
            <div className="hero-stat-value tabular">
              {stats.completedSessions}/{stats.totalQuantity}
            </div>
          </div>
        </div>
      </section>

      {stats.tbdCount > 0 && (
        <section className="tbd-banner" role="status">
          <div className="tbd-banner-icon">
            <AlertCircle size={18} aria-hidden="true" />
          </div>
          <div className="tbd-banner-body">
            <h2 className="tbd-banner-title">{t.tbdBannerTitle}</h2>
            <p className="tbd-banner-desc">{t.tbdBannerDesc(stats.tbdCount)}</p>
            {canViewBudget && (
              <button
                type="button"
                className="tbd-banner-btn"
                onClick={() => onNavigateTab('budget', true)}
              >
                {t.reviewTbd}
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </section>
      )}

      {(subPlans.length > 0 || canAddSubPlan) && !plan.parentPlanId && (
        <section className="card compact-card">
          <div className="card-header" style={{ marginBottom: subPlans.length > 0 ? 6 : 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CornerDownRight size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden="true" />
              <h2 className="card-title">{t.hub.subPlansTitle}</h2>
            </div>
            {canAddSubPlan && (
              <button type="button" className="preset-btn primary" onClick={onAddSubPlan}>
                <Plus size={12} aria-hidden="true" />
                {t.hub.addSubPlanBtn}
              </button>
            )}
          </div>
          {subPlans.length === 0 ? (
            <p className="field-hint" style={{ margin: '6px 0 0' }}>{t.hub.subPlansEmpty}</p>
          ) : (
            <div className="mini-list">
              {subPlans.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  className="mini-row"
                  onClick={() => onSelectSubPlan(sp.id)}
                >
                  <div className="mini-row-body">
                    <div className="mini-row-title">{sp.teamName}</div>
                    <div className="mini-row-sub tabular">
                      {t.hub.activitiesCount(sp.activityCount)} · {t.roles[sp.role]}
                    </div>
                  </div>
                  <div className="mini-row-right">
                    <span className="mini-row-cost tabular">
                      {formatMoney(sp.totalPlannedBudget || 0)} {sp.currencyLabel || t.currencyShort}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {ordered.length === 0 ? (
        <section className="card empty-state">
          <div className="empty-icon">
            <FileSpreadsheet size={22} aria-hidden="true" />
          </div>
          <h2 className="empty-title">{t.planMeta.emptyPlanTitle}</h2>
          <p className="empty-desc">
            {canManagePlan ? t.planMeta.emptyPlanDesc : t.planMeta.emptyPlanUserDesc}
          </p>
          {canManagePlan && (
            <div className="btn-stack" style={{ maxWidth: 300, margin: '0 auto' }}>
              <button type="button" className="primary-btn compact-btn" onClick={onAddActivity}>
                <Plus size={16} aria-hidden="true" />
                {t.addActivity}
              </button>
              <button type="button" className="secondary-btn compact-btn" onClick={onEditMeta}>
                <Settings2 size={15} aria-hidden="true" />
                {t.planMeta.editTitle}
              </button>
              <div className="btn-row">
                <button type="button" className="secondary-btn compact-btn" onClick={onDownloadTemplate}>
                  <Download size={14} aria-hidden="true" />
                  {t.shareTab.downloadTemplateXlsx}
                </button>
                <button type="button" className="secondary-btn compact-btn" onClick={onImportClick}>
                  <Upload size={14} aria-hidden="true" />
                  {t.shareTab.importXlsx}
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <>
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">{t.budgetBreakdown}</h2>
              {canViewBudget && (
                <button type="button" className="link-btn" onClick={() => onNavigateTab('budget')}>
                  {t.viewAll}
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              )}
            </div>
            {stats.totalPlannedBudget > 0 ? (
              <BudgetDonut
                activities={ordered}
                totalBudget={stats.totalPlannedBudget}
                currencyShort={t.currencyShort}
                centerLabel={t.budgetTab.itemsBudgeted}
              />
            ) : (
              <p className="field-hint">{t.budgetTab.noBudgetItems}</p>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">{t.topActivities}</h2>
              {canViewActivities && (
                <button type="button" className="link-btn" onClick={() => onNavigateTab('activities')}>
                  {t.viewAll}
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="mini-list">
              {ordered.map((item) => {
                const isTbd = item.plannedCost === null;
                const isFree = item.plannedCost === 0;
                const displaySub =
                  lang === 'en' && item.titleEn
                    ? `${item.titleEn} · ${item.quantity}x`
                    : `${t.categories[item.category]} · ${item.quantity}x`;
                return (
                  <button
                    type="button"
                    key={item.id}
                    className="mini-row"
                    onClick={() => onSelectActivity(item)}
                  >
                    <CategoryIcon category={item.category} />
                    <div className="mini-row-body">
                      <div className="mini-row-title">
                        {item.order}. {item.title}
                      </div>
                      <div className="mini-row-sub">
                        {displaySub}
                        {item.completedCount > 0 ? ` · ${item.completedCount}/${item.quantity}` : ''}
                      </div>
                    </div>
                    <div className="mini-row-right">
                      {isTbd ? (
                        <span className="mini-row-cost tbd">{t.costTbd}</span>
                      ) : isFree ? (
                        <span className="mini-row-cost free">0 {t.currencyShort}</span>
                      ) : (
                        <span className="mini-row-cost tabular">
                          {formatMoney(item.plannedCost!)} {t.currencyShort}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </>
  );
}
