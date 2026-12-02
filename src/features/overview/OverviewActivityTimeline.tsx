import { useMemo } from 'react';
import {
  Activity,
  Clock,
  Crosshair,
  Database,
  FileText,
  TerminalSquare,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import type {
  DatasetInvestigationSummary,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  ImportedDataset,
  InvestigationCase,
  InvestigationReport,
} from '@/types';
import { cn, formatCount, formatTimestamp } from '@/utils';

interface OverviewActivityTimelineProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary | null;
  readonly stats: DatasetStatisticalSummary | null;
  readonly investigation: DatasetInvestigationSummary | null;
  readonly activeCases: readonly InvestigationCase[];
  readonly sessionReports: readonly InvestigationReport[];
  readonly aiBriefGeneratedAt?: string | null;
}

interface ActivityEntry {
  readonly id: string;
  readonly timestampMs: number;
  readonly tag: string;
  readonly title: string;
  readonly detail: string;
  readonly tone: 'cyan' | 'verified' | 'warning' | 'manila';
  readonly to: string;
  readonly icon: 'dataset' | 'stats' | 'case' | 'ai' | 'report';
}

function parseIsoOrFallback(iso: string | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Compact factual session event stream built exclusively from real timestamps
 * in DatasetContext, InvestigationContext, and ReportContext.
 */
export function OverviewActivityTimeline({
  dataset,
  profile,
  stats,
  investigation,
  activeCases,
  sessionReports,
  aiBriefGeneratedAt = null,
}: OverviewActivityTimelineProps) {
  const entries = useMemo<readonly ActivityEntry[]>(() => {
    const items: ActivityEntry[] = [];

    // 1. Real Dataset Import Event
    items.push({
      id: `ingest-${dataset.id}`,
      timestampMs: dataset.importedAt,
      tag: 'INGESTION',
      title: `${dataset.fileName} loaded into browser memory`,
      detail: `${formatCount(dataset.rowCount)} rows × ${formatCount(dataset.columnCount)} columns (${dataset.fileType.toUpperCase()})`,
      tone: 'verified',
      to: '/explorer',
      icon: 'dataset',
    });

    // 2. Real Schema Profiling Event
    if (profile) {
      items.push({
        id: `profile-${profile.profiledAt}`,
        timestampMs: profile.profiledAt,
        tag: 'PROFILE',
        title: `Schema quality audited (${profile.quality.overallScore}/100)`,
        detail: `${formatCount(profile.columnCount)} columns · ${formatCount(profile.warnings.length)} schema notice${profile.warnings.length === 1 ? '' : 's'}`,
        tone:
          profile.quality.grade === 'Fair' || profile.quality.grade === 'Poor'
            ? 'warning'
            : 'cyan',
        to: '/analysis',
        icon: 'stats',
      });
    }

    // 3. Real Statistical & Findings Baseline Event
    if (investigation) {
      const anomCount =
        investigation.overview.statisticalOutlierCount +
        investigation.overview.dataQualityIssueCount;
      items.push({
        id: `findings-${investigation.computedAt}`,
        timestampMs: investigation.computedAt,
        tag: 'DETECTION',
        title: `${formatCount(investigation.overview.totalFindings)} automated finding${investigation.overview.totalFindings === 1 ? '' : 's'} surfaced`,
        detail:
          anomCount > 0
            ? `${formatCount(anomCount)} statistical/quality anomalies flagged`
            : 'No statistical outliers or quality anomalies flagged',
        tone: anomCount > 0 ? 'warning' : 'verified',
        to: '/investigation',
        icon: 'stats',
      });
    } else if (stats) {
      items.push({
        id: `stats-${stats.computedAt}`,
        timestampMs: stats.computedAt,
        tag: 'STATISTICS',
        title: 'Descriptive statistics baseline computed',
        detail: `${formatCount(stats.numericColumns.length)} numeric · ${formatCount(stats.categoricalColumns.length)} categorical columns`,
        tone: 'cyan',
        to: '/analysis',
        icon: 'stats',
      });
    }

    // 4. Real Case Timeline Events (from InvestigationContext)
    for (const c of activeCases) {
      for (const evt of c.timeline.slice(0, 3)) {
        items.push({
          id: `case-${c.id}-${evt.id}`,
          timestampMs: evt.timestamp,
          tag: 'CASE LOG',
          title: `${c.title}: ${evt.label}`,
          detail: evt.detail ?? `Case ${c.id}`,
          tone: 'manila',
          to: `/investigation?case=${encodeURIComponent(c.id)}`,
          icon: 'case',
        });
      }
    }

    // 5. Real AI Investigation Brief Event (if generated in session)
    const briefMs = parseIsoOrFallback(aiBriefGeneratedAt ?? undefined);
    if (briefMs > 0) {
      items.push({
        id: `ai-brief-${briefMs}`,
        timestampMs: briefMs,
        tag: 'AI SENTRY',
        title: 'Aggregate AI Investigation Brief generated',
        detail: 'Grounded summary available in AI Assistant',
        tone: 'cyan',
        to: '/assistant',
        icon: 'ai',
      });
    }

    // 6. Real Session Reports
    for (const rep of sessionReports.slice(0, 3)) {
      items.push({
        id: `report-${rep.id}`,
        timestampMs: rep.updatedAt,
        tag: 'DOSSIER',
        title: `Report compiled: ${rep.title}`,
        detail: `${rep.reportType.replace(/_/g, ' ')} · Ready for preview/PDF`,
        tone: 'manila',
        to: '/reports',
        icon: 'report',
      });
    }

    return items
      .sort((a, b) => b.timestampMs - a.timestampMs)
      .slice(0, 7);
  }, [
    activeCases,
    aiBriefGeneratedAt,
    dataset,
    investigation,
    profile,
    sessionReports,
    stats,
  ]);

  return (
    <section
      aria-labelledby="overview-activity-heading"
      data-testid="overview-activity-timeline"
      className="dd-surface-primary overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/75 px-5 py-3">
        <div className="space-y-0.5">
          <DossierLabel code="AUDIT STREAM" label="Session Activity" />
          <h3
            id="overview-activity-heading"
            className="text-[0.9375rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)]"
          >
            Investigative Activity
          </h3>
        </div>
        <span className="font-mono text-[0.65rem] text-[var(--dd-text-muted)] dd-tabular">
          {formatCount(entries.length)} events
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="flex items-center gap-2.5 p-5 text-[0.8rem] text-[var(--dd-text-muted)]">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>No session events recorded yet.</span>
        </div>
      ) : (
        <ol className="divide-y divide-[var(--dd-border-subtle)]">
          {entries.map((entry) => {
            const Icon =
              entry.icon === 'dataset'
                ? Database
                : entry.icon === 'case'
                  ? Crosshair
                  : entry.icon === 'ai'
                    ? TerminalSquare
                    : entry.icon === 'report'
                      ? FileText
                      : Activity;

            const dotClass =
              entry.tone === 'warning'
                ? 'bg-[var(--dd-accent-amber)]'
                : entry.tone === 'verified'
                  ? 'bg-[var(--dd-status-verified)]'
                  : entry.tone === 'manila'
                    ? 'bg-[var(--dd-accent-manila)]'
                    : 'bg-[var(--dd-accent-cyan)]';

            return (
              <li key={entry.id}>
                <Link
                  to={entry.to}
                  className="group flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--dd-surface-elevated)]"
                >
                  <div className="mt-1 flex flex-col items-center gap-1">
                    <span
                      className={cn('h-2 w-2 rounded-full', dotClass)}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[0.625rem] dd-tabular">
                      <span className="text-[var(--dd-text-muted)] uppercase tracking-[0.06em]">
                        {entry.tag}
                      </span>
                      <span className="text-[var(--dd-text-muted)]">
                        {formatTimestamp(entry.timestampMs)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[0.78rem] font-medium text-[var(--dd-text-primary)] group-hover:text-[var(--dd-accent-cyan)]">
                      <Icon
                        className="h-3.5 w-3.5 shrink-0 text-[var(--dd-text-muted)]"
                        aria-hidden="true"
                      />
                      <span className="truncate">{entry.title}</span>
                    </div>
                    <p className="truncate font-mono text-[0.66rem] text-[var(--dd-text-muted)] dd-tabular">
                      {entry.detail}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
