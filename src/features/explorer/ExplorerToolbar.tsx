import {
  Code2,
  Columns3,
  Filter,
  RotateCcw,
  Rows3,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { isClauseActive, type ExplorerColumnDescriptor } from '@/engine/explorer';
import type {
  ExplorerColumnFilter,
  ExplorerFilterClause,
  ExplorerSortConfig,
  ExplorerTriageMode,
} from '@/types';
import { cn, formatCount } from '@/utils';

interface ActiveFilterTag {
  readonly id: string;
  readonly label: string;
  readonly onRemove: () => void;
}

interface ExplorerToolbarProps {
  readonly globalSearch: string;
  readonly onGlobalSearchChange: (value: string) => void;
  readonly columns: readonly ExplorerColumnDescriptor[];
  readonly columnFilters: Readonly<Record<string, ExplorerColumnFilter>>;
  readonly clauses?: readonly ExplorerFilterClause[];
  readonly sort: ExplorerSortConfig | null;
  readonly activeFilterCount: number;
  readonly isFilterPanelOpen: boolean;
  readonly onToggleFilterPanel: () => void;
  readonly isClauseBuilderOpen?: boolean;
  readonly onToggleClauseBuilder?: () => void;
  readonly isColumnsPanelOpen: boolean;
  readonly onToggleColumnsPanel: () => void;
  readonly triageMode?: ExplorerTriageMode;
  readonly onChangeTriageMode?: (mode: ExplorerTriageMode) => void;
  readonly flaggedRowCount?: number;
  readonly missingRowCount?: number;
  readonly compactDensity?: boolean;
  readonly onToggleCompactDensity?: () => void;
  readonly visibleColumnCount: number;
  readonly totalColumnCount: number;
  readonly filteredRowCount: number;
  readonly totalRowCount: number;
  readonly hasNonDefaultConfig: boolean;
  readonly onClearColumnFilter: (columnId: string) => void;
  readonly onClearAllFilters: () => void;
  readonly onClearSort: () => void;
  readonly onResetTable: () => void;
}

function describeColumnFilter(
  colName: string,
  filter: ExplorerColumnFilter,
): string {
  const parts: string[] = [];
  if (filter.textQuery && filter.textQuery.trim().length > 0) {
    parts.push(`contains "${filter.textQuery.trim()}"`);
  }
  if (
    filter.numericMin !== undefined &&
    filter.numericMin !== null &&
    filter.numericMax !== undefined &&
    filter.numericMax !== null
  ) {
    parts.push(`${filter.numericMin} to ${filter.numericMax}`);
  } else if (filter.numericMin !== undefined && filter.numericMin !== null) {
    parts.push(`>= ${filter.numericMin}`);
  } else if (filter.numericMax !== undefined && filter.numericMax !== null) {
    parts.push(`<= ${filter.numericMax}`);
  }
  if (filter.selectedCategories && filter.selectedCategories.length > 0) {
    const preview = filter.selectedCategories.slice(0, 2).join(', ');
    const extra = filter.selectedCategories.length - 2;
    parts.push(
      extra > 0 ? `in [${preview} +${extra}]` : `in [${preview}]`,
    );
  }
  if (filter.missingMode === 'only_missing') {
    parts.push('only missing');
  } else if (filter.missingMode === 'exclude_missing') {
    parts.push('exclude missing');
  }
  return `${colName}: ${parts.join(' · ')}`;
}

/**
 * Unified Module 05 Explorer control bar with global search, filter workbench toggle,
 * column visibility toggle, clear-all-filters, reset configuration, and active filter strip.
 */
export function ExplorerToolbar({
  globalSearch,
  onGlobalSearchChange,
  columns,
  columnFilters,
  clauses = [],
  sort,
  activeFilterCount,
  isFilterPanelOpen,
  onToggleFilterPanel,
  isClauseBuilderOpen = false,
  onToggleClauseBuilder,
  isColumnsPanelOpen,
  onToggleColumnsPanel,
  triageMode = 'all',
  onChangeTriageMode,
  flaggedRowCount = 0,
  missingRowCount = 0,
  compactDensity = false,
  onToggleCompactDensity,
  visibleColumnCount,
  totalColumnCount,
  filteredRowCount,
  totalRowCount,
  hasNonDefaultConfig,
  onClearColumnFilter,
  onClearAllFilters,
  onClearSort,
  onResetTable,
}: ExplorerToolbarProps) {
  const colNameById = new Map<string, string>();
  for (const desc of columns) {
    colNameById.set(desc.column.id, desc.column.name);
  }

  const activeClauseCount = clauses.filter(isClauseActive).length;

  const activeTags: ActiveFilterTag[] = [];
  if (globalSearch.trim().length > 0) {
    activeTags.push({
      id: '__global__',
      label: `Search: "${globalSearch.trim()}"`,
      onRemove: () => onGlobalSearchChange(''),
    });
  }

  for (const [colId, filter] of Object.entries(columnFilters)) {
    const colName = colNameById.get(colId);
    if (!colName) continue;
    const desc = describeColumnFilter(colName, filter);
    if (desc.endsWith(': ')) continue;
    activeTags.push({
      id: colId,
      label: desc,
      onRemove: () => onClearColumnFilter(colId),
    });
  }

  const sortColName = sort ? colNameById.get(sort.columnId) : undefined;

  return (
    <div
      className="dd-surface-primary overflow-hidden"
      data-testid="explorer-toolbar"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        {/* Global search input */}
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dd-text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Search across all columns…"
            aria-label="Global search across records"
            className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] py-2 pl-9 pr-9 font-mono text-[0.8rem] text-[var(--dd-text-primary)] placeholder:text-[var(--dd-text-muted)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
          />
          {globalSearch.length > 0 && (
            <button
              type="button"
              onClick={() => onGlobalSearchChange('')}
              aria-label="Clear global search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-[var(--dd-radius-xs)] p-0.5 text-[var(--dd-text-muted)] transition-colors hover:text-[var(--dd-text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Action controls */}
        <div className="flex flex-wrap items-center gap-2">
          {onChangeTriageMode && (
            <div
              role="group"
              aria-label="Record triage view"
              className="inline-flex rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] p-0.5 font-mono text-[0.72rem] dd-tabular"
            >
              <button
                type="button"
                aria-pressed={triageMode === 'all'}
                onClick={() => onChangeTriageMode('all')}
                className={cn(
                  'min-h-[36px] sm:min-h-0 cursor-pointer rounded-[2px] px-2.5 py-1.5 transition-colors whitespace-nowrap',
                  triageMode === 'all'
                    ? 'bg-[var(--dd-surface-elevated)] font-medium text-[var(--dd-text-primary)]'
                    : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
                )}
              >
                All ({formatCount(totalRowCount)})
              </button>
              <button
                type="button"
                aria-pressed={triageMode === 'flagged'}
                onClick={() => onChangeTriageMode('flagged')}
                data-testid="explorer-triage-flagged"
                className={cn(
                  'inline-flex min-h-[36px] sm:min-h-0 cursor-pointer items-center gap-1 rounded-[2px] px-2.5 py-1.5 transition-colors whitespace-nowrap',
                  triageMode === 'flagged'
                    ? 'bg-[var(--dd-status-anomaly-dim)] font-medium text-[var(--dd-status-anomaly)]'
                    : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
                )}
              >
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                <span>Flagged ({formatCount(flaggedRowCount)})</span>
              </button>
              <button
                type="button"
                aria-pressed={triageMode === 'missing'}
                onClick={() => onChangeTriageMode('missing')}
                data-testid="explorer-triage-missing"
                className={cn(
                  'min-h-[36px] sm:min-h-0 cursor-pointer rounded-[2px] px-2.5 py-1.5 transition-colors whitespace-nowrap',
                  triageMode === 'missing'
                    ? 'bg-[var(--dd-status-warning-dim)] font-medium text-[var(--dd-status-warning)]'
                    : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
                )}
              >
                Missing ({formatCount(missingRowCount)})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleFilterPanel}
            aria-expanded={isFilterPanelOpen}
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-[var(--dd-radius-sm)] border px-3 py-2 font-mono text-[0.74rem] transition-colors whitespace-nowrap dd-tabular',
              isFilterPanelOpen || activeFilterCount > 0
                ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)]'
                : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]',
            )}
          >
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Filters
              {activeFilterCount > 0 ? ` (${formatCount(activeFilterCount)})` : ''}
            </span>
          </button>

          {onToggleClauseBuilder && (
            <button
              type="button"
              onClick={onToggleClauseBuilder}
              aria-expanded={isClauseBuilderOpen}
              data-testid="explorer-toggle-clauses"
              className={cn(
                'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border px-3 py-2 font-mono text-[0.74rem] transition-colors whitespace-nowrap dd-tabular',
                isClauseBuilderOpen || activeClauseCount > 0
                  ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)]'
                  : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]',
              )}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Query{activeClauseCount > 0 ? ` (${formatCount(activeClauseCount)})` : ''}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleColumnsPanel}
            aria-expanded={isColumnsPanelOpen}
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-[var(--dd-radius-sm)] border px-3 py-2 font-mono text-[0.74rem] transition-colors whitespace-nowrap dd-tabular',
              isColumnsPanelOpen || visibleColumnCount < totalColumnCount
                ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)]'
                : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]',
            )}
          >
            <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Columns ({formatCount(visibleColumnCount)}/{formatCount(totalColumnCount)})
            </span>
          </button>

          {onToggleCompactDensity && (
            <button
              type="button"
              aria-pressed={compactDensity}
              onClick={onToggleCompactDensity}
              title="Toggle row density"
              className={cn(
                'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border px-2.5 py-2 font-mono text-[0.72rem] transition-colors whitespace-nowrap',
                compactDensity
                  ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)]'
                  : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]',
              )}
            >
              <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{compactDensity ? 'Compact' : 'Standard'}</span>
            </button>
          )}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onClearAllFilters}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-warning-border)] bg-[var(--dd-status-warning-dim)] px-3 py-2 font-mono text-[0.74rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-status-warning)] whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          )}

          <button
            type="button"
            onClick={onResetTable}
            disabled={!hasNonDefaultConfig}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-3 py-2 font-mono text-[0.74rem] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Table</span>
          </button>
        </div>
      </div>

      {/* Status readout & active filter indicators */}
      <div
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/65 px-4 py-2.5 font-mono text-[0.72rem] text-[var(--dd-text-muted)] dd-tabular"
        data-testid="explorer-match-summary"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            Matching records:{' '}
            <strong className="font-semibold text-[var(--dd-text-primary)]">
              {formatCount(filteredRowCount)}
            </strong>{' '}
            of {formatCount(totalRowCount)}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Visible columns:{' '}
            <strong className="font-semibold text-[var(--dd-text-primary)]">
              {formatCount(visibleColumnCount)}
            </strong>{' '}
            of {formatCount(totalColumnCount)}
          </span>
          {sort && sortColName && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 text-[var(--dd-accent-cyan)]">
                <span>
                  Sorted by {sortColName} ({sort.direction})
                </span>
                <button
                  type="button"
                  onClick={onClearSort}
                  aria-label="Clear sort order"
                  className="cursor-pointer text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            </>
          )}
        </div>

        {activeTags.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-2"
            data-testid="active-filters-strip"
          >
            {activeTags.map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-2 py-0.5 text-[0.7rem] text-[var(--dd-text-primary)]"
              >
                <span className="max-w-[220px] truncate" title={tag.label}>
                  {tag.label}
                </span>
                <button
                  type="button"
                  onClick={tag.onRemove}
                  aria-label={`Remove filter ${tag.label}`}
                  className="cursor-pointer text-[var(--dd-text-secondary)] hover:text-[var(--dd-text-primary)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
