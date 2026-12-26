import { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  LayoutGrid,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  ActivitiesViewMode,
  ActivityCategory,
  ActivityFilter,
  Language,
  PlanActivity,
  PlanDocument,
} from '../types';
import type { Strings } from '../lib/i18n';
import { formatHumanDate, formatMoney, getMemberParticipation, type PlanStats } from '../lib/format';
import { CategoryIcon } from './CategoryIcon';

interface Props {
  plan: PlanDocument;
  stats: PlanStats;
  t: Strings;
  lang: Language;
  searchQuery: string;
  filter: ActivityFilter;
  viewMode: ActivitiesViewMode;
  canCreate: boolean;
  canTrackProgress: boolean;
  currentUserId?: string;
  onSearchChange: (q: string) => void;
  onFilterChange: (f: ActivityFilter) => void;
  onViewModeChange: (m: ActivitiesViewMode) => void;
  onSelectActivity: (a: PlanActivity) => void;
  onAddActivity: () => void;
  onDownloadTemplate: () => void;
  onImportClick: () => void;
  onAdjustCompleted: (id: string, delta: number) => void;
  onOpenAttendance: (a: PlanActivity) => void;
}

export function ActivitiesTab({
  plan,
  stats,
  t,
  lang,
  searchQuery,
  filter,
  viewMode,
  canCreate,
  canTrackProgress,
  currentUserId,
  onSearchChange,
  onFilterChange,
  onViewModeChange,
  onSelectActivity,
  onAddActivity,
  onDownloadTemplate,
  onImportClick,
  onAdjustCompleted,
  onOpenAttendance,
}: Props) {
  const ordered = [...plan.activities].sort((a, b) => a.order - b.order);
  const [catFilter, setCatFilter] = useState<ActivityCategory | 'all'>('all');
  const [quarterFilter, setQuarterFilter] = useState<'all' | 'Q1' | 'Q2' | 'Q3' | 'Q4'>('all');
  const [trackFilter, setTrackFilter] = useState<'all' | 'attendance' | 'contribution'>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const filterWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filterOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [filterOpen]);

  const activeFilterCount =
    (filter !== 'all' ? 1 : 0) +
    (trackFilter !== 'all' ? 1 : 0) +
    (quarterFilter !== 'all' ? 1 : 0) +
    (catFilter !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    onFilterChange('all');
    setTrackFilter('all');
    setQuarterFilter('all');
    setCatFilter('all');
  };

  const filtered = ordered.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const hitTitle = item.title.toLowerCase().includes(q);
      const hitEn = (item.titleEn || '').toLowerCase().includes(q);
      const hitCat = t.categories[item.category].toLowerCase().includes(q);
      if (!hitTitle && !hitEn && !hitCat) return false;
    }
    if (catFilter !== 'all' && item.category !== catFilter) return false;
    if (quarterFilter !== 'all' && item.quarter !== quarterFilter) return false;
    if (trackFilter === 'attendance' && !item.attendanceEnabled) return false;
    if (
      trackFilter === 'contribution' &&
      item.category !== 'contribution' &&
      !(item.contributionAmount && item.contributionAmount > 0)
    ) {
      return false;
    }
    switch (filter) {
      case 'budgeted':
        return (item.plannedCost ?? 0) > 0;
      case 'free':
        return item.plannedCost === 0;
      case 'tbd':
        return item.plannedCost === null;
      case 'completed':
        return item.quantity > 0 && item.completedCount >= item.quantity;
      default:
        return true;
    }
  });

  const activeCategories = [...new Set(ordered.map((a) => a.category))];
  const activeQuarters = (['Q1', 'Q2', 'Q3', 'Q4'] as const).filter((qr) =>
    ordered.some((a) => a.quarter === qr)
  );

  const filters: { id: ActivityFilter; label: string; count: number }[] = [
    { id: 'all', label: t.filters.all, count: stats.activityCount },
    { id: 'budgeted', label: t.filters.budgeted, count: stats.budgetedCount },
    { id: 'tbd', label: t.filters.tbd, count: stats.tbdCount },
    { id: 'free', label: t.filters.free, count: stats.freeCount },
    { id: 'completed', label: t.filters.completed, count: stats.completedActivities },
  ];

  const filteredTotalBudget = filtered.reduce(
    (sum, item) => sum + (item.plannedCost !== null ? item.plannedCost : 0),
    0
  );
  const filteredTotalQty = filtered.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <>
      <div className="toolbar-row">
        <div className="search-box">
          <Search size={16} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            className="search-input"
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <div className="filter-menu-wrap" ref={filterWrapRef}>
          <button
            type="button"
            className={`filter-toggle-btn ${activeFilterCount > 0 || filterOpen ? 'active' : ''}`}
            aria-expanded={filterOpen}
            aria-haspopup="menu"
            aria-label={lang === 'om' ? 'Calaltuu' : 'Filter'}
            onClick={() => setFilterOpen((prev) => !prev)}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>{lang === 'om' ? 'Calali' : 'Filter'}</span>
            {activeFilterCount > 0 && (
              <span className="filter-toggle-badge tabular">{activeFilterCount}</span>
            )}
          </button>

          {filterOpen && (
            <div className="filter-dropdown" role="menu" aria-label="Activity filters">
              <div className="filter-dropdown-head">
                <span className="filter-dropdown-title">
                  {lang === 'om' ? 'Calaltuu' : 'Filters'}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      className="filter-reset-link"
                      onClick={resetAllFilters}
                    >
                      {t.resetFilters}
                    </button>
                  )}
                  <button
                    type="button"
                    className="filter-close-btn"
                    aria-label={t.close}
                    onClick={() => setFilterOpen(false)}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="filter-dropdown-group">
                <div className="filter-dropdown-label">
                  {lang === 'om' ? 'Haala' : 'Status'}
                </div>
                <div className="filter-dropdown-options">
                  {filters.map((f) => (
                    <button
                      type="button"
                      key={f.id}
                      className={`filter-chip ${filter === f.id ? 'active' : ''}`}
                      onClick={() => onFilterChange(f.id)}
                    >
                      <span>{f.label}</span>
                      <span className="chip-count tabular">{f.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="filter-dropdown-group">
                <div className="filter-dropdown-label">
                  {lang === 'om' ? 'Hordoffii' : 'Tracking'}
                </div>
                <div className="filter-dropdown-options">
                  <button
                    type="button"
                    className={`filter-chip ${trackFilter === 'attendance' ? 'active' : ''}`}
                    onClick={() =>
                      setTrackFilter((p) => (p === 'attendance' ? 'all' : 'attendance'))
                    }
                  >
                    {t.attendance.openBtn}
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${trackFilter === 'contribution' ? 'active' : ''}`}
                    onClick={() =>
                      setTrackFilter((p) => (p === 'contribution' ? 'all' : 'contribution'))
                    }
                  >
                    {t.categories.contribution}
                  </button>
                </div>
              </div>

              {activeQuarters.length > 0 && (
                <div className="filter-dropdown-group">
                  <div className="filter-dropdown-label">
                    {lang === 'om' ? 'Kurmaana' : 'Quarter'}
                  </div>
                  <div className="filter-dropdown-options">
                    {activeQuarters.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        className={`filter-chip ${quarterFilter === qr ? 'active' : ''}`}
                        onClick={() => setQuarterFilter((p) => (p === qr ? 'all' : qr))}
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeCategories.length > 0 && (
                <div className="filter-dropdown-group">
                  <div className="filter-dropdown-label">
                    {lang === 'om' ? 'Gosa' : 'Category'}
                  </div>
                  <div className="filter-dropdown-options">
                    {activeCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`filter-chip ${catFilter === cat ? 'active' : ''}`}
                        onClick={() => setCatFilter((p) => (p === cat ? 'all' : cat))}
                      >
                        {t.categories[cat]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="view-switch" role="group" aria-label="View mode">
          <button
            type="button"
            className={`view-btn ${viewMode === 'cards' ? 'active' : ''}`}
            aria-label={t.viewCards}
            aria-pressed={viewMode === 'cards'}
            onClick={() => onViewModeChange('cards')}
          >
            <LayoutGrid size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`view-btn ${viewMode === 'table' ? 'active' : ''}`}
            aria-label={t.viewTable}
            aria-pressed={viewMode === 'table'}
            onClick={() => onViewModeChange('table')}
          >
            <Table2 size={17} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="add-bar">
        <span className="section-meta tabular">
          {filtered.length} / {stats.activityCount} · {formatMoney(filteredTotalBudget)}{' '}
          {t.currencyShort}
        </span>
        {canCreate ? (
          <button type="button" className="primary-btn" onClick={onAddActivity}>
            <Plus size={16} aria-hidden="true" />
            {t.addActivity}
          </button>
        ) : (
          <span className="badge badge-neutral">{t.auth.readOnlyHint}</span>
        )}
      </div>

      {stats.activityCount === 0 ? (
        <div className="card empty-state">
          <div className="empty-icon">
            <FileSpreadsheet size={22} aria-hidden="true" />
          </div>
          <h3 className="empty-title">{t.planMeta.emptyPlanTitle}</h3>
          <p className="empty-desc">
            {canCreate ? t.planMeta.emptyPlanDesc : t.planMeta.emptyPlanUserDesc}
          </p>
          {canCreate && (
            <div className="btn-row" style={{ maxWidth: 300, margin: '0 auto' }}>
              <button type="button" className="secondary-btn compact-btn" onClick={onDownloadTemplate}>
                <Download size={14} aria-hidden="true" />
                {t.shareTab.downloadTemplateXlsx}
              </button>
              <button type="button" className="secondary-btn compact-btn" onClick={onImportClick}>
                <Upload size={14} aria-hidden="true" />
                {t.shareTab.importXlsx}
              </button>
            </div>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-icon">
            <Search size={22} aria-hidden="true" />
          </div>
          <h3 className="empty-title">{t.noResultsTitle}</h3>
          <p className="empty-desc">{t.noResultsDesc}</p>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              onSearchChange('');
              resetAllFilters();
            }}
          >
            {t.resetFilters}
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <div className="card excel-card">
          <div className="excel-title-bar">{plan.title}</div>
          <div className="excel-scroll">
            <table className="excel-table">
              <thead>
                <tr>
                  <th className="center">{t.colNo}</th>
                  <th>{t.colActivity}</th>
                  <th className="num col-qty">{t.colQuantity}</th>
                  <th className="num col-cost">{t.colCost}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onSelectActivity(item)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectActivity(item);
                      }
                    }}
                  >
                    <td className="center tabular">{item.order}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.title}</div>
                      {lang === 'en' && item.titleEn && (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {item.titleEn}
                        </div>
                      )}
                    </td>
                    <td className="num col-qty tabular">{item.quantity}</td>
                    <td className="num col-cost tabular">
                      {item.plannedCost === null ? (
                        <span className="badge badge-tbd" style={{ fontSize: 10.5, padding: '2px 6px' }}>
                          {t.costTbd}
                        </span>
                      ) : (
                        formatMoney(item.plannedCost)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td />
                  <td>{t.colTotal}</td>
                  <td className="num col-qty tabular">{filteredTotalQty}</td>
                  <td className="num col-cost tabular">{formatMoney(filteredTotalBudget)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <div className="activity-list">
          {filtered.map((item) => {
            const pct =
              item.quantity > 0 ? Math.min(100, Math.round((item.completedCount / item.quantity) * 100)) : 0;
            const isDone = item.quantity > 0 && item.completedCount >= item.quantity;

            return (
              <article
                key={item.id}
                className={`activity-card ${isDone ? 'is-done' : ''}`}
              >
                <button
                  type="button"
                  className="activity-card-top"
                  onClick={() => onSelectActivity(item)}
                >
                  <CategoryIcon category={item.category} />
                  <div className="activity-title-block">
                    <div className="activity-title-row">
                      <span className="order-num tabular">#{item.order}</span>
                      <span className="activity-title">{item.title}</span>
                    </div>
                    {lang === 'en' && item.titleEn && (
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 5 }}>
                        {item.titleEn}
                      </div>
                    )}
                    <div className="activity-badges">
                      <span className="badge badge-neutral tabular">
                        {t.colQuantity}: {item.quantity}
                      </span>
                      <span className="badge badge-neutral">{t.categories[item.category]}</span>
                      {item.quarter && <span className="badge badge-accent">{item.quarter}</span>}
                      {item.activityDate && (
                        <span className="badge badge-neutral tabular">
                          {formatHumanDate(item.activityDate)}
                        </span>
                      )}
                      {item.completedDates && item.completedDates.length > 0 && (
                        <span className="badge badge-free tabular">
                          {lang === 'om' ? 'Xumurame: ' : 'Marked: '}
                          {formatHumanDate(item.completedDates[item.completedDates.length - 1])}
                        </span>
                      )}
                      {item.contributionAmount && item.contributionAmount > 0 ? (
                        <span className="badge badge-tbd tabular">
                          {formatMoney(item.contributionAmount)} {plan.currencyLabel || t.currencyShort}
                        </span>
                      ) : null}
                      {item.attendanceEnabled && (
                        <span className="badge badge-accent">
                          <UserCheck size={10} aria-hidden="true" />
                          {item.category === 'contribution' || (item.contributionAmount && item.contributionAmount > 0)
                            ? t.attendance.contribBtn
                            : t.attendance.openBtn}
                        </span>
                      )}
                      {(() => {
                        const my = getMemberParticipation(item, currentUserId);
                        if (!my) return null;
                        const isContribItem =
                          item.category === 'contribution' ||
                          Boolean(item.contributionAmount && item.contributionAmount > 0);
                        if (my.recorded === 0) {
                          return (
                            <span className="badge badge-neutral tabular">
                              {lang === 'om' ? `Koo: 0/${my.totalSessions}` : `My: 0/${my.totalSessions}`}
                            </span>
                          );
                        }
                        if (isContribItem) {
                          const amtLabel =
                            my.paidAmount > 0
                              ? ` · ${formatMoney(my.paidAmount)} ${plan.currencyLabel || t.currencyShort}`
                              : '';
                          return (
                            <span className={`badge tabular ${my.paid > 0 ? 'badge-free' : 'badge-blocked'}`}>
                              {lang === 'om'
                                ? `Buusii koo: ${my.paid}/${my.totalSessions}${amtLabel}`
                                : `My: ${my.paid}/${my.totalSessions} paid${amtLabel}`}
                            </span>
                          );
                        }
                        return (
                          <span className={`badge tabular ${my.absent > 0 ? 'badge-tbd' : 'badge-free'}`}>
                            {lang === 'om'
                              ? `Hordoffii koo: ${my.present}/${my.totalSessions}`
                              : `My: ${my.present}/${my.totalSessions} present`}
                          </span>
                        );
                      })()}
                      {item.plannedCost === null && (
                        <span className="badge badge-tbd">{t.costTbd}</span>
                      )}
                      {item.plannedCost === 0 && (
                        <span className="badge badge-free">{t.costFree}</span>
                      )}
                    </div>
                  </div>
                  <div className="activity-cost-col">
                    {item.plannedCost !== null && item.plannedCost > 0 ? (
                      <>
                        <div className="activity-cost-val tabular">
                          {formatMoney(item.plannedCost)}
                        </div>
                        <div className="activity-cost-unit">{t.currencyUnit}</div>
                      </>
                    ) : item.plannedCost === 0 ? (
                      <div className="activity-cost-val tabular" style={{ color: 'var(--success-text)' }}>
                        0
                      </div>
                    ) : (
                      <div
                        className="activity-cost-val"
                        style={{ color: 'var(--gold-text)', fontSize: 13 }}
                      >
                        —
                      </div>
                    )}
                  </div>
                </button>

                <div className="activity-card-footer">
                  <div className="progress-inline">
                    <div className="progress-inline-label">
                      <span>
                        {isDone
                          ? t.statusLabels.done
                          : item.completedCount > 0
                            ? t.statusLabels.inProgress
                            : t.statusLabels.planned}
                      </span>
                      <span className="tabular">
                        {item.completedCount}/{item.quantity} ({pct}%)
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className={`progress-fill ${isDone ? 'done' : ''}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {item.attendanceEnabled && (
                    <button
                      type="button"
                      className="preset-btn primary"
                      style={{ height: 28, padding: '0 9px', flexShrink: 0 }}
                      onClick={() => onOpenAttendance(item)}
                    >
                      <UserCheck size={12} aria-hidden="true" />
                      {item.category === 'contribution'
                        ? t.attendance.contribBtn
                        : t.attendance.openBtn}
                    </button>
                  )}

                  {canTrackProgress && !item.attendanceEnabled && (
                    <div className="stepper">
                      <button
                        type="button"
                        className="step-btn"
                        aria-label={t.undoSession}
                        disabled={item.completedCount <= 0}
                        onClick={() => onAdjustCompleted(item.id, -1)}
                      >
                        <Minus size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="step-btn plus"
                        aria-label={t.markSessionDone}
                        disabled={item.completedCount >= item.quantity}
                        onClick={() => onAdjustCompleted(item.id, 1)}
                      >
                        <Plus size={15} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
