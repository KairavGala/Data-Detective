import { useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  ChevronUp,
  FileText,
  FolderPlus,
  Table2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { DatasetInsight, InvestigationCaseStatus } from '@/types';
import { cn, formatCount } from '@/utils';
import {
  buildExplorerColumnUrl,
  buildExplorerRowUrl,
  buildVisualizationUrl,
  CLASSIFICATION_META,
  CONFIDENCE_LABELS,
  getChartActionLabel,
  SEVERITY_META,
} from './investigationLabels';

export interface LinkedCaseRef {
  readonly id: string;
  readonly title: string;
  readonly status: InvestigationCaseStatus;
}

interface InsightCardProps {
  readonly insight: DatasetInsight;
  readonly initiallyExpanded?: boolean;
  readonly isHighlighted?: boolean;
  readonly isSelected?: boolean;
  readonly onToggleSelect?: (findingId: string) => void;
  readonly linkedCases?: readonly LinkedCaseRef[];
  readonly availableCases?: readonly { readonly id: string; readonly title: string }[];
  readonly onCreateCaseFromFinding?: (finding: DatasetInsight) => void;
  readonly onAttachToCase?: (caseId: string, finding: DatasetInsight) => void;
  readonly onOpenCase?: (caseId: string) => void;
}

/**
 * Single-elevation forensic finding card displaying classification distinction,
 * severity, evidence strength, affected-column Explorer jumps, associated chart
 * navigation, Module 09 case assignment controls, and an expandable evidence &
 * record-anomaly drawer.
 */
export function InsightCard({
  insight,
  initiallyExpanded = false,
  isHighlighted = false,
  isSelected = false,
  onToggleSelect,
  linkedCases = [],
  availableCases = [],
  onCreateCaseFromFinding,
  onAttachToCase,
  onOpenCase,
}: InsightCardProps) {
  const [isExpanded, setIsExpanded] = useState(initiallyExpanded);

  const sevMeta = SEVERITY_META[insight.severity];
  const clsMeta = CLASSIFICATION_META[insight.classification];
  const primaryColId = insight.affectedColumnIds[0];

  const hasRecordSamples =
    insight.recordAnomalies !== undefined && insight.recordAnomalies.length > 0;

  const linkedCaseIds = new Set(linkedCases.map((c) => c.id));
  const attachableCases = availableCases.filter((c) => !linkedCaseIds.has(c.id));

  const topAccentClass = isHighlighted
    ? 'bg-[linear-gradient(90deg,var(--dd-accent-cyan),transparent_70%)] opacity-90'
    : insight.classification === 'data_quality_issue'
      ? 'bg-[linear-gradient(90deg,var(--dd-status-anomaly),transparent_65%)] opacity-80'
      : insight.classification === 'statistical_outlier' ||
          insight.severity === 'critical' ||
          insight.severity === 'high'
        ? 'bg-[linear-gradient(90deg,var(--dd-status-warning),transparent_65%)] opacity-80'
        : 'bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_55%)] opacity-65';

  return (
    <article
      data-testid={`insight-card-${insight.id}`}
      data-insight-severity={insight.severity}
      data-insight-classification={insight.classification}
      data-insight-highlighted={isHighlighted ? 'true' : undefined}
      className={cn(
        'dd-surface-primary relative overflow-hidden transition-colors hover:border-[var(--dd-border-strong)]',
        isHighlighted &&
          'border-[var(--dd-accent-cyan-border)] ring-1 ring-[var(--dd-accent-cyan-border)]',
      )}
    >
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-px',
          topAccentClass,
        )}
        aria-hidden="true"
      />

      {/* Top recessed metadata rail */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/75 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[0.65rem] uppercase tracking-[0.08em]">
          {onToggleSelect && (
            <input
              type="checkbox"
              aria-label={`Select finding ${insight.title}`}
              checked={isSelected}
              onChange={() => onToggleSelect(insight.id)}
              className="h-3.5 w-3.5 cursor-pointer accent-[var(--dd-accent-cyan)]"
            />
          )}
          <span
            className={cn('font-semibold', clsMeta.textClass)}
            title={clsMeta.fullLabel}
          >
            {clsMeta.shortLabel}
          </span>
          <span className="text-[var(--dd-text-muted)]" aria-hidden="true">
            ·
          </span>
          <span className={cn('font-semibold', sevMeta.textClass)}>
            {sevMeta.label}
          </span>
          <span className="text-[var(--dd-text-muted)]" aria-hidden="true">
            ·
          </span>
          <span className="text-[var(--dd-text-muted)]">
            {CONFIDENCE_LABELS[insight.confidence]}
          </span>
          {linkedCases.length > 0 && (
            <>
              <span className="text-[var(--dd-text-muted)]" aria-hidden="true">
                ·
              </span>
              <span className="text-[var(--dd-status-verified)]">
                In {linkedCases.map((c) => c.id).join(', ')}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          aria-label={`Toggle evidence details for ${insight.title}`}
          className="inline-flex cursor-pointer items-center gap-1 font-mono text-[0.71875rem] font-medium text-[var(--dd-accent-cyan)] transition-colors hover:text-[var(--dd-accent-cyan-hover)] whitespace-nowrap"
        >
          <span>{isExpanded ? 'Hide Evidence' : 'Inspect Evidence'}</span>
          {isExpanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Main Forensic Card Body */}
      <div className="space-y-3 p-4">
        {/* Title & Explanation */}
        <div className="space-y-1">
          <h4 className="text-[0.9375rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)]">
            {insight.title}
          </h4>
          <p className="text-[0.8125rem] leading-relaxed text-[var(--dd-text-secondary)]">
            {insight.explanation}
          </p>
        </div>

        {/* Key Inline Numerical Evidence Strip */}
        <dl className="grid grid-cols-2 divide-y divide-[var(--dd-border-subtle)] rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/80 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {insight.evidence.map((metric) => (
            <div key={metric.label} className="min-w-0 space-y-0.5 px-3 py-2">
              <dt className="font-mono text-[0.61rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
                {metric.label}
              </dt>
              <dd className="truncate font-mono text-[0.8125rem] font-medium text-[var(--dd-text-primary)] dd-tabular">
                {metric.value}
              </dd>
            </div>
          ))}
        </dl>

        {/* Suggested Investigation Action */}
        <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] border-l-2 border-l-[var(--dd-accent-cyan-border)] bg-[var(--dd-surface-recessed)]/80 px-3 py-2 text-[0.78125rem] text-[var(--dd-text-secondary)]">
          <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
            Suggested Action:{' '}
          </span>
          {insight.suggestedAction}
        </div>

        {/* Cross-Module Navigation & Case Workflow Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--dd-border-subtle)] pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {insight.affectedColumnIds.map((colId, idx) => {
              const colName = insight.affectedColumnNames[idx] ?? colId;
              return (
                <Link
                  key={colId}
                  to={buildExplorerColumnUrl(colId)}
                  className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.71875rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-accent-cyan)]"
                >
                  <Table2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Inspect {colName}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </Link>
              );
            })}

            {insight.recommendedChart && (
              <Link
                to={buildVisualizationUrl(insight.recommendedChart)}
                className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-2.5 py-1 font-mono text-[0.71875rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:bg-[var(--dd-accent-cyan)]/20 whitespace-nowrap"
              >
                <BarChart3
                  className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                  aria-hidden="true"
                />
                <span>
                  Open {getChartActionLabel(insight.recommendedChart.chartType)}
                </span>
              </Link>
            )}
          </div>

          {/* Module 09 Case Actions */}
          {(onCreateCaseFromFinding || onOpenCase) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {linkedCases.length > 0 && onOpenCase ? (
                linkedCases.map((linked) => (
                  <button
                    key={linked.id}
                    type="button"
                    onClick={() => onOpenCase(linked.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-verified)]/40 bg-[var(--dd-bg-canvas)]/75 px-2.5 py-1 font-mono text-[0.71875rem] text-[var(--dd-status-verified)] transition-colors hover:border-[var(--dd-accent-cyan-border)] whitespace-nowrap"
                  >
                    <span>Open {linked.id}</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                ))
              ) : (
                onCreateCaseFromFinding && (
                  <button
                    type="button"
                    data-testid={`create-case-from-${insight.id}`}
                    onClick={() => onCreateCaseFromFinding(insight)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.71875rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-accent-cyan)] whitespace-nowrap"
                  >
                    <FolderPlus className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Create Case</span>
                  </button>
                )
              )}

              {attachableCases.length > 0 && onAttachToCase && (
                <select
                  aria-label={`Attach ${insight.title} to existing case`}
                  defaultValue=""
                  onChange={(e) => {
                    const targetCaseId = e.target.value;
                    if (!targetCaseId) return;
                    onAttachToCase(targetCaseId, insight);
                    e.target.value = '';
                  }}
                  className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2 py-1 font-mono text-[0.71875rem] text-[var(--dd-text-secondary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                >
                  <option value="">Attach to Case…</option>
                  {attachableCases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id}: {c.title.slice(0, 36)}
                    </option>
                  ))}
                </select>
              )}
              <Link
                to={`/reports?source=findings&finding=${encodeURIComponent(insight.id)}`}
                className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)] px-2.5 py-1 font-mono text-[0.71875rem] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)] whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Include in Report</span>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Expandable Evidence & Record-Level Anomaly Samples */}
      {isExpanded && (
        <div
          data-testid={`insight-evidence-drawer-${insight.id}`}
          className="space-y-3 border-t border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/80 px-4 py-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[0.65rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
            <span>Classification: {clsMeta.fullLabel}</span>
            <span>Finding ID: {insight.id}</span>
          </div>

          {hasRecordSamples && insight.recordAnomalies && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[0.75rem] text-[var(--dd-text-secondary)]">
                <span className="font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                  Flagged Record Samples (
                  {formatCount(insight.recordAnomalies.length)}
                  {insight.totalAnomalyCount &&
                  insight.totalAnomalyCount > insight.recordAnomalies.length
                    ? ` of ${formatCount(insight.totalAnomalyCount)} total`
                    : ''}
                  )
                </span>
                <span className="font-mono text-[0.67rem] text-[var(--dd-text-muted)]">
                  Original 1-based dataset row numbers
                </span>
              </div>

              <div className="overflow-x-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)]">
                <table className="w-full border-collapse text-left font-mono text-[0.75rem]">
                  <thead>
                    <tr className="border-b border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)]/70 text-[0.67rem] font-semibold uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                      <th className="px-3 py-2">Row #</th>
                      <th className="px-3 py-2">Observed Value</th>
                      <th className="px-3 py-2">Basis</th>
                      <th className="px-3 py-2 text-right">Explorer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--dd-border-subtle)]">
                    {insight.recordAnomalies.map((sample) => (
                      <tr
                        key={`${insight.id}-row-${sample.rowNumber}`}
                        className="transition-colors hover:bg-[var(--dd-surface-hover)]/45"
                      >
                        <td className="px-3 py-2 text-[var(--dd-text-primary)] dd-tabular whitespace-nowrap">
                          #{formatCount(sample.rowNumber)}
                        </td>
                        <td className="max-w-[180px] truncate px-3 py-2 text-[var(--dd-text-primary)] dd-tabular">
                          {sample.value}
                        </td>
                        <td className="px-3 py-2 text-[var(--dd-text-secondary)]">
                          {sample.reason}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <Link
                            to={buildExplorerRowUrl(
                              sample.rowNumber,
                              primaryColId,
                            )}
                            className="inline-flex items-center gap-1 text-[var(--dd-accent-cyan)] hover:text-[var(--dd-accent-cyan-hover)]"
                          >
                            <span>Inspect Row #{formatCount(sample.rowNumber)}</span>
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
