import { useMemo, useState } from 'react';
import { computeCorrelationMatrix } from '@/engine/statistics';
import type {
  DatasetProfileSummary,
  ImportedDataset,
  MissingValuePolicy,
} from '@/types';
import { cn, formatCount } from '@/utils';

interface CorrelationMatrixChartProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary;
  readonly missingValuePolicy: MissingValuePolicy;
}

/**
 * Interactive N x N numeric Correlation Matrix exhibit inside Visualization Studio.
 * Supports switching between Pearson r (linear) and tie-aware Spearman rho (monotonic rank).
 */
export function CorrelationMatrixChart({
  dataset,
  profile,
  missingValuePolicy,
}: CorrelationMatrixChartProps) {
  const [metric, setMetric] = useState<'pearson' | 'spearman'>('pearson');
  const [hoveredPairKey, setHoveredPairKey] = useState<string | null>(null);

  const matrix = useMemo(
    () => computeCorrelationMatrix(dataset, profile, missingValuePolicy, 8),
    [dataset, profile, missingValuePolicy],
  );

  if (matrix.columns.length < 2) {
    return (
      <div className="flex min-h-[200px] items-center justify-center rounded-[var(--dd-radius-sm)] border border-dashed border-[var(--dd-border-default)] p-6 text-center font-mono text-[0.75rem] text-[var(--dd-text-muted)]">
        Correlation Matrix requires at least 2 numeric columns in the filtered slice.
      </div>
    );
  }

  const activePair = hoveredPairKey
    ? matrix.pairs.find(
        (p) => `${p.colAId}:${p.colBId}` === hoveredPairKey,
      )
    : null;

  return (
    <div className="space-y-2.5" data-testid="correlation-matrix-chart">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[0.68rem]">
        <div className="inline-flex rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] p-0.5">
          {(['pearson', 'spearman'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMetric(m)}
              className={cn(
                'cursor-pointer rounded-[2px] px-2 py-0.5',
                metric === m
                  ? 'bg-[var(--dd-accent-cyan-dim)] font-semibold text-[var(--dd-accent-cyan)]'
                  : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
              )}
            >
              {m === 'pearson' ? 'Pearson r' : 'Spearman ρ'}
            </button>
          ))}
        </div>
        {activePair ? (
          <span className="text-[var(--dd-text-secondary)] dd-tabular">
            {activePair.colAName} × {activePair.colBName}: n={formatCount(activePair.pairCount)}
          </span>
        ) : (
          <span className="text-[var(--dd-text-muted)]">
            {formatCount(matrix.columns.length)} numeric variables
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
        <table className="w-full border-collapse font-mono text-[0.7rem] dd-tabular">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-[var(--dd-text-muted)]">Var</th>
              {matrix.columns.map((c) => (
                <th
                  key={c.columnId}
                  className="max-w-[90px] truncate p-1.5 text-center text-[var(--dd-text-secondary)]"
                  title={c.name}
                >
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.columns.map((rowCol, rIdx) => (
              <tr key={rowCol.columnId}>
                <td
                  className="max-w-[100px] truncate p-1.5 font-medium text-[var(--dd-text-primary)]"
                  title={rowCol.name}
                >
                  {rowCol.name}
                </td>
                {matrix.columns.map((colCol, cIdx) => {
                  if (rIdx === cIdx) {
                    return (
                      <td
                        key={colCol.columnId}
                        className="border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-elevated)] p-1.5 text-center text-[var(--dd-text-muted)]"
                      >
                        1.00
                      </td>
                    );
                  }
                  const pair = matrix.pairs.find(
                    (p) =>
                      (p.colAId === rowCol.columnId && p.colBId === colCol.columnId) ||
                      (p.colBId === rowCol.columnId && p.colAId === colCol.columnId),
                  );
                  const val =
                    metric === 'pearson'
                      ? (pair?.pearsonR ?? null)
                      : (pair?.spearmanRho ?? null);
                  const abs = val !== null ? Math.abs(val) : 0;
                  const bg =
                    val === null
                      ? undefined
                      : val >= 0
                        ? `rgba(56, 189, 248, ${(0.08 + abs * 0.45).toFixed(2)})`
                        : `rgba(224, 82, 82, ${(0.08 + abs * 0.45).toFixed(2)})`;
                  const pairKey = pair ? `${pair.colAId}:${pair.colBId}` : null;

                  return (
                    <td
                      key={colCol.columnId}
                      style={bg ? { backgroundColor: bg } : undefined}
                      onMouseEnter={() => setHoveredPairKey(pairKey)}
                      onMouseLeave={() => setHoveredPairKey(null)}
                      title={
                        pair
                          ? `${rowCol.name} vs ${colCol.name} · r=${pair.pearsonR?.toFixed(3) ?? 'n/a'} · ρ=${pair.spearmanRho?.toFixed(3) ?? 'n/a'} · n=${pair.pairCount}`
                          : undefined
                      }
                      className="border border-[var(--dd-border-subtle)] p-1.5 text-center font-semibold text-[var(--dd-text-primary)]"
                    >
                      {val !== null ? val.toFixed(2) : 'N/A'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
