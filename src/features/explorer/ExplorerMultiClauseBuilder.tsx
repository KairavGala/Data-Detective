import { Plus, Trash2, X } from 'lucide-react';
import { isClauseActive, type ExplorerColumnDescriptor } from '@/engine/explorer';
import type {
  ExplorerClauseCombinator,
  ExplorerClauseOperator,
  ExplorerFilterClause,
} from '@/types';
import { cn } from '@/utils';

interface ExplorerMultiClauseBuilderProps {
  readonly columns: readonly ExplorerColumnDescriptor[];
  readonly clauses: readonly ExplorerFilterClause[];
  readonly combinator: ExplorerClauseCombinator;
  readonly onChangeCombinator: (next: ExplorerClauseCombinator) => void;
  readonly onAddClause: () => void;
  readonly onUpdateClause: (
    clauseId: string,
    patch: Partial<ExplorerFilterClause>,
  ) => void;
  readonly onRemoveClause: (clauseId: string) => void;
  readonly onClearClauses: () => void;
  readonly onClose?: () => void;
}

const OPERATOR_LABELS: Readonly<
  Record<ExplorerClauseOperator, { readonly label: string; readonly needsVal: boolean; readonly isRange?: boolean }>
> = {
  contains: { label: 'contains', needsVal: true },
  not_contains: { label: 'not contains', needsVal: true },
  equals: { label: 'equals', needsVal: true },
  gt: { label: '>', needsVal: true },
  gte: { label: '>=', needsVal: true },
  lt: { label: '<', needsVal: true },
  lte: { label: '<=', needsVal: true },
  between: { label: 'between', needsVal: true, isRange: true },
  is_missing: { label: 'is missing', needsVal: false },
  not_missing: { label: 'not missing', needsVal: false },
};

const OPERATORS: readonly ExplorerClauseOperator[] = [
  'contains',
  'not_contains',
  'equals',
  'gt',
  'gte',
  'lt',
  'lte',
  'between',
  'is_missing',
  'not_missing',
];

/**
 * Multi-clause forensic query builder allowing chained FIELD / OPERATOR / VALUE
 * predicates combined with logical AND / OR evaluation.
 */
export function ExplorerMultiClauseBuilder({
  columns,
  clauses,
  combinator,
  onChangeCombinator,
  onAddClause,
  onUpdateClause,
  onRemoveClause,
  onClearClauses,
  onClose,
}: ExplorerMultiClauseBuilderProps) {
  return (
    <section
      aria-label="Multi-clause forensic query builder"
      data-testid="explorer-clause-builder"
      className="dd-surface-elevated relative overflow-hidden"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-[linear-gradient(90deg,var(--dd-accent-cyan),transparent_65%)]"
        aria-hidden="true"
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/65 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[0.68rem] font-semibold tracking-[0.08em] text-[var(--dd-text-secondary)] uppercase">
            Multi-Clause Query
          </span>
          <div
            role="group"
            aria-label="Clause logical combinator"
            className="inline-flex rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] p-0.5 font-mono text-[0.68rem]"
          >
            {(['AND', 'OR'] as const).map((mode) => {
              const active = combinator === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeCombinator(mode)}
                  className={cn(
                    'cursor-pointer rounded-[2px] px-2 py-0.5 transition-colors',
                    active
                      ? 'bg-[var(--dd-accent-cyan-dim)] font-semibold text-[var(--dd-accent-cyan)]'
                      : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
                  )}
                >
                  Match {mode === 'AND' ? 'ALL (AND)' : 'ANY (OR)'}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onAddClause}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-2.5 py-1 font-mono text-[0.7rem] text-[var(--dd-text-primary)] transition-colors hover:bg-[var(--dd-accent-cyan)]/20"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>Add Clause</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {clauses.length > 0 && (
            <button
              type="button"
              onClick={onClearClauses}
              className="cursor-pointer font-mono text-[0.7rem] text-[var(--dd-text-muted)] transition-colors hover:text-[var(--dd-status-anomaly)]"
            >
              Clear Clauses
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close query builder"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--dd-radius-xs)] text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-hover)] hover:text-[var(--dd-text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2 px-4 py-3">
        {clauses.length === 0 ? (
          <p className="font-mono text-[0.72rem] text-[var(--dd-text-muted)]">
            No predicate clauses added. Click &ldquo;Add Clause&rdquo; to combine column conditions with {combinator}.
          </p>
        ) : (
          clauses.map((clause, index) => {
            const meta = OPERATOR_LABELS[clause.operator];
            const active = isClauseActive(clause);
            return (
              <div
                key={clause.id}
                data-testid={`explorer-clause-row-${index}`}
                className={cn(
                  'flex flex-wrap items-center gap-2 rounded-[var(--dd-radius-sm)] border px-2.5 py-1.5 font-mono text-[0.74rem]',
                  active
                    ? 'border-[var(--dd-accent-cyan-border)]/70 bg-[var(--dd-bg-canvas)]'
                    : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/50',
                )}
              >
                <span className="w-10 shrink-0 text-[0.65rem] font-semibold text-[var(--dd-text-muted)] uppercase">
                  {index === 0 ? 'WHERE' : combinator}
                </span>

                <select
                  aria-label={`Clause ${index + 1} column`}
                  value={clause.columnId}
                  onChange={(e) =>
                    onUpdateClause(clause.id, { columnId: e.target.value })
                  }
                  className="max-w-[190px] rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2 py-1 text-[0.73rem] text-[var(--dd-text-primary)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
                >
                  {columns.map((desc) => (
                    <option key={desc.column.id} value={desc.column.id}>
                      {desc.column.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={`Clause ${index + 1} operator`}
                  value={clause.operator}
                  onChange={(e) =>
                    onUpdateClause(clause.id, {
                      operator: e.target.value as ExplorerClauseOperator,
                    })
                  }
                  className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2 py-1 text-[0.73rem] text-[var(--dd-accent-cyan)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
                >
                  {OPERATORS.map((op) => (
                    <option key={op} value={op}>
                      {OPERATOR_LABELS[op].label}
                    </option>
                  ))}
                </select>

                {meta.needsVal && (
                  <input
                    type={
                      clause.operator === 'gt' ||
                      clause.operator === 'gte' ||
                      clause.operator === 'lt' ||
                      clause.operator === 'lte' ||
                      clause.operator === 'between'
                        ? 'number'
                        : 'text'
                    }
                    step="any"
                    aria-label={`Clause ${index + 1} value`}
                    value={clause.value}
                    onChange={(e) =>
                      onUpdateClause(clause.id, { value: e.target.value })
                    }
                    placeholder={meta.isRange ? 'Min value…' : 'Value…'}
                    className="min-w-[130px] flex-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1 text-[0.73rem] text-[var(--dd-text-primary)] placeholder:text-[var(--dd-text-muted)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
                  />
                )}

                {meta.isRange && (
                  <>
                    <span className="text-[0.68rem] text-[var(--dd-text-muted)]">to</span>
                    <input
                      type="number"
                      step="any"
                      aria-label={`Clause ${index + 1} upper value`}
                      value={clause.valueTo ?? ''}
                      onChange={(e) =>
                        onUpdateClause(clause.id, { valueTo: e.target.value })
                      }
                      placeholder="Max value…"
                      className="min-w-[110px] rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1 text-[0.73rem] text-[var(--dd-text-primary)] placeholder:text-[var(--dd-text-muted)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
                    />
                  </>
                )}

                <span
                  className={cn(
                    'rounded-[2px] px-1.5 py-0.5 text-[0.62rem] uppercase',
                    active
                      ? 'bg-[var(--dd-status-verified-dim)] text-[var(--dd-status-verified)]'
                      : 'bg-[var(--dd-surface-recessed)] text-[var(--dd-text-muted)]',
                  )}
                >
                  {active ? 'Active' : 'Incomplete'}
                </span>

                <button
                  type="button"
                  onClick={() => onRemoveClause(clause.id)}
                  aria-label={`Remove clause ${index + 1}`}
                  className="ml-auto flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--dd-radius-xs)] text-[var(--dd-text-muted)] transition-colors hover:bg-[var(--dd-status-anomaly-dim)] hover:text-[var(--dd-status-anomaly)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
