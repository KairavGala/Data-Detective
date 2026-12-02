import {
  AlertTriangle,
  Database,
  FolderKanban,
  Gauge,
  Grid2x2X,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  DatasetInvestigationSummary,
  DatasetProfileSummary,
  ImportedDataset,
  ProfilingStatus,
  StatisticalAnalysisStatus,
} from '@/types';
import { cn, formatCount } from '@/utils';

interface OverviewKpiStripProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary | null;
  readonly profilingStatus: ProfilingStatus;
  readonly investigation: DatasetInvestigationSummary | null;
  readonly statisticsStatus: StatisticalAnalysisStatus;
  readonly activeCasesCount: number;
  readonly hasVerifiedAiBrief: boolean;
  readonly onRetryAnalysis: () => void;
}

/**
 * Real-data forensic KPI strip for the Overview command center.
 * Renders only factual metrics computed from the active dataset, profile,
 * deterministic findings engine, and in-memory investigation session.
 * Amber illumination is reserved strictly for genuine anomalies and warnings.
 */
export function OverviewKpiStrip({
  dataset,
  profile,
  profilingStatus,
  investigation,
  statisticsStatus,
  activeCasesCount,
  hasVerifiedAiBrief,
  onRetryAnalysis,
}: OverviewKpiStripProps) {
  const isProfilingLoading = profilingStatus === 'profiling' && !profile;
  const isStatsLoading =
    (statisticsStatus === 'analyzing' || profilingStatus === 'profiling') &&
    !investigation;
  const hasAnalysisError =
    profilingStatus === 'error' || statisticsStatus === 'error';

  const anomalyCount = investigation
    ? investigation.overview.statisticalOutlierCount +
      investigation.overview.dataQualityIssueCount
    : null;
  const hasGenuineAnomalies = anomalyCount !== null && anomalyCount > 0;

  const qualityScore = profile ? profile.quality.overallScore : null;
  const qualityIsWarning =
    profile !== null &&
    (profile.quality.grade === 'Fair' || profile.quality.grade === 'Poor');

  const missingCount = profile ? profile.totalMissingCount : null;
  const missingPct = profile ? profile.overallMissingPercentage : null;
  const missingIsElevated = missingPct !== null && missingPct >= 5;
  const populatedPct =
    missingPct !== null ? Math.max(0, Math.min(100, 100 - missingPct)) : null;

  const criticalOrHighCount = investigation
    ? investigation.overview.bySeverity.critical +
      investigation.overview.bySeverity.high
    : 0;
  const totalCells = profile ? profile.totalCells : dataset.rowCount * dataset.columnCount;

  const totalFindings = investigation ? investigation.overview.totalFindings : 0;
  const sev = investigation?.overview.bySeverity ?? {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  const severitySummaryParts = [
    sev.critical > 0 ? `${formatCount(sev.critical)} crit` : null,
    sev.high > 0 ? `${formatCount(sev.high)} high` : null,
    sev.medium > 0 ? `${formatCount(sev.medium)} med` : null,
    sev.low + sev.info > 0 ? `${formatCount(sev.low + sev.info)} note` : null,
  ].filter((p): p is string => p !== null);

  return (
    <section
      aria-label="Investigation key metrics"
      data-testid="overview-kpi-strip"
      className="dd-surface-primary overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/75 px-4 py-2 font-mono text-[0.625rem] uppercase tracking-[0.09em] text-[var(--dd-text-muted)] dd-tabular">
        <span>INTELLIGENCE SNAPSHOT // REAL SESSION TELEMETRY</span>
        <div className="flex flex-wrap items-center gap-3">
          {investigation && severitySummaryParts.length > 0 && (
            <span className="text-[var(--dd-text-secondary)]">
              Severity: {severitySummaryParts.join(' · ')}
            </span>
          )}
          <span>
            {investigation
              ? `${formatCount(investigation.overview.affectedColumnCount)}/${formatCount(dataset.columnCount)} columns flagged · ${formatCount(totalFindings)} findings`
              : profile
                ? `${formatCount(totalCells)} cells indexed`
                : 'Initializing local metrics'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[var(--dd-border-subtle)] sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
        {/* 1. Total Records */}
        <div className="relative flex flex-col justify-between gap-2.5 px-4 py-3.5">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(90deg,var(--dd-accent-cyan),transparent_75%)] opacity-75"
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
              Total Records
            </span>
            <Database
              className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
              aria-hidden="true"
            />
          </div>
          <div className="space-y-1">
            <div className="font-mono text-[1.45rem] font-semibold leading-none tracking-[-0.02em] text-[var(--dd-text-primary)] dd-tabular">
              {formatCount(dataset.rowCount)}
            </div>
            <div className="truncate font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
              {formatCount(dataset.columnCount)} cols ·{' '}
              {formatCount(totalCells)} cells
            </div>
          </div>
        </div>

        {/* 2. Anomalies Detected (amber ONLY when genuine anomalies > 0) */}
        <div
          className={cn(
            'relative flex flex-col justify-between gap-2 px-4 py-3.5',
            hasGenuineAnomalies && 'bg-[var(--dd-accent-amber-dim)]/45',
          )}
        >
          <div
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 h-[2px]',
              hasGenuineAnomalies
                ? 'bg-[linear-gradient(90deg,var(--dd-accent-amber),transparent_80%)]'
                : 'bg-transparent',
            )}
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                'font-mono text-[0.65rem] font-medium uppercase tracking-[0.08em]',
                hasGenuineAnomalies
                  ? 'text-[var(--dd-accent-amber)]'
                  : 'text-[var(--dd-text-muted)]',
              )}
            >
              Anomalies Detected
            </span>
            <AlertTriangle
              className={cn(
                'h-3.5 w-3.5 shrink-0',
                hasGenuineAnomalies
                  ? 'text-[var(--dd-accent-amber)]'
                  : 'text-[var(--dd-text-muted)]',
              )}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0 space-y-0.5">
            {isStatsLoading ? (
              <div
                className="space-y-1.5"
                aria-label="Computing anomaly findings"
              >
                <div className="h-6 w-14 rounded-[var(--dd-radius-xs)] bg-[var(--dd-surface-elevated)] dd-anim-data-load" />
                <div className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                  Scanning distributions…
                </div>
              </div>
            ) : hasAnalysisError ? (
              <div className="space-y-1">
                <div className="font-mono text-[1rem] font-semibold text-[var(--dd-status-anomaly)]">
                  Unavailable
                </div>
                <button
                  type="button"
                  onClick={onRetryAnalysis}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono text-[0.6875rem] text-[var(--dd-accent-cyan)] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Retry scan</span>
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <div
                    className={cn(
                      'font-mono text-[1.45rem] font-semibold leading-none tracking-[-0.02em] dd-tabular',
                      hasGenuineAnomalies
                        ? 'text-[var(--dd-accent-amber)]'
                        : 'text-[var(--dd-text-primary)]',
                    )}
                  >
                    {anomalyCount !== null ? formatCount(anomalyCount) : '—'}
                  </div>
                  {hasGenuineAnomalies && criticalOrHighCount > 0 && (
                    <span className="font-mono text-[0.625rem] uppercase text-[var(--dd-status-anomaly)] dd-tabular">
                      {formatCount(criticalOrHighCount)} high/crit
                    </span>
                  )}
                </div>
                <div className="truncate font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
                  {investigation
                    ? hasGenuineAnomalies
                      ? `${formatCount(investigation.overview.statisticalOutlierCount)} outliers · ${formatCount(investigation.overview.dataQualityIssueCount)} quality`
                      : `${formatCount(investigation.overview.totalFindings)} total notes · Nominal`
                    : 'Awaiting baseline'}
                </div>
              </>
            )}
          </div>
        </div>

        {/* 3. Data Quality Index */}
        <div className="relative flex flex-col justify-between gap-2 px-4 py-3.5">
          <div
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 h-[2px]',
              qualityIsWarning
                ? 'bg-[linear-gradient(90deg,var(--dd-accent-amber),transparent_75%)]'
                : 'bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_70%)]',
            )}
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
              Quality Index
            </span>
            <Gauge
              className={cn(
                'h-3.5 w-3.5 shrink-0',
                qualityIsWarning
                  ? 'text-[var(--dd-accent-amber)]'
                  : 'text-[var(--dd-accent-cyan)]',
              )}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0 space-y-0.5">
            {isProfilingLoading ? (
              <div
                className="space-y-1.5"
                aria-label="Computing quality score"
              >
                <div className="h-6 w-16 rounded-[var(--dd-radius-xs)] bg-[var(--dd-surface-elevated)] dd-anim-data-load" />
                <div className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                  Profiling schema…
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <div
                    className={cn(
                      'font-mono text-[1.45rem] font-semibold leading-none tracking-[-0.02em] dd-tabular',
                      qualityIsWarning
                        ? 'text-[var(--dd-accent-amber)]'
                        : 'text-[var(--dd-text-primary)]',
                    )}
                  >
                    {qualityScore !== null ? `${qualityScore}/100` : '—'}
                  </div>
                  {profile && (
                    <span className="font-mono text-[0.625rem] uppercase text-[var(--dd-text-secondary)]">
                      {profile.quality.grade}
                    </span>
                  )}
                </div>
                {qualityScore !== null && (
                  <div
                    className="mt-1.5 h-[2px] w-full overflow-hidden bg-[var(--dd-border-subtle)]"
                    aria-hidden="true"
                  >
                    <div
                      className={cn(
                        'h-full',
                        qualityIsWarning
                          ? 'bg-[var(--dd-accent-amber)]'
                          : 'bg-[var(--dd-accent-cyan)]',
                      )}
                      style={{ width: `${Math.max(4, Math.min(100, qualityScore))}%` }}
                    />
                  </div>
                )}
                <div className="truncate font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
                  {profile
                    ? `${formatCount(profile.warnings.length)} schema warning${profile.warnings.length === 1 ? '' : 's'}`
                    : profilingStatus === 'error'
                      ? 'Profiling error'
                      : 'Pending profile'}
                </div>
              </>
            )}
          </div>
        </div>

        {/* 4. Missing Cells */}
        <div className="relative flex flex-col justify-between gap-2 px-4 py-3.5">
          {missingIsElevated && (
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(90deg,var(--dd-accent-amber),transparent_75%)]"
              aria-hidden="true"
            />
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
              Missing Cells
            </span>
            <Grid2x2X
              className={cn(
                'h-3.5 w-3.5 shrink-0',
                missingIsElevated
                  ? 'text-[var(--dd-accent-amber)]'
                  : 'text-[var(--dd-text-muted)]',
              )}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0 space-y-0.5">
            {isProfilingLoading ? (
              <div
                className="space-y-1.5"
                aria-label="Computing missing values"
              >
                <div className="h-6 w-14 rounded-[var(--dd-radius-xs)] bg-[var(--dd-surface-elevated)] dd-anim-data-load" />
                <div className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                  Auditing completeness…
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <div
                    className={cn(
                      'font-mono text-[1.45rem] font-semibold leading-none tracking-[-0.02em] dd-tabular',
                      missingIsElevated
                        ? 'text-[var(--dd-accent-amber)]'
                        : 'text-[var(--dd-text-primary)]',
                    )}
                  >
                    {missingCount !== null ? formatCount(missingCount) : '—'}
                  </div>
                  {missingPct !== null && (
                    <span className="font-mono text-[0.625rem] text-[var(--dd-text-muted)] dd-tabular">
                      {missingPct.toFixed(1)}%
                    </span>
                  )}
                </div>
                {populatedPct !== null && (
                  <div
                    className="mt-1.5 h-[2px] w-full overflow-hidden bg-[var(--dd-border-subtle)]"
                    aria-hidden="true"
                  >
                    <div
                      className={cn(
                        'h-full',
                        missingIsElevated
                          ? 'bg-[var(--dd-accent-amber)]'
                          : 'bg-[var(--dd-status-verified)]',
                      )}
                      style={{ width: `${populatedPct}%` }}
                    />
                  </div>
                )}
                <div className="truncate font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
                  {populatedPct !== null
                    ? `${populatedPct.toFixed(1)}% cells populated`
                    : 'Awaiting profile'}
                </div>
              </>
            )}
          </div>
        </div>

        {/* 5. Active Cases & AI Brief */}
        <Link
          to={hasVerifiedAiBrief ? '/assistant' : '/investigation'}
          className="group relative flex flex-col justify-between gap-2 px-4 py-3.5 transition-colors duration-150 hover:bg-[var(--dd-surface-elevated)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-accent-cyan)]">
              Active Cases
            </span>
            <FolderKanban
              className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="font-mono text-[1.45rem] font-semibold leading-none tracking-[-0.02em] text-[var(--dd-text-primary)] dd-tabular">
              {formatCount(activeCasesCount)}
            </div>
            <div className="truncate font-mono text-[0.6875rem] text-[var(--dd-accent-cyan)] transition-colors group-hover:text-[var(--dd-accent-cyan-hover)]">
              {hasVerifiedAiBrief ? 'AI Brief ready →' : 'Open Investigation →'}
            </div>
          </div>
        </Link>
      </div>
    </section>
  );
}
