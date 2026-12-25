import { useEffect, useState } from 'react';
import { ArrowRight, BarChart3, CheckCircle2, ClipboardList, KeyRound, X } from 'lucide-react';
import type { Language, TabId } from '../types';

interface Props {
  lang: Language;
  onNavigate?: (tab: TabId) => void;
  onOpenSwitcher?: () => void;
  onClose: () => void;
}

const STEPS = {
  en: [
    {
      icon: KeyRound,
      tab: 'overview' as TabId,
      cta: 'Open Plans',
      title: '1. Join or Create a Plan',
      desc: 'Enter an invite code from your team, open the pinned "Open Plan" button inside your group/channel, or request Plan Creator access to start your own plan and sub-plans.',
    },
    {
      icon: ClipboardList,
      tab: 'activities' as TabId,
      cta: 'Open Activities',
      title: '2. Track Activities & Attendance',
      desc: 'Add activities with quantity, budget, category (including Contributions), and optional Attendance. Each session (#1..#N) must be marked to fulfill the activity.',
    },
    {
      icon: BarChart3,
      tab: 'settings' as TabId,
      cta: 'Open Settings',
      title: '3. Manage Roles, Reports & Alerts',
      desc: 'Control every feature in Matrix. Open Settings for Daily–Yearly/Custom reports, Excel/CSV import templates, urgent announcements, and monthly contribution reminders.',
    },
  ],
  om: [
    {
      icon: KeyRound,
      tab: 'overview' as TabId,
      cta: 'Karoora Bani',
      title: '1. Karooratti Makami ykn Uumi',
      desc: 'Koodii afeerraa galchi, garee keessa buttonii "Open Plan" banadhu, ykn karoora mataa keetii fi sub-plan uumuuf hayyama gaafadhu.',
    },
    {
      icon: ClipboardList,
      tab: 'activities' as TabId,
      cta: 'Hojiiwwan Bani',
      title: '2. Hojiiwwan fi Attendance Hordofi',
      desc: 'Hojii baay’ina, baasii, gosa (Buusii dabalatee) fi Attendance waliin dabali. Raawwiin hojii hundaaf attendance (#1..#N) guutamuu qaba.',
    },
    {
      icon: BarChart3,
      tab: 'settings' as TabId,
      cta: 'Qindaa’ina Bani',
      title: '3. Gahee, Gabaasa fi Beeksisa',
      desc: 'Hayyama amaloota hunda Matrix keessatti to’adhu. Qindaa’ina (Settings) keessatti gabaasa, template Excel/CSV, beeksisa fi yaadachiisa buusii argatta.',
    },
  ],
} as const;

export function UserGuideSheet({ lang, onNavigate, onOpenSwitcher, onClose }: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const steps = STEPS[lang];
  const current = steps[stepIdx];
  const Icon = current.icon;
  const isLast = stepIdx === steps.length - 1;

  // Automatically jump the underlying view when the active step changes
  useEffect(() => {
    onNavigate?.(current.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIdx]);

  const handleJump = () => {
    onNavigate?.(current.tab);
    onClose();
    if (stepIdx === 0 && onOpenSwitcher) {
      onOpenSwitcher();
    }
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="guide-sheet-title" className="sheet-title">
            {lang === 'om' ? 'Qajeelfama Jalqabaa' : 'Quick Start Guide'}
          </h2>
          <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body" style={{ alignItems: 'center', textAlign: 'center', gap: 10, padding: '14px 16px' }}>
          <div className="guide-icon-wrap">
            <Icon size={24} aria-hidden="true" />
          </div>
          <h3 className="guide-title">{current.title}</h3>
          <p className="guide-desc">{current.desc}</p>

          {(onNavigate || onOpenSwitcher) && (
            <button type="button" className="preset-btn" onClick={handleJump}>
              {current.cta}
              <ArrowRight size={12} aria-hidden="true" />
            </button>
          )}

          <div className="guide-dots" aria-hidden="true">
            {steps.map((_, idx) => (
              <span key={idx} className={`guide-dot ${idx === stepIdx ? 'active' : ''}`} />
            ))}
          </div>
        </div>

        <div className="sheet-footer">
          <button
            type="button"
            className="secondary-btn compact-btn"
            onClick={() => (stepIdx === 0 ? onClose() : setStepIdx((i) => i - 1))}
          >
            {stepIdx === 0 ? (lang === 'om' ? 'Irra darbi' : 'Skip') : (lang === 'om' ? 'Duuba' : 'Back')}
          </button>
          <button
            type="button"
            className="primary-btn compact-btn"
            style={{ flex: 1 }}
            onClick={() => (isLast ? onClose() : setStepIdx((i) => i + 1))}
          >
            {isLast && <CheckCircle2 size={14} aria-hidden="true" />}
            {isLast
              ? lang === 'om'
                ? 'Jalqabi'
                : 'Get Started'
              : lang === 'om'
                ? 'Itti fufi'
                : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
