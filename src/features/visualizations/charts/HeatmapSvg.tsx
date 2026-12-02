import { cn, formatCount } from '@/utils';
import type { ContingencyHeatmapData } from '../studioFilters';

interface HeatmapSvgProps {
  readonly data: ContingencyHeatmapData;
  readonly selectedCell?: { readonly x: string; readonly y: string } | null;
  readonly onSelectCell?: (xLabel: string, yLabel: string) => void;
}

/**
 * Interactive 2D Categorical Contingency Heatmap backed by exact paired cell counts.
 * Clicking any cell activates cross-filtering across sibling Studio exhibits.
 */
export function HeatmapSvg({
  data,
  selectedCell = null,
  onSelectCell,
}: HeatmapSvgProps) {
  if (data.xLabels.length === 0 || data.yLabels.length === 0) {
    return (
      <div className="flex min-h-[200px] items-center justify-center rounded-[var(--dd-radius-sm)] border border-dashed border-[var(--dd-border-default)] p-6 text-center font-mono text-[0.75rem] text-[var(--dd-text-muted)]">
        Insufficient categorical combinations to render heatmap.
      </div>
    );
  }

  return (
    <div className="space-y-2.5" data-testid="heatmap-chart-grid">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[0.68rem] text-[var(--dd-text-muted)]">
        <span>
          {data.yColumnName} × {data.xColumnName}
        </span>
        <span className="dd-tabular">
          Max cell: {formatCount(data.maxCellCount)}
        </span>
      </div>

      <div className="overflow-x-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
        <table className="w-full border-collapse font-mono text-[0.7rem] dd-tabular">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                {data.yColumnName} \ {data.xColumnName}
              </th>
              {data.xLabels.map((xl) => (
                <th
                  key={xl}
                  className="max-w-[100px] truncate p-1.5 text-center font-medium text-[var(--dd-text-secondary)]"
                  title={xl}
                >
                  {xl}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.yLabels.map((yl, rIdx) => (
              <tr key={yl}>
                <td
                  className="max-w-[110px] truncate p-1.5 font-medium text-[var(--dd-text-primary)]"
                  title={yl}
                >
                  {yl}
                </td>
                {data.xLabels.map((xl, cIdx) => {
                  const count = data.matrix[rIdx]?.[cIdx] ?? 0;
                  const ratio =
                    data.maxCellCount > 0 ? count / data.maxCellCount : 0;
                  const isSelected =
                    selectedCell?.x === xl && selectedCell?.y === yl;
                  return (
                    <td key={`${yl}-${xl}`} className="p-0.5 text-center">
                      <button
                        type="button"
                        onClick={
                          onSelectCell ? () => onSelectCell(xl, yl) : undefined
                        }
                        title={`${data.xColumnName}=${xl}, ${data.yColumnName}=${yl}: ${count} records`}
                        style={{
                          backgroundColor:
                            count === 0
                              ? 'rgba(26, 28, 32, 0.55)'
                              : `rgba(56, 189, 248, ${(0.14 + ratio * 0.52).toFixed(2)})`,
                        }}
                        className={cn(
                          'w-full cursor-pointer rounded-[2px] border px-2 py-1.5 font-semibold transition-all',
                          isSelected
                            ? 'border-[var(--dd-accent-manila,#d4b996)] ring-1 ring-[var(--dd-accent-manila,#d4b996)] text-[var(--dd-text-primary)]'
                            : count > 0
                              ? 'border-[var(--dd-border-subtle)] text-[var(--dd-text-primary)] hover:border-[var(--dd-accent-cyan)]'
                              : 'border-[var(--dd-border-subtle)]/50 text-[var(--dd-text-muted)]',
                        )}
                      >
                        {formatCount(count)}
                      </button>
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
