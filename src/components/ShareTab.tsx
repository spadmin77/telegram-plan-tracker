import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileDown,
  LogOut,
  RotateCcw,
  Send,
  Settings2,
  Share2,
  Upload,
} from 'lucide-react';
import type { Language, PlanDocument } from '../types';
import type { Strings } from '../lib/i18n';
import { buildTelegramSummaryText } from '../lib/format';
import {
  downloadTemplateCsv,
  downloadTemplateXlsx,
  exportPlanToCsv,
  exportPlanToXlsx,
} from '../lib/excel';
import { isRunningInTelegram } from '../lib/telegram';

interface Props {
  plan: PlanDocument;
  t: Strings;
  lang: Language;
  canShare: boolean;
  canExport: boolean;
  canImport: boolean;
  canReset: boolean;
  canEditMeta: boolean;
  onEditMeta: () => void;
  onImportClick: () => void;
  onResetPlan: () => void;
  onLogout: () => void;
  onSendToTelegram: (summary: string) => void;
  onToast: (message: string) => void;
}

export function ShareTab({
  plan,
  t,
  lang,
  canShare,
  canExport,
  canImport,
  canReset,
  canEditMeta,
  onEditMeta,
  onImportClick,
  onResetPlan,
  onLogout,
  onSendToTelegram,
  onToast,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const summaryText = buildTelegramSummaryText(plan, lang);
  const inTelegram = isRunningInTelegram();
  const canDeviceShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      onToast(t.shareTab.copied);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = summaryText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      onToast(t.shareTab.copied);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.share({
        title: plan.title,
        text: summaryText,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  const handleExportXlsx = async () => {
    setExporting(true);
    try {
      await exportPlanToXlsx(plan);
      onToast(t.toast.exportedXlsx);
    } finally {
      setExporting(false);
    }
  };

  const handleExportCsv = () => {
    exportPlanToCsv(plan);
    onToast(t.toast.exportedCsv);
  };

  const handleTemplateXlsx = async () => {
    await downloadTemplateXlsx();
    onToast(t.shareTab.templateDownloaded);
  };

  const handleTemplateCsv = () => {
    downloadTemplateCsv();
    onToast(t.shareTab.templateDownloaded);
  };

  return (
    <>
      {canShare && plan.activities.length > 0 && (
        <section className="card compact-card">
          <div className="card-header" style={{ marginBottom: 8 }}>
            <h2 className="card-title">{t.shareTab.title}</h2>
          </div>
          <pre className="summary-preview compact-preview">{summaryText}</pre>

          <div className="btn-stack">
            <button
              type="button"
              className="primary-btn compact-btn"
              style={{ width: '100%' }}
              onClick={handleCopy}
            >
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? t.shareTab.copied : t.shareTab.copySummary}
            </button>

            {(inTelegram || canDeviceShare) && (
              <div className="btn-row">
                {inTelegram && (
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    style={!canDeviceShare ? { gridColumn: '1 / -1' } : undefined}
                    onClick={() => onSendToTelegram(summaryText)}
                  >
                    <Send size={15} aria-hidden="true" />
                    {t.shareTab.sendToTelegram}
                  </button>
                )}
                {canDeviceShare && (
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    style={!inTelegram ? { gridColumn: '1 / -1' } : undefined}
                    onClick={handleShare}
                  >
                    <Share2 size={15} aria-hidden="true" />
                    {t.shareTab.shareViaDevice}
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {(canExport || canImport) && (
        <section className="card compact-card">
          <div className="card-header" style={{ marginBottom: 10 }}>
            <h2 className="card-title">{t.shareTab.exportSection}</h2>
          </div>
          <div className="btn-stack">
            {canExport && plan.activities.length > 0 && (
              <div className="btn-row">
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  disabled={exporting}
                  onClick={handleExportXlsx}
                >
                  <Download size={15} aria-hidden="true" />
                  Excel (.xlsx)
                </button>
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  onClick={handleExportCsv}
                >
                  <Download size={15} aria-hidden="true" />
                  CSV
                </button>
              </div>
            )}

            {canImport && (
              <>
                <div className="btn-row">
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    onClick={() => void handleTemplateXlsx()}
                  >
                    <FileDown size={15} aria-hidden="true" />
                    {t.shareTab.downloadTemplateXlsx}
                  </button>
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    onClick={handleTemplateCsv}
                  >
                    <FileDown size={15} aria-hidden="true" />
                    {t.shareTab.downloadTemplateCsv}
                  </button>
                </div>
                <button
                  type="button"
                  className="primary-btn compact-btn"
                  style={{ width: '100%' }}
                  onClick={onImportClick}
                >
                  <Upload size={15} aria-hidden="true" />
                  {t.shareTab.importXlsx}
                </button>
                <p className="field-hint" style={{ margin: 0, textAlign: 'center' }}>
                  {t.shareTab.importDesc}
                </p>
              </>
            )}
          </div>
        </section>
      )}

      <section className="card compact-card">
        <div className="btn-stack">
          {canEditMeta && (
            <button
              type="button"
              className="secondary-btn compact-btn"
              style={{ width: '100%' }}
              onClick={onEditMeta}
            >
              <Settings2 size={15} aria-hidden="true" />
              {t.planMeta.editTitle}
            </button>
          )}
          <div className="btn-row">
            {canReset && (
              <button
                type="button"
                className="danger-btn compact-btn"
                onClick={onResetPlan}
              >
                <RotateCcw size={15} aria-hidden="true" />
                {t.shareTab.resetButton}
              </button>
            )}
            <button
              type="button"
              className="secondary-btn compact-btn"
              style={!canReset ? { gridColumn: '1 / -1' } : undefined}
              onClick={onLogout}
            >
              <LogOut size={15} aria-hidden="true" />
              {t.auth.signOut}
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
