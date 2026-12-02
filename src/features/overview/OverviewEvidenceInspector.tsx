import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Crosshair,
  Info,
  RefreshCw,
  StickyNote,
  Table2,
  TerminalSquare,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import type {
  DatasetInsight,
  DatasetInvestigationSummary,
  InsightSeverity,
  InvestigationCase,
  ProfilingStatus,
  StatisticalAnalysisStatus,
} from '@/types';
import { cn, formatCount, formatTimestamp } from '@/utils';

interface OverviewEvidenceInspectorProps {
  readonly investigation: DatasetInvestigationSummary | null;
  readonly profilingStatus: ProfilingStatus;
  readonly statisticsStatus: StatisticalAnalysisStatus;
  readonly statisticsError: string | null;
  readonly hasVerifiedAiBrief: boolean;
  readonly activeCases?: readonly InvestigationCase[];
  readonly onRetryAnalysis: () => void;
}

const SEVERITY_RANK: Readonly<Record<InsightSeverity, number>> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

const SEVERITY_LABEL: Readonly<Record<InsightSeverity, string>> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  info: 'Note',
};

function isAnomalyFinding(finding: DatasetInsight): boolean {
  return (
    finding.severity === 'critical' ||
    finding.severity === 'high' ||
    finding.severity === 'medium' ||
    finding.classification === 'statistical_outlier' ||
    finding.classification === 'data_quality_issue'
  );
}

/**
 * Right-hand forensic Evidence Inspector for the Overview Command Center.
 * Surfaces strictly real deterministic findings computed by the investigation
 * engine, allowing analysts to inspect quantitative evidence and jump directly
 * into Investigation Center, AI Assistant, or Dataset Explorer.
 */
export function OverviewEvidenceInspector({
  investigation,
  profilingStatus,
  statisticsStatus,
  statisticsError,
  hasVerifiedAiBrief,
  activeCases = [],
  onRetryAnalysis,
}: OverviewEvidenceInspectorProps) {
  const rankedFindings = useMemo(() => {
    if (!investigation) return [];
    return [...investigation.insights]
      .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
      .slice(0, 6);
  }, [investigation]);

  const [selectedId, setSelectedId] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'all' | 'anomalies'>('all');

  const hasBothSignals = useMemo(
    () =>
      rankedFindings.some(isAnomalyFinding) &&
      rankedFindings.some((item) => !isAnomalyFinding(item)),
    [rankedFindings],
  );

  const visibleFindings = useMemo(() => {
    if (filterMode === 'anomalies' && hasBothSignals) {
      return rankedFindings.filter(isAnomalyFinding);
    }
    return rankedFindings;
  }, [filterMode, hasBothSignals, rankedFindings]);

  useEffect(() => {
    const first = visibleFindings[0];
    if (!first) {
      setSelectedId('');
      return;
    }
    if (!visibleFindings.some((item) => item.id === selectedId)) {
      setSelectedId(first.id);
    }
  }, [visibleFindings, selectedId]);

  const selectedFinding = useMemo(
    () =>
      visibleFindings.find((item) => item.id === selectedId) ??
      visibleFindings[0] ??
      null,
    [visibleFindings, selectedId],
  );

  const isLoading =
    (profilingStatus === 'profiling' || statisticsStatus === 'analyzing') &&
    !investigation;
  const isError =
    (profilingStatus === 'error' || statisticsStatus === 'error') &&
    !investigation;

  const totalFindings = investigation?.overview.totalFindings ?? 0;
  const hasAnomalies = rankedFindings.some(isAnomalyFinding);
  const hypothesisNotes = useMemo(
    () =>
      activeCases.flatMap((c) =>
        c.notes
          .filter((n) => n.type === 'hypothesis' || n.type === 'question')
          .map((n) => ({
            caseId: c.id,
            caseTitle: c.title,
            note: n,
          })),
      ),
    [activeCases],
  );

  return (
    <aside
      aria-labelledby="overview-evidence-inspector-heading"
      data-testid="overview-evidence-inspector"
      className="dd-surface-primary relative flex flex-col justify-between overflow-hidden"
    >
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-px',
          hasAnomalies
            ? 'bg-[linear-gradient(90deg,var(--dd-accent-amber),transparent_75%)]'
            : 'bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_70%)]',
        )}
        aria-hidden="true"
      />

      {/* Recessed Inspector Header */}
      <div className="space-y-1.5 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/75 px-5 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <DossierLabel code="EVIDENCE INSPECTOR" label="Intelligence Alerts" />
          <span
            className={cn(
              'font-mono text-[0.7rem] font-medium dd-tabular',
              hasAnomalies
                ? 'text-[var(--dd-accent-amber)]'
                : 'text-[var(--dd-text-muted)]',
            )}
          >
            {isLoading
              ? 'Scanning…'
              : `${formatCount(totalFindings)} finding${totalFindings === 1 ? '' : 's'}`}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <h3
            id="overview-evidence-inspector-heading"
            className="text-[1rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)]"
          >
            Intelligence Alerts
          </h3>
          {hasBothSignals && (
            <div className="flex items-center gap-1 font-mono text-[0.65rem]">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={cn(
                  'cursor-pointer rounded-[var(--dd-radius-xs)] border px-2 py-0.5 transition-colors',
                  filterMode === 'all'
                    ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)]'
                    : 'border-[var(--dd-border-subtle)] text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
                )}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('anomalies')}
                className={cn(
                  'cursor-pointer rounded-[var(--dd-radius-xs)] border px-2 py-0.5 transition-colors',
                  filterMode === 'anomalies'
                    ? 'border-[var(--dd-accent-amber-border)] bg-[var(--dd-accent-amber-dim)] text-[var(--dd-accent-amber)]'
                    : 'border-[var(--dd-border-subtle)] text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
                )}
              >
                Anomalies
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inspector Body */}
      <div className="flex-1 space-y-3.5 p-4">
        {isLoading ? (
          <div
            data-testid="overview-inspector-loading"
            className="space-y-3"
          >
            <div className="h-14 rounded-[var(--dd-radius-sm)] bg-[var(--dd-surface-recessed)] dd-anim-data-load" />
            <div className="h-14 rounded-[var(--dd-radius-sm)] bg-[var(--dd-surface-recessed)] dd-anim-data-load" />
            <div className="h-28 rounded-[var(--dd-radius-sm)] bg-[var(--dd-surface-recessed)] dd-anim-data-load" />
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="space-y-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-anomaly-border)] bg-[var(--dd-bg-canvas)]/75 p-4"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--dd-status-anomaly)]"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-[0.8125rem] font-medium text-[var(--dd-text-primary)]">
                  Findings analysis unavailable
                </p>
                <p className="text-[0.78rem] text-[var(--dd-text-secondary)]">
                  {statisticsError ??
                    'Complete schema and statistical profiling to run anomaly detection.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetryAnalysis}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-3 py-1.5 text-[0.75rem] font-medium text-[var(--dd-text-primary)] hover:border-[var(--dd-accent-cyan-border)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : rankedFindings.length === 0 ? (
          <div
            data-testid="overview-inspector-empty"
            className="flex flex-col items-start gap-2.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] p-4"
          >
            <div className="flex items-center gap-2 text-[0.8125rem] font-medium text-[var(--dd-text-primary)]">
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-[var(--dd-status-verified)]"
                aria-hidden="true"
              />
              <span>No statistical anomalies or quality defects flagged</span>
            </div>
            <p className="text-[0.78rem] leading-relaxed text-[var(--dd-text-secondary)]">
              Deterministic IQR/Z-score and schema audits found no priority
              issues in this dataset. You can still open a case or run an
              aggregate AI brief.
            </p>
          </div>
        ) : (
          <>
            {/* Clickable Finding Selector List */}
            <div
              role="listbox"
              aria-label="Detected dataset findings"
              className="max-h-[178px] space-y-1.5 overflow-y-auto pr-1"
            >
              {visibleFindings.map((finding) => {
                const isSelected = selectedFinding?.id === finding.id;
                const anomaly = isAnomalyFinding(finding);
                return (
                  <button
                    key={finding.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => setSelectedId(finding.id)}
                    className={cn(
                      'flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-[var(--dd-radius-sm)] border border-l-2 px-3 py-2 text-left transition-colors',
                      anomaly
                        ? 'border-l-[var(--dd-accent-amber)]'
                        : 'border-l-[var(--dd-accent-cyan)]',
                      isSelected
                        ? anomaly
                          ? 'border-[var(--dd-accent-amber-border)] bg-[var(--dd-accent-amber-dim)]'
                          : 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)]'
                        : 'border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/70 hover:border-[var(--dd-border-default)] hover:bg-[var(--dd-surface-elevated)]',
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      {anomaly ? (
                        <AlertTriangle
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-amber)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Info
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-[0.78rem] font-medium text-[var(--dd-text-primary)]">
                          {finding.title}
                        </div>
                        {finding.affectedColumnNames.length > 0 && (
                          <div className="truncate font-mono text-[0.66rem] text-[var(--dd-text-muted)]">
                            {finding.affectedColumnNames.join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      <span
                        className={cn(
                          'font-mono text-[0.64rem] font-medium uppercase',
                          finding.severity === 'critical'
                            ? 'text-[var(--dd-status-critical)]'
                            : anomaly
                              ? 'text-[var(--dd-accent-amber)]'
                              : 'text-[var(--dd-text-muted)]',
                        )}
                      >
                        {SEVERITY_LABEL[finding.severity]}
                      </span>
                      <span className="font-mono text-[0.55rem] uppercase tracking-[0.04em] text-[var(--dd-status-verified)]">
                        Measured
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Finding Quantitative Dossier */}
            {selectedFinding && (
              <div
                data-testid="overview-inspector-detail"
                className="space-y-2.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)]/80 p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[0.66rem]">
                    <span
                      className={cn(
                        'uppercase',
                        selectedFinding.severity === 'critical'
                          ? 'text-[var(--dd-status-critical)]'
                          : isAnomalyFinding(selectedFinding)
                            ? 'text-[var(--dd-accent-amber)]'
                            : 'text-[var(--dd-accent-cyan)]',
                      )}
                    >
                      {SEVERITY_LABEL[selectedFinding.severity]} · Measured finding
                    </span>
                    {investigation && (
                      <span className="text-[var(--dd-text-muted)] dd-tabular">
                        {formatTimestamp(investigation.computedAt)}
                      </span>
                    )}
                  </div>
                  <h4 className="text-[0.84rem] font-semibold leading-snug text-[var(--dd-text-primary)]">
                    {selectedFinding.title}
                  </h4>
                  <p className="text-[0.76rem] leading-relaxed text-[var(--dd-text-secondary)]">
                    {selectedFinding.explanation}
                  </p>
                </div>

                {selectedFinding.evidence.length > 0 && (
                  <dl className="divide-y divide-[var(--dd-border-subtle)] border-t border-[var(--dd-border-subtle)] pt-1">
                    {selectedFinding.evidence.slice(0, 4).map((metric) => (
                      <div
                        key={`${selectedFinding.id}-${metric.label}`}
                        className="flex items-baseline justify-between gap-3 py-1.5 text-[0.74rem]"
                      >
                        <dt className="truncate text-[var(--dd-text-muted)]">
                          {metric.label}
                        </dt>
                        <dd className="shrink-0 font-mono text-[0.74rem] font-medium text-[var(--dd-text-primary)] dd-tabular">
                          {metric.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}

                {selectedFinding.recordAnomalies &&
                  selectedFinding.recordAnomalies.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--dd-border-subtle)] pt-2">
                      <span className="font-mono text-[0.64rem] uppercase text-[var(--dd-text-muted)]">
                        Flagged rows:
                      </span>
                      {selectedFinding.recordAnomalies.slice(0, 2).map((sample) => (
                        <Link
                          key={`${selectedFinding.id}-row-${sample.rowNumber}`}
                          to={`/explorer?row=${sample.rowNumber}`}
                          className="inline-flex items-center gap-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-amber-border)] bg-[var(--dd-accent-amber-dim)] px-1.5 py-0.5 font-mono text-[0.66rem] text-[var(--dd-accent-amber)] transition-colors hover:text-[var(--dd-text-primary)] dd-tabular"
                        >
                          Row #{formatCount(sample.rowNumber)}
                        </Link>
                      ))}
                    </div>
                  )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dd-border-subtle)] pt-2">
                  <p className="text-[0.74rem] leading-relaxed text-[var(--dd-text-secondary)]">
                    <span className="font-mono text-[0.66rem] uppercase text-[var(--dd-accent-cyan)]">
                      Next step:{' '}
                    </span>
                    {selectedFinding.suggestedAction}
                  </p>
                  <Link
                    to={`/investigation?finding=${encodeURIComponent(selectedFinding.id)}`}
                    className="inline-flex items-center gap-1 font-mono text-[0.66rem] text-[var(--dd-accent-cyan)] hover:underline whitespace-nowrap"
                  >
                    <span>Inspect Finding</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}

            {/* Investigator Hypotheses (distinct from measured findings) */}
            {hypothesisNotes.length > 0 && (
              <div className="space-y-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-manila-border)] bg-[var(--dd-accent-manila-dim)] p-3">
                <div className="flex items-center justify-between gap-2 font-mono text-[0.625rem] uppercase tracking-[0.06em] text-[var(--dd-accent-manila)]">
                  <span className="inline-flex items-center gap-1.5">
                    <StickyNote className="h-3 w-3" aria-hidden="true" />
                    Investigator Hypothesis (Unverified)
                  </span>
                  <span>{formatCount(hypothesisNotes.length)}</span>
                </div>
                {hypothesisNotes.slice(0, 2).map((item) => (
                  <Link
                    key={item.note.id}
                    to={`/investigation?case=${encodeURIComponent(item.caseId)}`}
                    className="block rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/70 px-2.5 py-1.5 text-[0.74rem] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-manila-border)] hover:text-[var(--dd-text-primary)]"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[0.6rem] text-[var(--dd-text-muted)]">
                      <span>{item.caseTitle}</span>
                      <span>{formatTimestamp(item.note.updatedAt)}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2">{item.note.text}</p>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Recessed Inspector Action Controls */}
      <div className="space-y-2 border-t border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/65 px-4 py-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Link
            to="/investigation"
            className="inline-flex items-center justify-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-3 py-1.5 text-[0.75rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:bg-[var(--dd-accent-cyan)] hover:text-[var(--dd-text-inverse)] whitespace-nowrap"
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Investigation</span>
          </Link>

          <Link
            to="/assistant"
            data-testid="overview-inspector-ai-link"
            className="inline-flex items-center justify-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-3 py-1.5 text-[0.75rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-accent-cyan)] whitespace-nowrap"
          >
            <TerminalSquare
              className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
              aria-hidden="true"
            />
            <span>{hasVerifiedAiBrief ? 'View AI Brief' : 'AI Assistant'}</span>
          </Link>
        </div>

        <Link
          to="/explorer"
          className="inline-flex w-full items-center justify-between rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/70 px-3 py-1.5 text-[0.74rem] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-border-default)] hover:text-[var(--dd-text-primary)]"
        >
          <span className="inline-flex items-center gap-2">
            <Table2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Verify records in Dataset Explorer</span>
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
