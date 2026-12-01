import { Clock } from 'lucide-react';
import type { CaseTimelineEvent } from '@/types';
import { formatCount } from '@/utils';
import { formatCaseTimestamp } from './caseLabels';

interface CaseTimelinePanelProps {
  readonly timeline: readonly CaseTimelineEvent[];
}

/**
 * Module 09 — Chronological Investigation Activity Timeline.
 * Displays privacy-safe audit events for every case lifecycle action.
 */
export function CaseTimelinePanel({ timeline }: CaseTimelinePanelProps) {
  const ordered = [...timeline].reverse();

  return (
    <section
      data-testid="case-timeline-panel"
      aria-label="Investigation activity timeline"
      className="dd-surface-primary overflow-hidden"
    >
      <header className="flex items-center justify-between gap-2 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-5 py-3">
        <div className="flex items-center gap-2 font-mono text-[0.67rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
          <Clock className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
          <span>
            Activity Timeline · {formatCount(timeline.length)}{' '}
            {timeline.length === 1 ? 'Event' : 'Events'}
          </span>
        </div>
        <span className="font-mono text-[0.65rem] text-[var(--dd-text-muted)]">
          Newest first
        </span>
      </header>

      <div className="p-5">
        <ol className="relative space-y-3.5 border-l border-[var(--dd-border-default)] pl-4">
          {ordered.map((evt, idx) => (
            <li
              key={evt.id}
              data-testid={`timeline-event-${evt.type}`}
              className="relative flex items-start justify-between gap-3 border-b border-[var(--dd-border-subtle)] pb-3 last:border-b-0 last:pb-0"
            >
              <span
                className={
                  idx === 0
                    ? 'absolute top-1.5 -left-[20.5px] h-2 w-2 rounded-full bg-[var(--dd-accent-cyan)] ring-2 ring-[var(--dd-surface-primary)]'
                    : 'absolute top-1.5 -left-[20px] h-1.5 w-1.5 rounded-full bg-[var(--dd-border-strong)] ring-2 ring-[var(--dd-surface-primary)]'
                }
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-0.5">
                <div className="text-[0.8125rem] font-medium text-[var(--dd-text-primary)]">
                  {evt.label}
                </div>
                {evt.detail && (
                  <div className="truncate font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                    {evt.detail}
                  </div>
                )}
              </div>
              <time
                dateTime={new Date(evt.timestamp).toISOString()}
                className="shrink-0 font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular"
              >
                {formatCaseTimestamp(evt.timestamp)}
              </time>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
