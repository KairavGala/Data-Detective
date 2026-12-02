import { useState, type FormEvent } from 'react';
import {
  Activity,
  Crosshair,
  FileText,
  FolderPlus,
  Layers,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  DatasetInvestigationSummary,
  DatasetProfileSummary,
  ImportedDataset,
  InvestigationCase,
  InvestigationCasePriority,
  ProfilingStatus,
  StatisticalAnalysisStatus,
} from '@/types';
import { cn, formatCount } from '@/utils';

interface OverviewCommandHeaderProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary | null;
  readonly profilingStatus: ProfilingStatus;
  readonly statisticsStatus: StatisticalAnalysisStatus;
  readonly investigation: DatasetInvestigationSummary | null;
  readonly activeCases: readonly InvestigationCase[];
  readonly onRequestIngest: () => void;
  readonly onCreateCase?: (input: {
    readonly title: string;
    readonly description?: string;
    readonly priority?: InvestigationCasePriority;
  }) => { readonly created: boolean; readonly caseItem: InvestigationCase } | null;
  readonly onRerunAnalysis: () => void;
}

/**
 * Operational headquarters header for the populated Overview Command Center.
 * Binds strictly to actual dataset, profiling, statistical, and InvestigationContext
 * state with zero fabricated personas or static mock telemetry.
 */
export function OverviewCommandHeader({
  dataset,
  profile,
  profilingStatus,
  statisticsStatus,
  investigation,
  activeCases,
  onRequestIngest,
  onCreateCase,
  onRerunAnalysis,
}: OverviewCommandHeaderProps) {
  const navigate = useNavigate();
  const [showNewCaseForm, setShowNewCaseForm] = useState(false);
  const [caseTitle, setCaseTitle] = useState('');
  const [caseObjective, setCaseObjective] = useState('');
  const [casePriority, setCasePriority] =
    useState<InvestigationCasePriority>('high');
  const [createFeedback, setCreateFeedback] = useState<string | null>(null);

  const criticalCount = investigation?.overview.bySeverity.critical ?? 0;
  const highCount = investigation?.overview.bySeverity.high ?? 0;
  const anomalyCount = investigation
    ? investigation.overview.statisticalOutlierCount +
      investigation.overview.dataQualityIssueCount
    : 0;

  const isScanning =
    (profilingStatus === 'profiling' && !profile) ||
    (statisticsStatus === 'analyzing' && !investigation);

  const posture = isScanning
    ? {
        tag: 'SCANNING',
        headline: 'ANALYTICAL BASELINE INITIALIZING',
        dotClass: 'bg-[var(--dd-accent-cyan)]',
        badgeClass:
          'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]',
      }
    : criticalCount > 0
      ? {
          tag: `${formatCount(criticalCount)} CRITICAL`,
          headline: 'POSTURE: CRITICAL ANOMALIES FLAGGED',
          dotClass: 'bg-[var(--dd-status-critical)]',
          badgeClass:
            'border-[var(--dd-status-critical-border)] bg-[var(--dd-status-critical-dim)] text-[var(--dd-status-critical)]',
        }
      : anomalyCount > 0 || highCount > 0
        ? {
            tag: `${formatCount(anomalyCount)} FLAGGED`,
            headline: 'POSTURE: ELEVATED EVIDENCE SIGNALS',
            dotClass: 'bg-[var(--dd-accent-amber)]',
            badgeClass:
              'border-[var(--dd-accent-amber-border)] bg-[var(--dd-accent-amber-dim)] text-[var(--dd-accent-amber)]',
          }
        : {
            tag: 'NOMINAL',
            headline: 'POSTURE: BASELINE VERIFIED',
            dotClass: 'bg-[var(--dd-status-verified)]',
            badgeClass:
              'border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] text-[var(--dd-status-verified)]',
          };

  const featuredCase = activeCases[0] ?? null;
  const evidenceWallHref = featuredCase
    ? `/investigation?case=${encodeURIComponent(featuredCase.id)}`
    : '/investigation';
  const reportHref = featuredCase
    ? `/reports?source=case&caseId=${encodeURIComponent(featuredCase.id)}`
    : '/reports';

  const handleStartInvestigationClick = () => {
    if (onCreateCase && profile) {
      setShowNewCaseForm((prev) => !prev);
      setCreateFeedback(null);
      if (!caseTitle) {
        setCaseTitle(`${dataset.fileName.replace(/\.[^.]+$/, '')} Inquiry`);
      }
      return;
    }
    navigate('/investigation');
  };

  const handleCreateSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!onCreateCase) return;
    const trimmed = caseTitle.trim();
    if (!trimmed) {
      setCreateFeedback('Enter a case title to open an investigation.');
      return;
    }
    const result = onCreateCase({
      title: trimmed,
      description: caseObjective.trim() || undefined,
      priority: casePriority,
    });
    if (result?.caseItem) {
      setShowNewCaseForm(false);
      setCaseTitle('');
      setCaseObjective('');
      setCreateFeedback(null);
      navigate(`/investigation?case=${encodeURIComponent(result.caseItem.id)}`);
    } else {
      setCreateFeedback(
        'Schema profiling must complete before opening a formal case.',
      );
    }
  };

  return (
    <section
      aria-label="Central command header"
      data-testid="overview-command-header"
      className="dd-surface-evidence overflow-hidden"
    >
      <div className="flex flex-col gap-3.5 px-5 py-4">
        {/* Top Row: Agency Command Title + Factual Dataset & Investigation Context */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={cn(
                'mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full',
                posture.dotClass,
              )}
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.11em] text-[var(--dd-text-muted)]">
                  DATA DETECTIVE / CENTRAL COMMAND
                </span>
                <span
                  className={cn(
                    'rounded-[var(--dd-radius-xs)] border px-1.5 py-0.5 font-mono text-[0.625rem] font-semibold uppercase tracking-[0.06em] dd-tabular',
                    posture.badgeClass,
                  )}
                >
                  {posture.tag}
                </span>
              </div>

              <h2 className="text-[1.125rem] font-semibold uppercase tracking-[0.02em] text-[var(--dd-text-primary)]">
                {posture.headline}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.7rem] text-[var(--dd-text-muted)] dd-tabular">
                <span>
                  Dataset:{' '}
                  <span className="text-[var(--dd-text-primary)]">
                    {dataset.fileName}
                  </span>{' '}
                  ({formatCount(dataset.rowCount)}×{formatCount(dataset.columnCount)})
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Investigations:{' '}
                  <span className="text-[var(--dd-accent-cyan)]">
                    {formatCount(activeCases.length)} active{' '}
                    {activeCases.length === 1 ? 'case' : 'cases'}
                  </span>
                </span>
                {profile && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Quality:{' '}
                      <span className="text-[var(--dd-status-verified)]">
                        {profile.quality.overallScore}/100
                      </span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Action Strip: 5 Functional Command Actions */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--dd-border-subtle)] pt-3">
          <button
            type="button"
            onClick={onRequestIngest}
            className="dd-btn-secondary min-h-[36px] sm:min-h-0 cursor-pointer px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
          >
            <Layers
              className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]"
              aria-hidden="true"
            />
            <span>Ingest Dataset</span>
          </button>

          <button
            type="button"
            onClick={handleStartInvestigationClick}
            aria-expanded={showNewCaseForm}
            className="dd-btn-secondary min-h-[36px] sm:min-h-0 cursor-pointer px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
          >
            <FolderPlus
              className="h-3.5 w-3.5 text-[var(--dd-accent-manila)]"
              aria-hidden="true"
            />
            <span>Start Investigation</span>
          </button>

          <Link
            to={evidenceWallHref}
            className="dd-btn-primary min-h-[36px] sm:min-h-0 px-3.5 py-1.5 text-[0.75rem] whitespace-nowrap"
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Evidence Wall</span>
          </Link>

          {statisticsStatus === 'error' ? (
            <button
              type="button"
              onClick={onRerunAnalysis}
              className="dd-btn-secondary min-h-[36px] sm:min-h-0 cursor-pointer px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
            >
              <Activity
                className="h-3.5 w-3.5 text-[var(--dd-accent-amber)]"
                aria-hidden="true"
              />
              <span>Run Statistical Analysis</span>
            </button>
          ) : (
            <Link
              to="/analysis"
              className="dd-btn-secondary min-h-[36px] sm:min-h-0 px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
            >
              <Activity
                className="h-3.5 w-3.5 text-[var(--dd-status-verified)]"
                aria-hidden="true"
              />
              <span>Run Statistical Analysis</span>
            </Link>
          )}

          <Link
            to={reportHref}
            className="dd-btn-secondary min-h-[36px] sm:min-h-0 px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
          >
            <FileText
              className="h-3.5 w-3.5 text-[var(--dd-accent-manila)]"
              aria-hidden="true"
            />
            <span>Generate Report</span>
          </Link>
        </div>
      </div>

      {/* Inline Case Creation Form (triggered by Start Investigation when profiled) */}
      {showNewCaseForm && (
        <form
          onSubmit={handleCreateSubmit}
          data-testid="overview-quick-case-form"
          className="space-y-3 border-t border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)]/65 px-5 py-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-accent-manila)]">
              Open New Investigation Case · Bound to {dataset.fileName}
            </span>
            <button
              type="button"
              onClick={() => setShowNewCaseForm(false)}
              className="cursor-pointer font-mono text-[0.65rem] text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
            <input
              type="text"
              value={caseTitle}
              onChange={(e) => setCaseTitle(e.target.value)}
              placeholder="Case title (e.g., High-variance column review)"
              aria-label="Investigation case title"
              className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-3 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] placeholder:text-[var(--dd-text-muted)] md:col-span-5"
            />
            <input
              type="text"
              value={caseObjective}
              onChange={(e) => setCaseObjective(e.target.value)}
              placeholder="Optional objective or scope note"
              aria-label="Investigation case objective"
              className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-3 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] placeholder:text-[var(--dd-text-muted)] md:col-span-4"
            />
            <select
              value={casePriority}
              onChange={(e) =>
                setCasePriority(e.target.value as InvestigationCasePriority)
              }
              aria-label="Investigation priority"
              className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] md:col-span-1"
            >
              <option value="critical">CRIT</option>
              <option value="high">HIGH</option>
              <option value="medium">MED</option>
              <option value="low">LOW</option>
            </select>
            <button
              type="submit"
              className="dd-btn-primary cursor-pointer px-3 py-1.5 text-[0.75rem] md:col-span-2"
            >
              Create &amp; Enter
            </button>
          </div>

          {createFeedback && (
            <p className="font-mono text-[0.7rem] text-[var(--dd-accent-amber)]">
              {createFeedback}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
