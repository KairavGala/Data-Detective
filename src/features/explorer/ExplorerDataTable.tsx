import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart2,
  Filter,
} from 'lucide-react';
import {
  isColumnFilterActive,
  type ExplorerColumnDescriptor,
  type ExplorerRowAnomalySummary,
} from '@/engine/explorer';
import {
  classifyMissingValue,
  compileMissingPolicy,
} from '@/engine/profiling';
import { COLUMN_TYPE_META } from '@/features/profiling/TypeDistributionStrip';
import type {
  ExplorerColumnFilter,
  ExplorerSortConfig,
  ImportedDataset,
  MissingValuePolicy,
} from '@/types';
import { cn, formatCellValue, formatCount } from '@/utils';

interface ExplorerDataTableProps {
  readonly dataset: ImportedDataset;
  readonly visibleColumns: readonly ExplorerColumnDescriptor[];
  readonly pageRowIndices: readonly number[];
  readonly sort: ExplorerSortConfig | null;
  readonly columnFilters: Readonly<Record<string, ExplorerColumnFilter>>;
  readonly missingValuePolicy: MissingValuePolicy;
  readonly hasActiveFilters: boolean;
  readonly focusedColumnId?: string | null;
  readonly highlightedRowIndex?: number | null;
  readonly selectedRowIndex?: number | null;
  readonly selectedRowIndices?: ReadonlySet<number>;
  readonly rowFlags?: ReadonlyMap<number, ExplorerRowAnomalySummary>;
  readonly columnWidths?: Readonly<Record<string, number>>;
  readonly compactDensity?: boolean;
  readonly onToggleSort: (columnId: string) => void;
  readonly onOpenColumnFilter: (columnId: string) => void;
  readonly onInspectColumn?: (columnId: string) => void;
  readonly onSelectRow?: (rowIndex: number) => void;
  readonly onToggleRowChecked?: (rowIndex: number) => void;
  readonly onResizeColumn?: (columnId: string, widthPx: number | null) => void;
  readonly onClearAllFilters: () => void;
  readonly onShowAllColumns: () => void;
}

/**
 * High-density forensic interactive spreadsheet grid.
 * - Renders ONLY the bounded active page slice (<= 250 rows).
 * - Sticky column headers & sticky original 1-based row-number gutter.
 * - Preserves original cell text strictly as plain text without mutation.
 * - Clearly differentiates structural nulls/empties from M03 policy markers.
 */
export function ExplorerDataTable({
  dataset,
  visibleColumns,
  pageRowIndices,
  sort,
  columnFilters,
  missingValuePolicy,
  hasActiveFilters,
  focusedColumnId = null,
  highlightedRowIndex = null,
  selectedRowIndex = null,
  selectedRowIndices,
  rowFlags,
  columnWidths,
  compactDensity = false,
  onToggleSort,
  onOpenColumnFilter,
  onInspectColumn,
  onSelectRow,
  onToggleRowChecked,
  onResizeColumn,
  onClearAllFilters,
  onShowAllColumns,
}: ExplorerDataTableProps) {
  const compiledMissing = useMemo(
    () => compileMissingPolicy(missingValuePolicy),
    [missingValuePolicy],
  );

  const resizeStartRef = useRef<{
    columnId: string;
    startX: number;
    startWidth: number;
  } | null>(null);

  const handleStartResize = (
    e: ReactPointerEvent<HTMLButtonElement>,
    columnId: string,
  ) => {
    if (!onResizeColumn) return;
    e.preventDefault();
    e.stopPropagation();
    const thEl = e.currentTarget.closest('th');
    const initialWidth =
      columnWidths?.[columnId] ?? thEl?.getBoundingClientRect().width ?? 180;
    resizeStartRef.current = {
      columnId,
      startX: e.clientX,
      startWidth: initialWidth,
    };

    const handleMove = (moveEvt: PointerEvent) => {
      const active = resizeStartRef.current;
      if (!active) return;
      const delta = moveEvt.clientX - active.startX;
      const nextWidth = Math.max(104, Math.min(480, Math.round(active.startWidth + delta)));
      onResizeColumn(active.columnId, nextWidth);
    };

    const handleUp = () => {
      resizeStartRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // All columns hidden guardrail state
  if (dataset.columns.length > 0 && visibleColumns.length === 0) {
    return (
      <div
        data-testid="explorer-all-columns-hidden-state"
        className="dd-surface-recessed flex flex-col items-center justify-center gap-3 px-6 py-12 text-center"
      >
        <p className="text-[0.875rem] font-medium text-[var(--dd-text-primary)]">
          All columns are currently hidden.
        </p>
        <p className="font-mono text-[0.75rem] text-[var(--dd-text-muted)]">
          Restore column visibility to inspect dataset records.
        </p>
        <button
          type="button"
          onClick={onShowAllColumns}
          className="cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-3.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] transition-colors hover:bg-[var(--dd-accent-cyan)]/20"
        >
          Show All Columns
        </button>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[var(--dd-radius-md)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] shadow-[var(--dd-shadow-panel)]">
      {/* Ledger Stream Subheader */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)] px-3.5 py-2 font-mono text-[0.66rem] tracking-[0.06em] text-[var(--dd-text-muted)] uppercase dd-tabular">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-semibold text-[var(--dd-text-primary)]">
            Ledger Stream
          </span>
          <span aria-hidden="true">/</span>
          <span className="truncate max-w-[220px]">{dataset.fileName}</span>
          <span className="rounded-[2px] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] px-1.5 py-0.5 text-[0.58rem] text-[var(--dd-status-verified)]">
            In-Memory Buffer
          </span>
        </div>
        <div className="flex items-center gap-3">
          {selectedRowIndices && selectedRowIndices.size > 0 && (
            <span className="text-[var(--dd-accent-cyan)]">
              {formatCount(selectedRowIndices.size)} Checked
            </span>
          )}
          <span>
            {sort ? `Sort: ${sort.direction}` : 'Natural Row Order'}
          </span>
        </div>
      </div>

      <div
        className="relative max-h-[580px] overflow-auto"
        tabIndex={0}
        aria-label="Interactive dataset explorer table"
        data-testid="explorer-table-scroll-container"
      >
        <table className="w-full border-collapse text-left text-[0.8125rem]">
          <thead className="sticky top-0 z-20 bg-[var(--dd-surface-elevated)] shadow-[0_1px_0_var(--dd-border-strong)]">
            <tr>
              {/* Sticky top-left row number header */}
              <th
                scope="col"
                className="sticky left-0 z-30 w-24 border-r border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-3 py-2.5 text-right font-mono text-[0.67rem] font-semibold tracking-[0.06em] text-[var(--dd-text-muted)] uppercase dd-tabular whitespace-nowrap"
                title="Original 1-based dataset row number"
              >
                Row
              </th>

              {visibleColumns.map((desc) => {
                const col = desc.column;
                const isSorted = sort?.columnId === col.id;
                const sortDir = isSorted ? sort.direction : null;
                const ariaSort =
                  sortDir === 'asc'
                    ? 'ascending'
                    : sortDir === 'desc'
                      ? 'descending'
                      : 'none';
                const isFiltered = isColumnFilterActive(columnFilters[col.id]);
                const typeMeta = COLUMN_TYPE_META[desc.detectedType];
                const isNumeric = desc.detectedType === 'numeric';

                const isFocusedColumn = focusedColumnId === col.id;
                const customWidth = columnWidths?.[col.id];

                return (
                  <th
                    key={col.id}
                    scope="col"
                    aria-sort={ariaSort}
                    data-focused-column={isFocusedColumn ? 'true' : undefined}
                    style={
                      customWidth
                        ? {
                            width: `${customWidth}px`,
                            minWidth: `${customWidth}px`,
                            maxWidth: `${customWidth}px`,
                          }
                        : undefined
                    }
                    className={cn(
                      'relative min-w-[144px] max-w-[290px] border-r border-[var(--dd-border-subtle)] bg-[var(--dd-surface-elevated)] px-3 py-2 align-middle last:border-r-0',
                      isFocusedColumn &&
                        'bg-[var(--dd-accent-cyan-dim)] shadow-[inset_0_-2px_0_var(--dd-accent-cyan)]',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleSort(col.id)}
                        aria-label={`Sort by ${col.name}`}
                        className={cn(
                          'group flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left transition-colors',
                          isNumeric && 'justify-end text-right',
                        )}
                      >
                        <span
                          className="truncate font-medium text-[var(--dd-text-primary)] group-hover:text-[var(--dd-accent-cyan-hover)] whitespace-nowrap"
                          title={col.name}
                        >
                          {col.name}
                        </span>
                        <span className="shrink-0 font-mono text-[0.62rem] font-normal text-[var(--dd-text-muted)]">
                          {typeMeta.shortCode}
                        </span>
                        <span
                          className={cn(
                            'shrink-0',
                            isSorted
                              ? 'text-[var(--dd-accent-cyan)]'
                              : 'text-[var(--dd-text-muted)] opacity-60 group-hover:opacity-100',
                          )}
                          aria-hidden="true"
                        >
                          {sortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5" />
                          ) : sortDir === 'desc' ? (
                            <ArrowDown className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5" />
                          )}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5">
                        {onInspectColumn && (
                          <button
                            type="button"
                            onClick={() => onInspectColumn(col.id)}
                            aria-label={`Inspect column ${col.name}`}
                            title={`Inspect column intelligence: ${col.name}`}
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--dd-radius-xs)] text-[var(--dd-text-muted)] transition-colors hover:bg-[var(--dd-surface-hover)] hover:text-[var(--dd-accent-cyan)]"
                          >
                            <BarChart2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenColumnFilter(col.id)}
                          aria-label={`Filter column ${col.name}`}
                          title={`Filter ${col.name}`}
                          className={cn(
                            'flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--dd-radius-xs)] transition-colors',
                            isFiltered
                              ? 'bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]'
                              : 'text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-hover)] hover:text-[var(--dd-text-primary)]',
                          )}
                        >
                          <Filter className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {onResizeColumn && (
                      <button
                        type="button"
                        aria-label={`Resize column ${col.name}`}
                        title="Drag to resize column (double-click to reset)"
                        onPointerDown={(e) => handleStartResize(e, col.id)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onResizeColumn(col.id, null);
                        }}
                        className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize bg-transparent transition-colors hover:bg-[var(--dd-accent-cyan)]/60"
                      />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--dd-border-subtle)]">
            {dataset.rowCount === 0 ? (
              <tr>
                <td
                  colSpan={visibleColumns.length + 1}
                  data-testid="explorer-zero-rows-state"
                  className="px-6 py-12 text-center font-mono text-[0.8rem] text-[var(--dd-text-muted)]"
                >
                  This dataset contains column headers but zero data records.
                </td>
              </tr>
            ) : pageRowIndices.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleColumns.length + 1}
                  data-testid="explorer-no-matches-state"
                  className="px-6 py-12 text-center"
                >
                  <div className="flex flex-col items-center justify-center gap-3">
                    <p className="text-[0.875rem] font-medium text-[var(--dd-text-primary)]">
                      No matching records found.
                    </p>
                    <p className="font-mono text-[0.75rem] text-[var(--dd-text-muted)]">
                      Adjust or clear your active search query and column filters to restore records.
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={onClearAllFilters}
                        className="cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-3.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] transition-colors hover:bg-[var(--dd-accent-cyan)]/20"
                      >
                        Clear All Filters
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              pageRowIndices.map((origRowIdx) => {
                const row = dataset.rows[origRowIdx];
                const isHighlightedRow = highlightedRowIndex === origRowIdx;
                const isSelectedRow = selectedRowIndex === origRowIdx;
                const isChecked = selectedRowIndices?.has(origRowIdx) ?? false;
                const rowFlagSummary = rowFlags?.get(origRowIdx);
                const cellFlagByColId = new Map<string, NonNullable<typeof rowFlagSummary>['flags'][number]>();
                if (rowFlagSummary) {
                  for (const fl of rowFlagSummary.flags) {
                    cellFlagByColId.set(fl.columnId, fl);
                  }
                }
                const cellPy = compactDensity ? 'py-1.5' : 'py-2';

                return (
                  <tr
                    key={origRowIdx}
                    data-row-index={origRowIdx}
                    data-highlighted-row={isHighlightedRow ? 'true' : undefined}
                    data-selected-row={isSelectedRow ? 'true' : undefined}
                    onClick={() => onSelectRow?.(origRowIdx)}
                    className={cn(
                      'cursor-pointer transition-colors hover:bg-[var(--dd-surface-hover)]/65',
                      rowFlagSummary &&
                        !isSelectedRow &&
                        'bg-[var(--dd-status-anomaly-dim)]/18',
                      (isHighlightedRow || isSelectedRow) &&
                        'bg-[var(--dd-accent-cyan-dim)]/80 ring-1 ring-inset ring-[var(--dd-accent-cyan-border)]',
                    )}
                  >
                    {/* Sticky 1-based original row number + inline selection checkbox (preserves cell[0] = Row, cell[1..] = data cols) */}
                    <td
                      className={cn(
                        'sticky left-0 z-10 border-r border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-3 font-mono text-[0.72rem] text-[var(--dd-text-muted)] dd-tabular whitespace-nowrap',
                        cellPy,
                        rowFlagSummary &&
                          !isHighlightedRow &&
                          !isSelectedRow &&
                          'border-l-2 border-l-[var(--dd-status-anomaly)]',
                        (isHighlightedRow || isSelectedRow) &&
                          'bg-[var(--dd-accent-cyan-dim)] font-semibold text-[var(--dd-accent-cyan)]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        {onToggleRowChecked ? (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => onToggleRowChecked(origRowIdx)}
                            aria-label={`Select Row ${origRowIdx + 1}`}
                            className="h-3 w-3 shrink-0 cursor-pointer accent-[var(--dd-accent-cyan)]"
                          />
                        ) : (
                          <span className="w-1" />
                        )}
                        <span className="inline-flex items-center gap-1">
                          {rowFlagSummary && (
                            <AlertTriangle
                              className={cn(
                                'h-3 w-3 shrink-0',
                                rowFlagSummary.highestSeverity === 'critical' ||
                                  rowFlagSummary.highestSeverity === 'high'
                                  ? 'text-[var(--dd-status-anomaly)]'
                                  : 'text-[var(--dd-status-warning)]',
                              )}
                              aria-label={`Flagged row: ${rowFlagSummary.flags[0]?.reason ?? 'Anomaly'}`}
                            />
                          )}
                          <span>{formatCount(origRowIdx + 1)}</span>
                        </span>
                      </div>
                    </td>

                    {visibleColumns.map((desc) => {
                      const col = desc.column;
                      const rawVal =
                        row !== undefined && col.index < row.length
                          ? row[col.index]
                          : undefined;
                      const missingClass = classifyMissingValue(
                        rawVal,
                        compiledMissing,
                      );
                      const formatted = formatCellValue(rawVal);
                      const isNumeric = desc.detectedType === 'numeric';
                      const cellFlag = cellFlagByColId.get(col.id);
                      const customWidth = columnWidths?.[col.id];
                      const widthStyle = customWidth
                        ? {
                            width: `${customWidth}px`,
                            minWidth: `${customWidth}px`,
                            maxWidth: `${customWidth}px`,
                          }
                        : undefined;

                      if (missingClass.kind === 'structural') {
                        return (
                          <td
                            key={col.id}
                            style={widthStyle}
                            title="Missing value (structural null / empty)"
                            className={cn(
                              'max-w-[290px] truncate border-r border-[var(--dd-border-subtle)] px-3 font-mono text-[0.75rem] italic text-[var(--dd-text-muted)]/60 last:border-r-0',
                              cellPy,
                              isNumeric && 'text-right',
                            )}
                          >
                            null
                          </td>
                        );
                      }

                      if (missingClass.kind === 'marker') {
                        return (
                          <td
                            key={col.id}
                            style={widthStyle}
                            title={`Original value "${formatted}" (treated as missing under active missing-value policy)`}
                            className={cn(
                              'max-w-[290px] truncate border-r border-[var(--dd-border-subtle)] px-3 font-mono text-[0.78rem] text-[var(--dd-status-warning)]/85 last:border-r-0',
                              cellPy,
                              isNumeric && 'text-right dd-tabular',
                            )}
                          >
                            {formatted}
                          </td>
                        );
                      }

                      return (
                        <td
                          key={col.id}
                          style={widthStyle}
                          title={cellFlag ? `${formatted} — ${cellFlag.reason}` : formatted}
                          data-cell-anomaly={cellFlag ? cellFlag.kind : undefined}
                          className={cn(
                            'max-w-[290px] truncate border-r border-[var(--dd-border-subtle)] px-3 font-mono text-[0.78rem] text-[var(--dd-text-secondary)] last:border-r-0',
                            cellPy,
                            isNumeric &&
                              'text-right text-[var(--dd-text-primary)] dd-tabular',
                            cellFlag &&
                              'bg-[var(--dd-status-anomaly-dim)]/65 font-semibold text-[var(--dd-status-anomaly)]',
                          )}
                        >
                          {formatted}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
