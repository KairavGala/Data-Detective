import {
  AlertCircle,
  ArrowUpRight,
  FolderOpen,
  Loader2,
  Pin,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import type {
  CaseEvidenceItem,
  InvestigationCase,
} from '@/types';
import { formatCount } from '@/utils';
import { EpistemicBadge } from './EpistemicClassification';

interface AiCaseContextPanelProps {
  readonly datasetCases: readonly InvestigationCase[];
  readonly selectedCase: InvestigationCase | null;
  readonly onSelectCaseId: (caseId: string | null) => void;
  readonly scopeQuestionsToCase: boolean;
  readonly onToggleScopeQuestionsToCase: (scoped: boolean) => void;
  readonly onAnalyzeCase: () => void;
  readonly caseAnalysisLoading: boolean;
  readonly caseAnalysisError: string | null;
  readonly isServiceAvailable: boolean;
  readonly onInsertPrompt: (prompt: string) => void;
}

const LIMITATION_AND_FORENSIC_PROBES: readonly {
  readonly label: string;
  readonly prompt: string;
}[] = [
  {
    label: 'Explain Statistical Limitations',
    prompt:
      'Explain the top computed statistical findings, what their distribution assumptions imply, and their key methodological limitations.',
  },
  {
    label: 'Compete Hypotheses vs Noise',
    prompt:
      'What competing explanations could account for the strongest anomalies besides actual operational anomalies or fraud?',
  },
  {
    label: 'Next Verification Tests',
    prompt:
      'Which 3 concrete column or row-level verification checks should the investigator run next in Data Explorer or Statistical Analysis?',
  },
];

function summarizeEvidenceLabel(item: CaseEvidenceItem): string {
  const prefix =
    item.type === 'finding' || item.type === 'related_finding'
      ? 'Finding'
      : item.type === 'column'
        ? 'Column'
        : item.type === 'statistic'
          ? 'Stat'
          : item.type === 'visualization'
            ? 'Chart'
            : item.type === 'record_excerpt'
              ? 'Excerpt'
              : 'Asset';
  return `${prefix}: ${item.title}`;
}

/**
 * Displays active investigation case context, pinned case evidence, case-scoped
 * AI analysis trigger (`mode: 'case'`), and forensic prompt shortcuts for Limitations & Q&A.
 */
export function AiCaseContextPanel({
  datasetCases,
  selectedCase,
  onSelectCaseId,
  scopeQuestionsToCase,
  onToggleScopeQuestionsToCase,
  onAnalyzeCase,
  caseAnalysisLoading,
  caseAnalysisError,
  isServiceAvailable,
  onInsertPrompt,
}: AiCaseContextPanelProps) {
  return (
    <section
      data-testid="ai-case-context-panel"
      aria-label="Investigation Case & Evidence Context"
      className="dd-surface-primary overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/50 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <FolderOpen
            className="h-4 w-4 text-[var(--dd-accent-cyan)]"
            aria-hidden="true"
          />
          <h2 className="font-mono text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-[var(--dd-text-primary)]">
            Active Case & Pinned Evidence Context
          </h2>
          {selectedCase ? (
            <EpistemicBadge tier="observed_fact" compact />
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {datasetCases.length > 0 ? (
            <label className="flex items-center gap-2 font-mono text-[0.72rem] text-[var(--dd-text-secondary)]">
              <span className="uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
                Case
              </span>
              <select
                data-testid="assistant-case-selector"
                value={selectedCase?.id ?? ''}
                onChange={(e) =>
                  onSelectCaseId(e.target.value ? e.target.value : null)
                }
                className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.75rem] text-[var(--dd-text-primary)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
              >
                <option value="">Dataset-Wide Context (No Case Selected)</option>
                {datasetCases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.status} · {c.findingIds.length} findings ·{' '}
                    {c.evidence.length} pinned)
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <Link
              to="/investigation"
              className="inline-flex items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.72rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)]"
            >
              <span>Open Investigation Center</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {selectedCase ? (
          <div className="space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                    {selectedCase.title}
                  </span>
                  <StatusIndicator
                    tone={
                      selectedCase.status === 'resolved'
                        ? 'verified'
                        : selectedCase.priority === 'critical'
                          ? 'anomaly'
                          : 'analytical'
                    }
                    label={`${selectedCase.status.replace('_', ' ')} · ${selectedCase.priority}`}
                  />
                  <span className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
                    {formatCount(selectedCase.findingIds.length)} findings ·{' '}
                    {formatCount(selectedCase.evidence.length)} pinned items ·{' '}
                    {formatCount(selectedCase.notes.length)} notes
                  </span>
                </div>
                {selectedCase.description && (
                  <p className="max-w-3xl text-[0.8125rem] text-[var(--dd-text-secondary)]">
                    {selectedCase.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1.5 font-mono text-[0.72rem] text-[var(--dd-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={scopeQuestionsToCase}
                    onChange={(e) =>
                      onToggleScopeQuestionsToCase(e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-[var(--dd-accent-cyan)]"
                  />
                  <span>Scope Q&amp;A to Case</span>
                </label>

                <button
                  type="button"
                  data-testid="analyze-case-ai-button"
                  disabled={caseAnalysisLoading || !isServiceAvailable}
                  onClick={onAnalyzeCase}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-subtle)] px-3 py-1.5 font-mono text-[0.75rem] font-medium text-[var(--dd-accent-cyan)] transition-colors hover:bg-[var(--dd-accent-cyan)] hover:text-[var(--dd-text-inverse)] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                >
                  {caseAnalysisLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Analyzing Case…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Analyze Case Hypotheses</span>
                    </>
                  )}
                </button>

                <Link
                  to={`/investigation?case=${encodeURIComponent(selectedCase.id)}`}
                  className="inline-flex items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1.5 font-mono text-[0.72rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] whitespace-nowrap"
                >
                  <span>Open Wall</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {caseAnalysisError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-anomaly-border)] bg-[var(--dd-status-anomaly-subtle)] px-3 py-2 text-[0.78125rem] text-[var(--dd-status-anomaly)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{caseAnalysisError}</span>
              </div>
            )}

            {/* Pinned Case Evidence Strip */}
            {selectedCase.evidence.length > 0 ? (
              <div className="space-y-1.5 border-t border-[var(--dd-border-subtle)] pt-3">
                <div className="flex items-center gap-1.5 font-mono text-[0.65rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                  <Pin className="h-3 w-3 text-[var(--dd-accent-manila)]" aria-hidden="true" />
                  <span>Pinned Case Evidence</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedCase.evidence.slice(0, 8).map((ev) => (
                    <span
                      key={ev.id}
                      className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2 py-1 font-mono text-[0.6875rem] text-[var(--dd-text-secondary)]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--dd-accent-manila)]" />
                      <span className="max-w-[220px] truncate">
                        {summarizeEvidenceLabel(ev)}
                      </span>
                    </span>
                  ))}
                  {selectedCase.evidence.length > 8 && (
                    <span className="inline-flex items-center px-1.5 font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                      +{selectedCase.evidence.length - 8} more on Evidence Wall
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="border-t border-[var(--dd-border-subtle)] pt-2.5 text-[0.78125rem] text-[var(--dd-text-muted)]">
                No evidence items pinned to this case yet. You can still triage
                hypotheses below and save notes directly into this case&apos;s
                journal.
              </p>
            )}
          </div>
        ) : (
          <p className="text-[0.8125rem] text-[var(--dd-text-secondary)]">
            {datasetCases.length > 0
              ? 'Select an active investigation case above to inspect pinned evidence and promote AI hypotheses into the Case Journal.'
              : 'No investigation cases opened for this dataset yet. Dataset-wide aggregate context is active — or promote any AI hypothesis below into a new Investigation Case.'}
          </p>
        )}

        {/* Forensic & Statistical Limitation Probe Shortcuts */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--dd-border-subtle)] pt-3">
          <span className="font-mono text-[0.65rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
            Statistical &amp; Limitation Probes:
          </span>
          {LIMITATION_AND_FORENSIC_PROBES.map((probe) => (
            <button
              key={probe.label}
              type="button"
              onClick={() => onInsertPrompt(probe.prompt)}
              className="cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.6875rem] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
            >
              {probe.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
