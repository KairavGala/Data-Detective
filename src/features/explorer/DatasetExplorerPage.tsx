import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Crosshair,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageContainer } from '@/components/layout/PageContainer';
import { WorkspaceHeader } from '@/components/layout/WorkspaceHeader';
import { DossierLabel } from '@/components/ui/DossierLabel';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useDataset } from '@/context/DatasetContext';
import {
  buildExplorerRowFlags,
  countActiveFilters,
  DEFAULT_EXPLORER_PAGE_SIZE,
  filterDatasetRowIndices,
  isColumnFilterActive,
  paginateRowIndices,
  resolveExplorerColumns,
  sortDatasetRowIndices,
} from '@/engine/explorer';
import { analyzeDatasetInsights } from '@/engine/investigation';
import type {
  ExplorerClauseCombinator,
  ExplorerColumnFilter,
  ExplorerFilterClause,
  ExplorerPageSize,
  ExplorerSortConfig,
  ExplorerTriageMode,
} from '@/types';
import { cn, formatCount } from '@/utils';
import { ExplorerColumnVisibilityPanel } from './ExplorerColumnVisibilityPanel';
import { ExplorerDataTable } from './ExplorerDataTable';
import { ExplorerFilterPanel } from './ExplorerFilterPanel';
import {
  ExplorerInspectorRail,
  type ExplorerInspectorTab,
} from './ExplorerInspectorRail';
import { ExplorerMultiClauseBuilder } from './ExplorerMultiClauseBuilder';
import { ExplorerPagination } from './ExplorerPagination';
import { ExplorerToolbar } from './ExplorerToolbar';

/**
 * Module 05 — Interactive Data Explorer workspace page (`/explorer`).
 * Reads M02 activeDataset, M03 datasetProfile + missingValuePolicy, and M04
 * statisticalSummary directly from DatasetContext without mutating dataset rows.
 */
export function DatasetExplorerPage() {
  const {
    activeDataset,
    datasetProfile,
    profilingStatus,
    profilingError,
    reprofileDataset,
    missingValuePolicy,
    statisticalSummary,
    statisticsStatus,
    statisticsError,
    recomputeStatistics,
  } = useDataset();

  const [globalSearch, setGlobalSearch] = useState('');
  const [columnFilters, setColumnFilters] = useState<
    Record<string, ExplorerColumnFilter>
  >({});
  const [sort, setSort] = useState<ExplorerSortConfig | null>(null);
  const [hiddenColumnIds, setHiddenColumnIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<ExplorerPageSize>(
    DEFAULT_EXPLORER_PAGE_SIZE,
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [isClauseBuilderOpen, setIsClauseBuilderOpen] = useState(false);
  const [isColumnsPanelOpen, setIsColumnsPanelOpen] = useState(false);
  const [clauses, setClauses] = useState<readonly ExplorerFilterClause[]>([]);
  const [clauseCombinator, setClauseCombinator] =
    useState<ExplorerClauseCombinator>('AND');
  const [triageMode, setTriageMode] = useState<ExplorerTriageMode>('all');
  const [compactDensity, setCompactDensity] = useState(false);
  const [columnWidths, setColumnWidths] = useState<
    Readonly<Record<string, number>>
  >({});
  const [filterColumnId, setFilterColumnId] = useState<string>('');
  const [focusedColumnId, setFocusedColumnId] = useState<string | null>(null);
  const [highlightedRowIndex, setHighlightedRowIndex] = useState<number | null>(
    null,
  );
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [selectedRowIndices, setSelectedRowIndices] = useState<
    ReadonlySet<number>
  >(() => new Set());
  const [inspectorTab, setInspectorTab] =
    useState<ExplorerInspectorTab>('record');
  const [inspectedColumnId, setInspectedColumnId] = useState<string | null>(
    null,
  );

  const deferredGlobalSearch = useDeferredValue(globalSearch);

  // Keep refs to active pageSize and current sortedIndices so deep-link navigation
  // uses the actual active page size and filtered/sorted order without hijacking manual paging.
  const pageSizeRef = useRef<ExplorerPageSize>(pageSize);
  pageSizeRef.current = pageSize;

  const isContextStructurallyValid = Boolean(
    activeDataset &&
      Array.isArray(activeDataset.columns) &&
      Array.isArray(activeDataset.rows),
  );

  const hasStaleProfileMismatch = Boolean(
    activeDataset &&
      datasetProfile &&
      datasetProfile.datasetId !== activeDataset.id,
  );

  const explorerDescriptorsResult = useMemo(() => {
    if (!activeDataset || !isContextStructurallyValid) {
      return { descriptors: [], error: null as string | null };
    }
    if (profilingStatus === 'error' || hasStaleProfileMismatch) {
      return { descriptors: [], error: null as string | null };
    }
    try {
      return {
        descriptors: resolveExplorerColumns(activeDataset, datasetProfile),
        error: null as string | null,
      };
    } catch (err: unknown) {
      return {
        descriptors: [],
        error:
          err instanceof Error
            ? err.message
            : 'Unable to initialize Explorer column descriptors from the active dataset.',
      };
    }
  }, [
    activeDataset,
    datasetProfile,
    isContextStructurallyValid,
    profilingStatus,
    hasStaleProfileMismatch,
  ]);

  const columnDescriptors = explorerDescriptorsResult.descriptors;
  const explorerContextError = explorerDescriptorsResult.error;

  const visibleColumns = useMemo(
    () => columnDescriptors.filter((d) => !hiddenColumnIds.has(d.column.id)),
    [columnDescriptors, hiddenColumnIds],
  );

  const investigationSummary = useMemo(() => {
    if (
      !activeDataset ||
      !datasetProfile ||
      !statisticalSummary ||
      !isContextStructurallyValid ||
      hasStaleProfileMismatch ||
      datasetProfile.datasetId !== activeDataset.id ||
      statisticalSummary.datasetId !== activeDataset.id
    ) {
      return null;
    }
    return analyzeDatasetInsights(
      activeDataset,
      datasetProfile,
      statisticalSummary,
    );
  }, [
    activeDataset,
    datasetProfile,
    statisticalSummary,
    isContextStructurallyValid,
    hasStaleProfileMismatch,
  ]);

  const explorerInsights = investigationSummary?.insights ?? [];

  const rowFlagsResult = useMemo(() => {
    if (
      !activeDataset ||
      !isContextStructurallyValid ||
      profilingStatus === 'error' ||
      hasStaleProfileMismatch
    ) {
      return {
        rowFlags: new Map(),
        flaggedRowIndices: new Set<number>(),
        missingRowIndices: new Set<number>(),
      };
    }
    return buildExplorerRowFlags(
      activeDataset,
      datasetProfile,
      statisticalSummary,
      explorerInsights,
      missingValuePolicy,
    );
  }, [
    activeDataset,
    isContextStructurallyValid,
    profilingStatus,
    hasStaleProfileMismatch,
    datasetProfile,
    statisticalSummary,
    explorerInsights,
    missingValuePolicy,
  ]);

  // Step 1: Single-pass immutable row filtering -> original 0-based row indices
  const filteredIndices = useMemo(() => {
    if (
      !activeDataset ||
      !isContextStructurallyValid ||
      profilingStatus === 'error' ||
      hasStaleProfileMismatch ||
      explorerContextError
    ) {
      return [];
    }
    return filterDatasetRowIndices(
      activeDataset,
      {
        globalSearch: deferredGlobalSearch,
        columnFilters,
        clauses,
        clauseCombinator,
        triageMode,
      },
      missingValuePolicy,
      {
        flaggedRowIndices: rowFlagsResult.flaggedRowIndices,
        missingRowIndices: rowFlagsResult.missingRowIndices,
      },
    );
  }, [
    activeDataset,
    isContextStructurallyValid,
    profilingStatus,
    hasStaleProfileMismatch,
    explorerContextError,
    deferredGlobalSearch,
    columnFilters,
    clauses,
    clauseCombinator,
    triageMode,
    missingValuePolicy,
    rowFlagsResult,
  ]);

  // Step 2: Stable typed sorting over filtered row indices
  const sortedIndices = useMemo(() => {
    if (
      !activeDataset ||
      !isContextStructurallyValid ||
      profilingStatus === 'error' ||
      hasStaleProfileMismatch ||
      explorerContextError
    ) {
      return [];
    }
    return sortDatasetRowIndices(
      activeDataset,
      filteredIndices,
      sort,
      datasetProfile,
      missingValuePolicy,
    );
  }, [
    activeDataset,
    isContextStructurallyValid,
    profilingStatus,
    hasStaleProfileMismatch,
    explorerContextError,
    filteredIndices,
    sort,
    datasetProfile,
    missingValuePolicy,
  ]);

  const sortedIndicesRef = useRef<readonly number[]>(sortedIndices);
  sortedIndicesRef.current = sortedIndices;

  // Automatically reset explorer state whenever activeDataset changes or is cleared
  const activeDatasetId = activeDataset?.id ?? null;
  const prevDatasetIdRef = useRef<string | null>(activeDatasetId);
  useEffect(() => {
    if (prevDatasetIdRef.current === activeDatasetId) {
      return;
    }
    prevDatasetIdRef.current = activeDatasetId;
    setGlobalSearch('');
    setColumnFilters({});
    setSort(null);
    setHiddenColumnIds(new Set());
    setPage(1);
    setPageSize(DEFAULT_EXPLORER_PAGE_SIZE);
    pageSizeRef.current = DEFAULT_EXPLORER_PAGE_SIZE;
    setIsFilterPanelOpen(false);
    setIsClauseBuilderOpen(false);
    setIsColumnsPanelOpen(false);
    setClauses([]);
    setClauseCombinator('AND');
    setTriageMode('all');
    setColumnWidths({});
    setFilterColumnId(activeDataset?.columns?.[0]?.id ?? '');
    setFocusedColumnId(null);
    setHighlightedRowIndex(null);
    setSelectedRowIndex(activeDataset && activeDataset.rows.length > 0 ? 0 : null);
    setSelectedRowIndices(new Set());
    setInspectedColumnId(activeDataset?.columns?.[0]?.id ?? null);
    setInspectorTab('record');
  }, [activeDatasetId, activeDataset]);

  // Apply investigation deep-link focus (?column=<id>&row=<1-based>) using active pageSize
  // and current filtered/sorted order without mutating dataset or discarding active filters/sorting.
  const columnParam = searchParams.get('column');
  const rowParam = searchParams.get('row');
  useEffect(() => {
    if (!activeDataset || !isContextStructurallyValid) return;
    if (!columnParam && !rowParam) return;

    if (columnParam) {
      const targetCol = activeDataset.columns.find((c) => c.id === columnParam);
      if (targetCol) {
        setFilterColumnId(targetCol.id);
        setFocusedColumnId(targetCol.id);
        setInspectedColumnId(targetCol.id);
        if (!rowParam) {
          setInspectorTab('column');
        }
        setIsFilterPanelOpen(true);
        setIsColumnsPanelOpen(false);
        setHiddenColumnIds((prev) => {
          if (!prev.has(targetCol.id)) return prev;
          const next = new Set(prev);
          next.delete(targetCol.id);
          return next;
        });
      }
    }

    if (rowParam) {
      const parsedRowNum = Number.parseInt(rowParam, 10);
      if (
        Number.isFinite(parsedRowNum) &&
        parsedRowNum >= 1 &&
        parsedRowNum <= activeDataset.rowCount
      ) {
        const targetIndex = parsedRowNum - 1;
        setHighlightedRowIndex(targetIndex);
        setSelectedRowIndex(targetIndex);
        setInspectorTab('record');
        const currentSorted = sortedIndicesRef.current;
        const positionInView = currentSorted.indexOf(targetIndex);
        const activeSize = pageSizeRef.current;
        if (positionInView >= 0) {
          setPage(Math.floor(positionInView / activeSize) + 1);
        } else if (currentSorted.length === 0) {
          setPage(Math.floor(targetIndex / activeSize) + 1);
        }
      }
    }
  }, [activeDataset, isContextStructurallyValid, columnParam, rowParam]);

  // Step 3: Bounded pagination slice (<= 250 rows in DOM)
  const pageSlice = useMemo(() => {
    if (!activeDataset) {
      return paginateRowIndices([], 0, 1, pageSize);
    }
    return paginateRowIndices(
      sortedIndices,
      activeDataset.rowCount,
      page,
      pageSize,
    );
  }, [activeDataset, sortedIndices, page, pageSize]);

  const activeFilterCount = useMemo(
    () => countActiveFilters(globalSearch, columnFilters, clauses, triageMode),
    [globalSearch, columnFilters, clauses, triageMode],
  );

  const hasNonDefaultConfig =
    activeFilterCount > 0 ||
    clauses.length > 0 ||
    sort !== null ||
    hiddenColumnIds.size > 0 ||
    Object.keys(columnWidths).length > 0 ||
    pageSize !== DEFAULT_EXPLORER_PAGE_SIZE ||
    pageSlice.page !== 1;

  const handleGlobalSearchChange = useCallback((value: string) => {
    setGlobalSearch(value);
    setPage(1);
  }, []);

  const handleUpdateColumnFilter = useCallback(
    (columnId: string, next: ExplorerColumnFilter) => {
      setColumnFilters((prev) => {
        if (!isColumnFilterActive(next)) {
          if (!(columnId in prev)) return prev;
          const copy = { ...prev };
          delete copy[columnId];
          return copy;
        }
        return { ...prev, [columnId]: next };
      });
      setPage(1);
    },
    [],
  );

  const handleClearColumnFilter = useCallback((columnId: string) => {
    setColumnFilters((prev) => {
      if (!(columnId in prev)) return prev;
      const copy = { ...prev };
      delete copy[columnId];
      return copy;
    });
    setPage(1);
  }, []);

  const handleClearAllFilters = useCallback(() => {
    setGlobalSearch('');
    setColumnFilters({});
    setClauses([]);
    setTriageMode('all');
    setPage(1);
  }, []);

  const handleAddClause = useCallback(() => {
    const defaultColId =
      filterColumnId || columnDescriptors[0]?.column.id || '';
    if (!defaultColId) return;
    const newClause: ExplorerFilterClause = {
      id: `clause-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      columnId: defaultColId,
      operator: 'contains',
      value: '',
    };
    setClauses((prev) => [...prev, newClause]);
    setIsClauseBuilderOpen(true);
  }, [filterColumnId, columnDescriptors]);

  const handleUpdateClause = useCallback(
    (clauseId: string, patch: Partial<ExplorerFilterClause>) => {
      setClauses((prev) =>
        prev.map((c) => (c.id === clauseId ? { ...c, ...patch } : c)),
      );
      setPage(1);
    },
    [],
  );

  const handleRemoveClause = useCallback((clauseId: string) => {
    setClauses((prev) => prev.filter((c) => c.id !== clauseId));
    setPage(1);
  }, []);

  const handleToggleRowChecked = useCallback((rowIndex: number) => {
    setSelectedRowIndices((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) {
        next.delete(rowIndex);
      } else {
        next.add(rowIndex);
      }
      return next;
    });
  }, []);

  const handleResizeColumn = useCallback(
    (columnId: string, widthPx: number | null) => {
      setColumnWidths((prev) => {
        if (widthPx === null) {
          if (!(columnId in prev)) return prev;
          const copy = { ...prev };
          delete copy[columnId];
          return copy;
        }
        return { ...prev, [columnId]: widthPx };
      });
    },
    [],
  );

  const handleInspectColumn = useCallback((columnId: string) => {
    setInspectedColumnId(columnId);
    setInspectorTab('column');
  }, []);

  const handleToggleSort = useCallback((columnId: string) => {
    setSort((prev) => {
      if (!prev || prev.columnId !== columnId) {
        return { columnId, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { columnId, direction: 'desc' };
      }
      return null;
    });
    setPage(1);
  }, []);

  const handleOpenColumnFilter = useCallback((columnId: string) => {
    setFilterColumnId(columnId);
    setIsFilterPanelOpen(true);
    setIsColumnsPanelOpen(false);
  }, []);

  const handleToggleColumnVisibility = useCallback((columnId: string) => {
    setHiddenColumnIds((prev) => {
      const next = new Set(prev);
      if (next.has(columnId)) {
        next.delete(columnId);
      } else {
        next.add(columnId);
      }
      return next;
    });
  }, []);

  const handleShowAllColumns = useCallback(() => {
    setHiddenColumnIds(new Set());
  }, []);

  const handleHideAllExceptFirst = useCallback(() => {
    if (!activeDataset || activeDataset.columns.length <= 1) return;
    const firstId = activeDataset.columns[0]!.id;
    const hidden = new Set<string>();
    for (let i = 1; i < activeDataset.columns.length; i += 1) {
      hidden.add(activeDataset.columns[i]!.id);
    }
    if (hidden.has(firstId)) hidden.delete(firstId);
    setHiddenColumnIds(hidden);
  }, [activeDataset]);

  const handlePageSizeChange = useCallback(
    (nextSize: ExplorerPageSize) => {
      setPageSize(nextSize);
      pageSizeRef.current = nextSize;
      if (highlightedRowIndex !== null) {
        const positionInView = sortedIndices.indexOf(highlightedRowIndex);
        if (positionInView >= 0) {
          setPage(Math.floor(positionInView / nextSize) + 1);
          return;
        }
      }
      setPage(1);
    },
    [highlightedRowIndex, sortedIndices],
  );

  const handleClearFocus = useCallback(() => {
    setFocusedColumnId(null);
    setHighlightedRowIndex(null);
    if (searchParams.has('column') || searchParams.has('row')) {
      const next = new URLSearchParams(searchParams);
      next.delete('column');
      next.delete('row');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleResetTable = useCallback(() => {
    setGlobalSearch('');
    setColumnFilters({});
    setClauses([]);
    setClauseCombinator('AND');
    setTriageMode('all');
    setSort(null);
    setHiddenColumnIds(new Set());
    setColumnWidths({});
    setSelectedRowIndices(new Set());
    setPage(1);
    setPageSize(DEFAULT_EXPLORER_PAGE_SIZE);
    handleClearFocus();
  }, [handleClearFocus]);

  // Empty state: no dataset loaded yet
  if (!activeDataset) {
    return (
      <PageContainer width="standard">
        <div
          className="dd-anim-file-enter space-y-6"
          data-testid="explorer-no-dataset-state"
        >
          <section className="dd-surface-primary relative overflow-hidden space-y-5 p-6 sm:p-8">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_65%)]"
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <DossierLabel code="SEC-01" label="Data Exploration" />
              <StatusIndicator tone="neutral" label="No Active Dataset" />
            </div>

            <div className="space-y-2">
              <h2 className="text-[1.375rem] font-semibold tracking-[-0.02em] text-[var(--dd-text-primary)]">
                Interactive Data Explorer
              </h2>
              <p className="max-w-2xl text-[0.9rem] leading-relaxed text-[var(--dd-text-secondary)]">
                Import a CSV or Excel (.xlsx) dataset on the Overview workspace to
                browse records, run case-insensitive global and column searches,
                apply typed numeric and categorical filters, sort stably with
                consistent missing-value ordering, and control visible columns.
              </p>
            </div>

            <div className="border-t border-[var(--dd-border-subtle)] pt-5">
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-4 py-2 text-[0.8125rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:bg-[var(--dd-accent-cyan)]/20 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Import Dataset on Overview</span>
              </Link>
            </div>
          </section>
        </div>
      </PageContainer>
    );
  }

  // Error state: upstream dataset profiling or required explorer context failed
  if (
    profilingStatus === 'error' ||
    !isContextStructurallyValid ||
    hasStaleProfileMismatch ||
    explorerContextError
  ) {
    const errorMessage =
      profilingStatus === 'error'
        ? (profilingError ??
          'Dataset schema profiling failed before Explorer column types and typed filters could be initialized.')
        : explorerContextError
          ? explorerContextError
          : hasStaleProfileMismatch
            ? 'Explorer detected a profile mismatch for the active dataset and paused rendering to prevent stale results.'
            : 'Required dataset rows or column metadata could not be read by Explorer.';

    return (
      <PageContainer width="standard">
        <div className="dd-anim-file-enter space-y-5">
          <section
            role="alert"
            data-testid="explorer-error-state"
            className="dd-surface-primary space-y-4 border-[var(--dd-status-anomaly-border)] p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <DossierLabel code="SEC-01" label="Data Exploration" />
              <StatusIndicator tone="anomaly" label="Profiling Required" />
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--dd-status-anomaly)]"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <h2 className="text-[1rem] font-semibold text-[var(--dd-text-primary)]">
                    Dataset Explorer could not initialize
                  </h2>
                  <p className="text-[0.8125rem] leading-relaxed text-[var(--dd-text-secondary)]">
                    {errorMessage}
                  </p>
                  <p className="font-mono text-[0.75rem] text-[var(--dd-text-muted)] dd-tabular">
                    Active dataset preserved in memory: {activeDataset.fileName} ·{' '}
                    {formatCount(activeDataset.rowCount)} rows ×{' '}
                    {formatCount(activeDataset.columnCount)} columns
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={reprofileDataset}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-4 py-2 text-[0.8125rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:bg-[var(--dd-accent-cyan)]/20 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry Profiling</span>
                </button>
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-3.5 py-2 text-[0.8125rem] font-medium text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)] whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Overview</span>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </PageContainer>
    );
  }

  // Loading state while initial schema profiling is still running
  if (profilingStatus === 'profiling' && !datasetProfile) {
    return (
      <PageContainer width="standard">
        <div className="dd-anim-file-enter">
          <section
            aria-label="Preparing Dataset Explorer"
            data-testid="explorer-loading-state"
            className="dd-surface-primary relative flex items-center justify-between gap-4 overflow-hidden p-6"
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-[linear-gradient(90deg,var(--dd-accent-cyan),transparent_65%)]"
              aria-hidden="true"
            />
            <div className="flex items-center gap-3.5">
              <Loader2
                className="h-5 w-5 animate-spin text-[var(--dd-accent-cyan)]"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <h2 className="text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                  Preparing Dataset Explorer…
                </h2>
                <p className="font-mono text-[0.75rem] text-[var(--dd-text-muted)] dd-tabular">
                  Profiling {formatCount(activeDataset.rowCount)} rows ×{' '}
                  {formatCount(activeDataset.columnCount)} columns locally in
                  browser memory.
                </p>
              </div>
            </div>
            <StatusIndicator tone="analytical" label="Profiling" />
          </section>
        </div>
      </PageContainer>
    );
  }

  const isHighlightedRowFilteredOut =
    highlightedRowIndex !== null && !sortedIndices.includes(highlightedRowIndex);

  return (
    <PageContainer width="wide">
      <div
        className="dd-anim-file-enter space-y-4"
        data-testid="dataset-explorer-page"
        data-explored-dataset-id={activeDataset.id}
      >
        {/* Header dossier bar */}
        <WorkspaceHeader
          code="SEC-01"
          sectionLabel="Data Exploration"
          title="Dataset Explorer"
          context={`Active dataset in memory: ${activeDataset.fileName} · ${formatCount(activeDataset.rowCount)} total rows · ${formatCount(activeDataset.columnCount)} columns · Original values preserved`}
          navigationLinks={[
            {
              label: 'Statistical Analysis',
              to: '/analysis',
              testId: 'explorer-nav-statistics',
            },
            {
              label: 'Visualization Studio',
              to: '/visualizations',
              testId: 'explorer-nav-visualizations',
            },
            {
              label: 'Investigation Center',
              to: '/investigation',
              testId: 'explorer-nav-investigation',
            },
          ]}
          actions={
            profilingStatus === 'profiling' ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-[0.72rem] text-[var(--dd-accent-cyan)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Syncing column schema…
              </span>
            ) : undefined
          }
        />

        {statisticsStatus === 'error' && (
          <div
            role="status"
            data-testid="explorer-statistics-warning"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-warning-border)] bg-[var(--dd-status-warning-dim)] px-4 py-2.5 text-[0.8125rem] text-[var(--dd-text-primary)]"
          >
            <span>
              {statisticsError ??
                'Summary statistics are temporarily unavailable; numeric filter bounds will refresh once analysis succeeds.'}
            </span>
            <button
              type="button"
              onClick={recomputeStatistics}
              className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[0.75rem] text-[var(--dd-accent-cyan)] hover:underline whitespace-nowrap"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry Statistics</span>
            </button>
          </div>
        )}

        {/* Workspace Forensic Telemetry Bar */}
        <section
          aria-label="Explorer telemetry summary"
          data-testid="explorer-telemetry-strip"
          className="grid grid-cols-2 gap-2.5 rounded-[var(--dd-radius-md)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-4 py-3 font-mono text-[0.72rem] dd-tabular sm:grid-cols-4"
        >
          <div>
            <div className="text-[0.6rem] tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
              Source Dataset
            </div>
            <div className="mt-0.5 truncate font-semibold text-[var(--dd-text-primary)]">
              {activeDataset.fileName}
            </div>
          </div>
          <div>
            <div className="text-[0.6rem] tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
              Dimensions
            </div>
            <div className="mt-0.5 font-semibold text-[var(--dd-text-primary)]">
              {formatCount(activeDataset.rowCount)} rows ×{' '}
              {formatCount(activeDataset.columnCount)} cols
            </div>
          </div>
          <div>
            <div className="text-[0.6rem] tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
              Quality Score
            </div>
            <div
              className={cn(
                'mt-0.5 font-semibold',
                datasetProfile?.quality.overallScore !== undefined &&
                  datasetProfile.quality.overallScore >= 85
                  ? 'text-[var(--dd-status-verified)]'
                  : 'text-[var(--dd-status-warning)]',
              )}
            >
              {datasetProfile
                ? `${datasetProfile.quality.overallScore.toFixed(0)}/100 (${datasetProfile.quality.grade})`
                : 'Profiling…'}
            </div>
          </div>
          <div>
            <div className="text-[0.6rem] tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
              Anomaly Triage
            </div>
            <div className="mt-0.5 font-semibold text-[var(--dd-status-anomaly)]">
              {formatCount(rowFlagsResult.flaggedRowIndices.size)} flagged ·{' '}
              <span className="text-[var(--dd-text-muted)]">
                {formatCount(explorerInsights.length)} findings
              </span>
            </div>
          </div>
        </section>

        {/* Unified Explorer Toolbar */}
        <ExplorerToolbar
          globalSearch={globalSearch}
          onGlobalSearchChange={handleGlobalSearchChange}
          columns={columnDescriptors}
          columnFilters={columnFilters}
          clauses={clauses}
          sort={sort}
          activeFilterCount={activeFilterCount}
          isFilterPanelOpen={isFilterPanelOpen}
          onToggleFilterPanel={() => {
            setIsFilterPanelOpen((prev) => !prev);
            setIsColumnsPanelOpen(false);
          }}
          isClauseBuilderOpen={isClauseBuilderOpen}
          onToggleClauseBuilder={() => {
            setIsClauseBuilderOpen((prev) => !prev);
          }}
          isColumnsPanelOpen={isColumnsPanelOpen}
          onToggleColumnsPanel={() => {
            setIsColumnsPanelOpen((prev) => !prev);
            setIsFilterPanelOpen(false);
          }}
          triageMode={triageMode}
          onChangeTriageMode={(mode) => {
            setTriageMode(mode);
            setPage(1);
          }}
          flaggedRowCount={rowFlagsResult.flaggedRowIndices.size}
          missingRowCount={rowFlagsResult.missingRowIndices.size}
          compactDensity={compactDensity}
          onToggleCompactDensity={() => setCompactDensity((prev) => !prev)}
          visibleColumnCount={visibleColumns.length}
          totalColumnCount={columnDescriptors.length}
          filteredRowCount={pageSlice.filteredRows}
          totalRowCount={activeDataset.rowCount}
          hasNonDefaultConfig={hasNonDefaultConfig}
          onClearColumnFilter={handleClearColumnFilter}
          onClearAllFilters={handleClearAllFilters}
          onClearSort={() => {
            setSort(null);
            setPage(1);
          }}
          onResetTable={handleResetTable}
        />

        {/* Collapsible Multi-Clause Query Builder */}
        {isClauseBuilderOpen && columnDescriptors.length > 0 && (
          <ExplorerMultiClauseBuilder
            columns={columnDescriptors}
            clauses={clauses}
            combinator={clauseCombinator}
            onChangeCombinator={(mode) => {
              setClauseCombinator(mode);
              setPage(1);
            }}
            onAddClause={handleAddClause}
            onUpdateClause={handleUpdateClause}
            onRemoveClause={handleRemoveClause}
            onClearClauses={() => {
              setClauses([]);
              setPage(1);
            }}
            onClose={() => setIsClauseBuilderOpen(false)}
          />
        )}

        {/* Collapsible Column Filter Workbench */}
        {isFilterPanelOpen && columnDescriptors.length > 0 && (
          <ExplorerFilterPanel
            dataset={activeDataset}
            columns={columnDescriptors}
            selectedColumnId={
              filterColumnId || columnDescriptors[0]!.column.id
            }
            onSelectColumnId={setFilterColumnId}
            columnFilters={columnFilters}
            onUpdateColumnFilter={handleUpdateColumnFilter}
            onClearColumnFilter={handleClearColumnFilter}
            onClose={() => setIsFilterPanelOpen(false)}
            statisticalSummary={statisticalSummary}
            missingValuePolicy={missingValuePolicy}
          />
        )}

        {/* Collapsible Column Visibility Panel */}
        {isColumnsPanelOpen && columnDescriptors.length > 0 && (
          <ExplorerColumnVisibilityPanel
            columns={columnDescriptors}
            hiddenColumnIds={hiddenColumnIds}
            onToggleColumn={handleToggleColumnVisibility}
            onShowAll={handleShowAllColumns}
            onHideAllExceptFirst={handleHideAllExceptFirst}
            onClose={() => setIsColumnsPanelOpen(false)}
          />
        )}

        {/* Investigation Focus Banner (when navigated from finding) */}
        {(focusedColumnId !== null || highlightedRowIndex !== null) && (
          <div
            data-testid="explorer-focus-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-4 py-2.5 text-[0.8125rem]"
          >
            <div className="flex flex-wrap items-center gap-2 font-mono text-[0.75rem] text-[var(--dd-text-primary)] dd-tabular">
              <Crosshair
                className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]"
                aria-hidden="true"
              />
              <span>Investigation focus:</span>
              {focusedColumnId && (
                <span className="font-medium text-[var(--dd-accent-cyan)]">
                  Column “
                  {activeDataset.columns.find((c) => c.id === focusedColumnId)
                    ?.name ?? focusedColumnId}
                  ”
                </span>
              )}
              {focusedColumnId && highlightedRowIndex !== null && <span>·</span>}
              {highlightedRowIndex !== null && (
                <span>
                  Row #{formatCount(highlightedRowIndex + 1)}
                  {isHighlightedRowFilteredOut
                    ? ' (hidden by active filters)'
                    : ''}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleClearFocus}
              className="inline-flex cursor-pointer items-center gap-1 font-mono text-[0.74rem] text-[var(--dd-text-secondary)] transition-colors hover:text-[var(--dd-text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Focus</span>
            </button>
          </div>
        )}

        {/* Batch Row Selection Status Bar */}
        {selectedRowIndices.size > 0 && (
          <div
            data-testid="explorer-selection-bar"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)]/70 bg-[var(--dd-surface-elevated)] px-4 py-2 font-mono text-[0.74rem]"
          >
            <span className="text-[var(--dd-text-primary)] dd-tabular">
              <strong className="text-[var(--dd-accent-cyan)]">
                {formatCount(selectedRowIndices.size)}
              </strong>{' '}
              record{selectedRowIndices.size === 1 ? '' : 's'} checked in current ledger session
            </span>
            <button
              type="button"
              onClick={() => setSelectedRowIndices(new Set())}
              className="cursor-pointer text-[0.72rem] text-[var(--dd-text-muted)] underline hover:text-[var(--dd-text-primary)]"
            >
              Clear Selection
            </button>
          </div>
        )}

        {/* Dual-Pane Forensic Examination Workspace: Data Grid + Contextual Inspector */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_370px] xl:items-start">
          <div className="min-w-0 space-y-4">
            {/* Scrollable Interactive Forensic Data Table */}
            <ExplorerDataTable
              dataset={activeDataset}
              visibleColumns={visibleColumns}
              pageRowIndices={pageSlice.pageRowIndices}
              sort={sort}
              columnFilters={columnFilters}
              missingValuePolicy={missingValuePolicy}
              hasActiveFilters={activeFilterCount > 0}
              focusedColumnId={focusedColumnId}
              highlightedRowIndex={highlightedRowIndex}
              selectedRowIndex={selectedRowIndex}
              selectedRowIndices={selectedRowIndices}
              rowFlags={rowFlagsResult.rowFlags}
              columnWidths={columnWidths}
              compactDensity={compactDensity}
              onToggleSort={handleToggleSort}
              onOpenColumnFilter={handleOpenColumnFilter}
              onInspectColumn={handleInspectColumn}
              onSelectRow={(rowIdx) => {
                setSelectedRowIndex(rowIdx);
                setInspectorTab('record');
              }}
              onToggleRowChecked={handleToggleRowChecked}
              onResizeColumn={handleResizeColumn}
              onClearAllFilters={handleClearAllFilters}
              onShowAllColumns={handleShowAllColumns}
            />

            {/* Pagination Controls */}
            <ExplorerPagination
              slice={pageSlice}
              visibleColumnCount={visibleColumns.length}
              totalColumnCount={columnDescriptors.length}
              onPageChange={setPage}
              onPageSizeChange={handlePageSizeChange}
            />
          </div>

          {/* Right Forensic Inspector Rail */}
          <ExplorerInspectorRail
            dataset={activeDataset}
            profile={datasetProfile}
            stats={statisticalSummary}
            missingValuePolicy={missingValuePolicy}
            columns={columnDescriptors}
            insights={explorerInsights}
            selectedRowIndex={selectedRowIndex}
            selectedRowFlags={
              selectedRowIndex !== null
                ? rowFlagsResult.rowFlags.get(selectedRowIndex)
                : rowFlagsResult.rowFlags.get(0)
            }
            inspectedColumnId={inspectedColumnId}
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            onSelectColumnForInspection={setInspectedColumnId}
            onFilterColumn={handleOpenColumnFilter}
          />
        </div>
      </div>
    </PageContainer>
  );
}
