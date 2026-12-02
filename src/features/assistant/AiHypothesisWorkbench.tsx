import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookmarkPlus,
  Check,
  Clock,
  FolderPlus,
  Scale,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  AiBriefGenerationData,
  DatasetInsight,
  DatasetProfileSummary,
  InvestigationCase,
} from '@/types';
import { cn, formatCount } from '@/utils';
import { EpistemicBadge, type EpistemicTier } from './EpistemicClassification';

export type HypothesisTriageStatus =
  | 'unreviewed'
  | 'accepted'
  | 'needs_review'
  | 'rejected';

export interface StructuredHypothesisItem {
  readonly id: string;
  readonly source: 'ai_connection' | 'case_analysis' | 'statistical_finding';
  readonly title: string;
  readonly statement: string;
  readonly supportingEvidence: readonly string[];
  readonly contradictingOrGaps: readonly string[];
  readonly nextVerificationStep: string;
  readonly findingIds: readonly string[];
  readonly columnIds: readonly string[];
  readonly confidenceLabel: string;
  readonly baseTier: EpistemicTier;
}

interface AiHypothesisWorkbenchProps {
  readonly briefData: AiBriefGenerationData | null;
  readonly selectedCase: InvestigationCase | null;
  readonly profile: DatasetProfileSummary;
  readonly findingsById: ReadonlyMap<string, DatasetInsight>;
  readonly allFindings: readonly DatasetInsight[];
  readonly triageMap: Readonly<Record<string, HypothesisTriageStatus>>;
  readonly savedJournalIds: ReadonlySet<string>;
  readonly onSetTriage: (
    hypothesisId: string,
    decision: HypothesisTriageStatus,
  ) => void;
  readonly onSaveToCaseJournal: (
    hypothesis: StructuredHypothesisItem,
    decision: HypothesisTriageStatus,
  ) => void;
  readonly onPromoteToNewCase: ((
    hypothesis: StructuredHypothesisItem,
    decision: HypothesisTriageStatus,
  ) => void) | null;
}

function getEffectiveTier(
  baseTier: EpistemicTier,
  triage: HypothesisTriageStatus,
): EpistemicTier {
  if (triage === 'accepted') return 'investigator_conclusion';
  return baseTier;
}

function getColumnName(
  profile: DatasetProfileSummary,
  columnId: string,
): string {
  return (
    profile.columns.find((c) => c.columnId === columnId)?.name ?? columnId
  );
}

/**
 * Structured Hypothesis Workbench & Epistemological Triage Panel.
 * Separates supporting evidence from contradicting explanations/methodological gaps,
 * allows investigator triage (Accept / Review / Reject), and saves triaged hypotheses
 * cleanly into InvestigationContext in-memory (no raw rows persisted or leaked).
 */
export function AiHypothesisWorkbench({
  briefData,
  selectedCase,
  profile,
  findingsById,
  allFindings,
  triageMap,
  savedJournalIds,
  onSetTriage,
  onSaveToCaseJournal,
  onPromoteToNewCase,
}: AiHypothesisWorkbenchProps) {
  const hypotheses = useMemo<readonly StructuredHypothesisItem[]>(() => {
    const items: StructuredHypothesisItem[] = [];

    if (briefData) {
      for (const conn of briefData.connections) {
        items.push({
          id: `conn:${conn.id}`,
          source: 'ai_connection',
          title: conn.title,
          statement: conn.possibleInterpretation,
          supportingEvidence: [
            conn.evidenceSummary,
            ...conn.findingIds.map((fid) => {
              const found = findingsById.get(fid);
              return found ? `${found.title} (${found.severity})` : fid;
            }),
          ],
          contradictingOrGaps:
            conn.alternativeExplanations.length > 0
              ? [
                  ...conn.alternativeExplanations,
                  'Aggregate-only AI synthesis cannot verify row-level causality; inspect source cells in Explorer.',
                ]
              : [
                  'No explicit counter-hypothesis returned; verify confounding variables and sample coverage in Statistical Analysis.',
                ],
          nextVerificationStep: conn.suggestedInvestigation,
          findingIds: conn.findingIds,
          columnIds: conn.columnIds,
          confidenceLabel: `${conn.confidence} confidence`,
          baseTier: 'ai_hypothesis',
        });
      }
    }

    if (selectedCase) {
      for (const record of selectedCase.aiAnalyses) {
        for (let idx = 0; idx < record.data.possibleConnections.length; idx++) {
          const text = record.data.possibleConnections[idx];
          if (!text) continue;
          items.push({
            id: `case:${record.id}:${idx}`,
            source: 'case_analysis',
            title: `Case Hypothesis · ${record.question.slice(0, 64)}${record.question.length > 64 ? '…' : ''}`,
            statement: text,
            supportingEvidence:
              record.data.supportedConclusions.length > 0
                ? record.data.supportedConclusions.slice(0, 3)
                : [`Grounded in case findings (${record.data.supportType}).`],
            contradictingOrGaps: [
              ...record.data.alternativeExplanations,
              ...record.data.caveats,
            ].slice(0, 4),
            nextVerificationStep:
              record.data.additionalEvidenceToExamine[0] ??
              record.data.unansweredQuestions[0] ??
              'Inspect supporting case evidence on the Investigation Wall.',
            findingIds: record.data.referencedFindingIds,
            columnIds: record.data.referencedColumnIds,
            confidenceLabel: record.data.supportType.replace(/_/g, ' '),
            baseTier: 'ai_hypothesis',
          });
        }
      }
    }

    return items;
  }, [briefData, findingsById, selectedCase]);

  const topComputedFindings = useMemo(
    () =>
      allFindings
        .filter(
          (f) =>
            f.severity === 'critical' ||
            f.severity === 'high' ||
            f.severity === 'medium',
        )
        .slice(0, 4),
    [allFindings],
  );

  const summaryCounts = useMemo(() => {
    let accepted = 0;
    let needsReview = 0;
    let rejected = 0;
    for (const h of hypotheses) {
      const status = triageMap[h.id] ?? 'unreviewed';
      if (status === 'accepted') accepted += 1;
      else if (status === 'needs_review') needsReview += 1;
      else if (status === 'rejected') rejected += 1;
    }
    return { accepted, needsReview, rejected, total: hypotheses.length };
  }, [hypotheses, triageMap]);

  return (
    <section
      data-testid="ai-hypothesis-workbench"
      aria-label="Hypothesis Workbench and Deterministic Finding Limitations"
      className="dd-surface-primary overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/50 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Scale
            className="h-4 w-4 text-[var(--dd-accent-manila)]"
            aria-hidden="true"
          />
          <h2 className="font-mono text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-[var(--dd-text-primary)]">
            Hypothesis Triage &amp; Evidence Balance
          </h2>
          <EpistemicBadge tier="ai_hypothesis" compact />
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
          <span>{formatCount(summaryCounts.total)} AI hypotheses</span>
          <span className="text-[var(--dd-status-verified)]">
            {formatCount(summaryCounts.accepted)} accepted
          </span>
          <span className="text-[var(--dd-status-warning)]">
            {formatCount(summaryCounts.needsReview)} review
          </span>
          <span className="text-[var(--dd-status-anomaly)]">
            {formatCount(summaryCounts.rejected)} rejected
          </span>
        </div>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        {/* AI-Generated Hypotheses with Supporting vs Contradicting Split + Triage */}
        {hypotheses.length > 0 ? (
          <div className="space-y-4">
            {hypotheses.map((item) => {
              const decision = triageMap[item.id] ?? 'unreviewed';
              const effectiveTier = getEffectiveTier(item.baseTier, decision);
              const isSaved = savedJournalIds.has(item.id);

              return (
                <article
                  key={item.id}
                  data-testid={`hypothesis-card-${item.id}`}
                  data-triage-status={decision}
                  className={cn(
                    'rounded-[var(--dd-radius-md)] border bg-[var(--dd-surface-elevated)]/40 p-4 transition-colors',
                    decision === 'accepted'
                      ? 'border-[var(--dd-status-verified-border)]'
                      : decision === 'needs_review'
                        ? 'border-[var(--dd-status-warning-border)]'
                        : decision === 'rejected'
                          ? 'border-[var(--dd-border-subtle)] opacity-75'
                          : 'border-[var(--dd-border-default)]',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <EpistemicBadge tier={effectiveTier} compact />
                        <span className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-1.5 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
                          {item.confidenceLabel}
                        </span>
                        {decision !== 'unreviewed' && (
                          <span
                            className={cn(
                              'font-mono text-[0.625rem] font-semibold uppercase tracking-[0.06em]',
                              decision === 'accepted'
                                ? 'text-[var(--dd-status-verified)]'
                                : decision === 'needs_review'
                                  ? 'text-[var(--dd-status-warning)]'
                                  : 'text-[var(--dd-status-anomaly)]',
                            )}
                          >
                            Status: {decision.replace('_', ' ')}
                          </span>
                        )}
                      </div>
                      <h3 className="text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                        {item.title}
                      </h3>
                      <p className="text-[0.84375rem] leading-relaxed text-[var(--dd-text-secondary)]">
                        {item.statement}
                      </p>
                    </div>

                    {/* Investigator Triage Controls */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`triage-accept-${item.id}`}
                        onClick={() => onSetTriage(item.id, 'accepted')}
                        className={cn(
                          'inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border px-2.5 py-1 font-mono text-[0.6875rem] transition-colors',
                          decision === 'accepted'
                            ? 'border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-subtle)] text-[var(--dd-status-verified)]'
                            : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-status-verified-border)] hover:text-[var(--dd-status-verified)]',
                        )}
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>Accept</span>
                      </button>

                      <button
                        type="button"
                        data-testid={`triage-review-${item.id}`}
                        onClick={() => onSetTriage(item.id, 'needs_review')}
                        className={cn(
                          'inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border px-2.5 py-1 font-mono text-[0.6875rem] transition-colors',
                          decision === 'needs_review'
                            ? 'border-[var(--dd-status-warning-border)] bg-[var(--dd-status-warning-subtle)] text-[var(--dd-status-warning)]'
                            : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-status-warning-border)] hover:text-[var(--dd-status-warning)]',
                        )}
                      >
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>Review</span>
                      </button>

                      <button
                        type="button"
                        data-testid={`triage-reject-${item.id}`}
                        onClick={() => onSetTriage(item.id, 'rejected')}
                        className={cn(
                          'inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border px-2.5 py-1 font-mono text-[0.6875rem] transition-colors',
                          decision === 'rejected'
                            ? 'border-[var(--dd-status-anomaly-border)] bg-[var(--dd-status-anomaly-subtle)] text-[var(--dd-status-anomaly)]'
                            : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-status-anomaly-border)] hover:text-[var(--dd-status-anomaly)]',
                        )}
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>

                  {/* Supporting vs Contradicting / Gaps Dual Columns */}
                  <div className="mt-3.5 grid gap-3 lg:grid-cols-2">
                    <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)]/40 bg-[var(--dd-surface-recessed)]/60 p-3">
                      <div className="mb-1.5 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.07em] text-[var(--dd-accent-cyan)]">
                        Supporting / Corroborating Evidence
                      </div>
                      <ul className="space-y-1 text-[0.78125rem] text-[var(--dd-text-secondary)]">
                        {item.supportingEvidence.map((ev, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--dd-accent-cyan)]" />
                            <span>{ev}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-warning-border)]/40 bg-[var(--dd-surface-recessed)]/60 p-3">
                      <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.07em] text-[var(--dd-status-warning)]">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        <span>Contradicting / Competing Explanations &amp; Gaps</span>
                      </div>
                      <ul className="space-y-1 text-[0.78125rem] text-[var(--dd-text-secondary)]">
                        {item.contradictingOrGaps.map((gap, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--dd-status-warning)]" />
                            <span>{gap}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Source References + Next Verification + Case Journal Promotion */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--dd-border-subtle)] pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.findingIds.map((fid) => (
                        <Link
                          key={fid}
                          to={`/investigation?finding=${encodeURIComponent(fid)}`}
                          className="inline-flex items-center gap-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-subtle)] px-2 py-0.5 font-mono text-[0.6875rem] text-[var(--dd-accent-cyan)] hover:underline"
                        >
                          <span>{fid}</span>
                          <ArrowUpRight className="h-2.5 w-2.5" aria-hidden="true" />
                        </Link>
                      ))}
                      {item.columnIds.map((cid) => (
                        <Link
                          key={cid}
                          to={`/explorer?column=${encodeURIComponent(cid)}`}
                          className="inline-flex items-center gap-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-2 py-0.5 font-mono text-[0.6875rem] text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
                        >
                          <span>col: {getColumnName(profile, cid)}</span>
                          <ArrowUpRight className="h-2.5 w-2.5" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedCase ? (
                        <button
                          type="button"
                          data-testid={`save-hypothesis-journal-${item.id}`}
                          onClick={() => onSaveToCaseJournal(item, decision)}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border px-2.5 py-1 font-mono text-[0.6875rem] transition-colors',
                            isSaved
                              ? 'border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-subtle)] text-[var(--dd-status-verified)]'
                              : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] text-[var(--dd-text-primary)] hover:border-[var(--dd-accent-cyan-border)]',
                          )}
                        >
                          <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {isSaved
                              ? 'Logged to Case Journal'
                              : 'Save to Case Journal'}
                          </span>
                        </button>
                      ) : onPromoteToNewCase ? (
                        <button
                          type="button"
                          data-testid={`promote-hypothesis-case-${item.id}`}
                          onClick={() => onPromoteToNewCase(item, decision)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.6875rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)]"
                        >
                          <FolderPlus className="h-3 w-3" aria-hidden="true" />
                          <span>Promote to New Case</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/40 p-4 text-[0.8125rem] text-[var(--dd-text-secondary)]">
            Generate an Investigation Brief or run Case Hypothesis Analysis to
            populate testable AI hypotheses. Deterministic computed statistical
            findings below remain available offline.
          </div>
        )}

        {/* Deterministic Computed Statistical Findings & Limitations Reference */}
        {topComputedFindings.length > 0 && (
          <div className="space-y-2.5 border-t border-[var(--dd-border-subtle)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.07em] text-[var(--dd-text-primary)]">
                  Deterministic Computed Findings &amp; Bounds (Offline Baseline)
                </span>
                <EpistemicBadge tier="computed_stat" compact />
              </div>
              <Link
                to="/analysis"
                className="inline-flex items-center gap-1 font-mono text-[0.6875rem] text-[var(--dd-accent-cyan)] hover:underline"
              >
                <span>Open Statistical Analysis</span>
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {topComputedFindings.map((finding) => (
                <div
                  key={finding.id}
                  className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-elevated)]/30 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/investigation?finding=${encodeURIComponent(finding.id)}`}
                      className="text-[0.8125rem] font-medium text-[var(--dd-text-primary)] hover:text-[var(--dd-accent-cyan)] hover:underline"
                    >
                      {finding.title}
                    </Link>
                    <span className="font-mono text-[0.625rem] uppercase text-[var(--dd-accent-cyan)]">
                      {finding.severity}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[0.75rem] text-[var(--dd-text-muted)]">
                    {finding.explanation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
