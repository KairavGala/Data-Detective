import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Columns2,
  FileText,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Rows3,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageContainer } from '@/components/layout/PageContainer';
import { WorkspaceHeader } from '@/components/layout/WorkspaceHeader';
import { DossierLabel } from '@/components/ui/DossierLabel';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useDataset } from '@/context/DatasetContext';
import { useOptionalReports } from '@/context/ReportContext';
import {
  DEFAULT_MAX_CHART_CATEGORIES,
  generateChartRecommendations,
  getEligibleColumnsForChartType,
  INITIAL_WORKSPACE_RECOMMENDATION_LIMIT,
  recommendationToChartConfig,
} from '@/engine/visualization';
import type {
  ChartConfig,
  ChartRecommendation,
  ChartStudioVariant,
  ChartType,
} from '@/types';
import { cn, formatCount } from '@/utils';
import { ChartCard } from './ChartCard';
import { ChartInspectorRail } from './ChartInspectorRail';
import {
  buildDefaultAxesForType,
  CHART_TYPE_OPTIONS,
  getChartTypeMeta,
  isChartTypeSupported,
} from './chartLabels';
import { NewChartBuilderPanel } from './NewChartBuilderPanel';
import {
  filterStudioDataset,
  type StudioCrossFilter,
} from './studioFilters';
import { StudioVariableSidebar } from './StudioVariableSidebar';

/**
 * Module 06 — Visualization Studio (`/visualizations`).
 * Converts active datasets into deterministic, schema-validated interactive
 * charts strictly grounded in Module 03 column classifications and Module 04
 * statistical summaries.
 */
export function VisualizationStudioPage() {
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
  const reportsCtx = useOptionalReports();

  const recommendations = useMemo<readonly ChartRecommendation[]>(() => {
    if (!datasetProfile || !statisticalSummary) return [];
    return generateChartRecommendations(datasetProfile, statisticalSummary);
  }, [datasetProfile, statisticalSummary]);

  const [searchParams] = useSearchParams();
  const [charts, setCharts] = useState<readonly ChartConfig[]>([]);
  const [savedExhibits, setSavedExhibits] = useState<readonly ChartConfig[]>([]);
  const [selectedChartId, setSelectedChartId] = useState<string | null>(null);
  const [activeCrossFilter, setActiveCrossFilter] =
    useState<StudioCrossFilter | null>(null);
  const [canvasLayout, setCanvasLayout] = useState<'grid' | 'stack'>('grid');
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);

  // Synchronize workspace charts cleanly whenever the dataset, profile, or deep-link changes
  const datasetSyncKey =
    activeDataset && datasetProfile && statisticalSummary
      ? `${activeDataset.id}:${datasetProfile.profiledAt}:${statisticalSummary.computedAt}`
      : null;

  const linkedChartType = searchParams.get('chartType') as ChartType | null;
  const linkedX = searchParams.get('x');
  const linkedY = searchParams.get('y');
  const linkedTitle = searchParams.get('title');

  useEffect(() => {
    if (!datasetSyncKey || !datasetProfile) {
      setCharts([]);
      setIsBuilderOpen(false);
      return;
    }

    const initialCharts = recommendations
      .slice(0, INITIAL_WORKSPACE_RECOMMENDATION_LIMIT)
      .map((rec) => recommendationToChartConfig(rec));

    const validTypes: readonly ChartType[] = [
      'bar',
      'histogram',
      'line',
      'scatter',
      'boxplot',
    ];

    if (
      linkedChartType &&
      validTypes.includes(linkedChartType) &&
      linkedX
    ) {
      const eligible = getEligibleColumnsForChartType(
        linkedChartType,
        datasetProfile,
      );
      const xCol = eligible.xColumns.find((c) => c.columnId === linkedX);
      const yCol = eligible.requiresY
        ? eligible.yColumns.find(
            (c) => c.columnId === linkedY && c.columnId !== linkedX,
          )
        : undefined;

      if (xCol && (!eligible.requiresY || yCol)) {
        const targetSig = `${linkedChartType}:${xCol.columnId}:${yCol?.columnId ?? ''}`;
        const existingIdx = initialCharts.findIndex(
          (c) => `${c.type}:${c.xColumnId}:${c.yColumnId ?? ''}` === targetSig,
        );

        if (existingIdx >= 0) {
          const [matched] = initialCharts.splice(existingIdx, 1);
          if (matched) initialCharts.unshift(matched);
        } else {
          const linkedConfig: ChartConfig = {
            id: `linked-${linkedChartType}-${xCol.columnId}-${yCol?.columnId ?? 'single'}`,
            type: linkedChartType,
            title:
              linkedTitle?.trim() ||
              (yCol
                ? `${yCol.name} vs ${xCol.name}`
                : `${xCol.name} Analysis`),
            xColumnId: xCol.columnId,
            ...(yCol ? { yColumnId: yCol.columnId } : {}),
            xAxisLabel: xCol.name,
            yAxisLabel:
              linkedChartType === 'boxplot'
                ? ''
                : yCol
                  ? yCol.name
                  : linkedChartType === 'bar'
                    ? 'Count'
                    : 'Frequency',
            categorySort: 'freq_desc',
            maxCategories: DEFAULT_MAX_CHART_CATEGORIES,
            showLegend: true,
          };
          initialCharts.unshift(linkedConfig);
        }
      }
    }

    setCharts(initialCharts);
    setSavedExhibits([]);
    setSelectedChartId(initialCharts[0]?.id ?? null);
    setActiveCrossFilter(null);
    setIsBuilderOpen(false);
  }, [
    datasetSyncKey,
    datasetProfile,
    recommendations,
    linkedChartType,
    linkedX,
    linkedY,
    linkedTitle,
  ]);

  const anyChartSupported = useMemo(() => {
    if (!datasetProfile || datasetProfile.rowCount === 0) return false;
    return CHART_TYPE_OPTIONS.some((opt) =>
      isChartTypeSupported(opt.value, datasetProfile),
    );
  }, [datasetProfile]);

  const unaddedRecommendations = useMemo(() => {
    const activeSignatures = new Set(
      charts.map((c) => `${c.type}:${c.xColumnId}:${c.yColumnId ?? ''}`),
    );
    return recommendations.filter(
      (rec) =>
        !activeSignatures.has(
          `${rec.type}:${rec.xColumnId}:${rec.yColumnId ?? ''}`,
        ),
    );
  }, [charts, recommendations]);

  const handleUpdateChart = (updated: ChartConfig) => {
    setCharts((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  };

  const handleRemoveChart = (chartId: string) => {
    setCharts((prev) => {
      const next = prev.filter((item) => item.id !== chartId);
      if (selectedChartId === chartId) {
        setSelectedChartId(next[0]?.id ?? null);
      }
      return next;
    });
    if (activeCrossFilter?.sourceChartId === chartId) {
      setActiveCrossFilter(null);
    }
  };

  const handleMoveChart = (chartId: string, delta: -1 | 1) => {
    setCharts((prev) => {
      const idx = prev.findIndex((c) => c.id === chartId);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item!);
      return copy;
    });
  };

  const handleSaveExhibit = (chart: ChartConfig) => {
    const snapshot: ChartConfig = {
      ...chart,
      createdAt: chart.createdAt ?? Date.now(),
    };
    setSavedExhibits((prev) => {
      const idx = prev.findIndex((s) => s.id === snapshot.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = snapshot;
        return copy;
      }
      return [snapshot, ...prev];
    });
  };

  const handleSelectSavedExhibit = (exhibit: ChartConfig) => {
    setCharts((prev) =>
      prev.some((c) => c.id === exhibit.id) ? prev : [exhibit, ...prev],
    );
    setSelectedChartId(exhibit.id);
  };

  const handleAddRecommendation = (rec: ChartRecommendation) => {
    const uniqueId = `${rec.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextCfg = {
      ...recommendationToChartConfig(rec, uniqueId),
      createdAt: Date.now(),
    };
    setCharts((prev) => [...prev, nextCfg]);
    setSelectedChartId(nextCfg.id);
  };

  const handleAddCustomChart = (config: ChartConfig) => {
    setCharts((prev) => [...prev, config]);
    setSelectedChartId(config.id);
    setIsBuilderOpen(false);
  };

  const handleQuickCreateFromColumn = (columnId: string) => {
    if (!datasetProfile) return;
    const col = datasetProfile.columns.find((c) => c.columnId === columnId);
    if (!col) return;
    let nextCfg: ChartConfig | null = null;
    if (col.detectedType === 'numeric') {
      nextCfg = {
        id: `col-hist-${col.columnId}-${Date.now()}`,
        type: 'histogram',
        title: `${col.name} Distribution`,
        xColumnId: col.columnId,
        xAxisLabel: col.name,
        yAxisLabel: 'Frequency',
        categorySort: 'freq_desc',
        maxCategories: DEFAULT_MAX_CHART_CATEGORIES,
        createdAt: Date.now(),
        showLegend: true,
      };
    } else if (col.detectedType === 'categorical' || col.detectedType === 'boolean') {
      nextCfg = {
        id: `col-bar-${col.columnId}-${Date.now()}`,
        type: 'bar',
        title: `${col.name} Breakdown`,
        xColumnId: col.columnId,
        xAxisLabel: col.name,
        yAxisLabel: 'Count',
        categorySort: 'freq_desc',
        maxCategories: DEFAULT_MAX_CHART_CATEGORIES,
        createdAt: Date.now(),
        showLegend: true,
      };
    } else if (col.detectedType === 'date') {
      const yNum = datasetProfile.columns.find((c) => c.detectedType === 'numeric');
      if (yNum) {
        nextCfg = {
          id: `col-time-${col.columnId}-${Date.now()}`,
          type: 'line',
          title: `${yNum.name} over ${col.name}`,
          xColumnId: col.columnId,
          yColumnId: yNum.columnId,
          xAxisLabel: col.name,
          yAxisLabel: yNum.name,
          categorySort: 'freq_desc',
          maxCategories: DEFAULT_MAX_CHART_CATEGORIES,
          createdAt: Date.now(),
          showLegend: true,
        };
      }
    }
    if (nextCfg) {
      setCharts((prev) => [nextCfg!, ...prev]);
      setSelectedChartId(nextCfg.id);
    }
  };

  const handleQuickCreateArchetype = (
    type: ChartType,
    variant?: ChartStudioVariant,
  ) => {
    if (!datasetProfile) return;
    if (variant === 'heatmap') {
      const cats = datasetProfile.columns.filter(
        (c) => c.detectedType === 'categorical' || c.detectedType === 'boolean',
      );
      if (cats.length < 2) return;
      const cfg: ChartConfig = {
        id: `heatmap-${Date.now()}`,
        type: 'bar',
        variant: 'heatmap',
        title: `${cats[0]!.name} × ${cats[1]!.name} Heatmap`,
        xColumnId: cats[0]!.columnId,
        yColumnId: cats[1]!.columnId,
        xAxisLabel: cats[0]!.name,
        yAxisLabel: cats[1]!.name,
        categorySort: 'freq_desc',
        maxCategories: 8,
        createdAt: Date.now(),
        showLegend: true,
      };
      setCharts((prev) => [cfg, ...prev]);
      setSelectedChartId(cfg.id);
      return;
    }

    if (variant === 'correlation_matrix') {
      const nums = datasetProfile.columns.filter((c) => c.detectedType === 'numeric');
      if (nums.length < 2) return;
      const cfg: ChartConfig = {
        id: `corr-matrix-${Date.now()}`,
        type: 'scatter',
        variant: 'correlation_matrix',
        title: 'Numeric Correlation Matrix',
        xColumnId: nums[0]!.columnId,
        yColumnId: nums[1]!.columnId,
        xAxisLabel: nums[0]!.name,
        yAxisLabel: nums[1]!.name,
        categorySort: 'freq_desc',
        maxCategories: 8,
        createdAt: Date.now(),
        showLegend: true,
      };
      setCharts((prev) => [cfg, ...prev]);
      setSelectedChartId(cfg.id);
      return;
    }

    const defaults = buildDefaultAxesForType(type, datasetProfile);
    if (!defaults) return;
    const cfg: ChartConfig = {
      id: `arch-${type}-${variant ?? 'std'}-${Date.now()}`,
      type,
      ...(variant ? { variant } : {}),
      title: variant === 'area' ? `${defaults.title} (Area)` : defaults.title,
      xColumnId: defaults.xColumnId,
      ...(defaults.yColumnId ? { yColumnId: defaults.yColumnId } : {}),
      xAxisLabel: defaults.xAxisLabel,
      yAxisLabel: defaults.yAxisLabel,
      categorySort: 'freq_desc',
      maxCategories: DEFAULT_MAX_CHART_CATEGORIES,
      createdAt: Date.now(),
      showLegend: true,
    };
    setCharts((prev) => [cfg, ...prev]);
    setSelectedChartId(cfg.id);
  };

  const handleResetRecommended = () => {
    const reset = recommendations
      .slice(0, INITIAL_WORKSPACE_RECOMMENDATION_LIMIT)
      .map((rec) => recommendationToChartConfig(rec));
    setCharts(reset);
    setSelectedChartId(reset[0]?.id ?? null);
    setActiveCrossFilter(null);
    setIsBuilderOpen(false);
  };

  const crossFilteredRowCount = useMemo(() => {
    if (!activeDataset || !datasetProfile || !statisticalSummary) return 0;
    if (!activeCrossFilter) return activeDataset.rowCount;
    return filterStudioDataset(
      activeDataset,
      datasetProfile,
      statisticalSummary,
      missingValuePolicy,
      activeCrossFilter,
    ).dataset.rowCount;
  }, [
    activeDataset,
    datasetProfile,
    statisticalSummary,
    missingValuePolicy,
    activeCrossFilter,
  ]);

  const selectedChart =
    charts.find((c) => c.id === selectedChartId) ?? charts[0] ?? null;

  // 1. Empty state: no dataset imported yet
  if (!activeDataset) {
    return (
      <PageContainer width="standard">
        <div
          className="dd-anim-file-enter space-y-6"
          data-testid="visualizations-no-dataset-state"
        >
          <section className="dd-surface-primary relative overflow-hidden p-6 sm:p-8">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_65%)]"
              aria-hidden="true"
            />
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <DossierLabel
                  code="SEC-03"
                  label="Visualization Studio"
                />
                <StatusIndicator tone="neutral" label="No Active Dataset" />
              </div>

              <div className="space-y-2">
                <h2 className="text-[1.375rem] font-semibold tracking-[-0.02em] text-[var(--dd-text-primary)]">
                  Visualization Studio
                </h2>
                <p className="max-w-2xl text-[0.9375rem] leading-relaxed text-[var(--dd-text-secondary)]">
                  Import a CSV or Excel (.xlsx) dataset on the Overview workspace
                  to automatically generate schema-validated bar charts, numeric
                  histograms, ordered trend lines, scatter plots, and quartile box
                  plots locally in your browser.
                </p>
              </div>

              <div className="border-t border-[var(--dd-border-subtle)] pt-5">
                <Link
                  to="/"
                  className="inline-flex items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-4 py-2 text-[0.8125rem] font-semibold text-[var(--dd-text-inverse)] transition-colors hover:bg-[var(--dd-accent-cyan-hover)] whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Import Dataset on Overview</span>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </PageContainer>
    );
  }

  // 2. Error state (either M03 profiling or M04 computation failed)
  if (profilingStatus === 'error' || statisticsStatus === 'error') {
    const isProfileFailure = profilingStatus === 'error';
    const message = isProfileFailure
      ? (profilingError ??
        'Dataset schema profiling failed before visualizations could be prepared.')
      : (statisticsError ??
        'Statistical analysis failed before visualizations could be prepared.');

    return (
      <PageContainer width="standard">
        <div className="dd-anim-file-enter">
          <section
            role="alert"
            data-testid="visualizations-error-state"
            className="dd-surface-primary relative overflow-hidden flex flex-col gap-4 border-[var(--dd-status-anomaly-border)] p-6 sm:flex-row sm:items-center sm:justify-between"
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,var(--dd-status-anomaly-border),transparent_70%)]"
              aria-hidden="true"
            />
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--dd-status-anomaly)]"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h2 className="text-[1rem] font-semibold text-[var(--dd-text-primary)]">
                  Visualization preparation failed
                </h2>
                <p className="text-[0.8125rem] text-[var(--dd-text-secondary)]">
                  {message}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={
                isProfileFailure ? reprofileDataset : recomputeStatistics
              }
              className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-4 py-2 text-[0.8125rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Preparation</span>
            </button>
          </section>
        </div>
      </PageContainer>
    );
  }

  // 3. Loading state
  if (
    profilingStatus === 'profiling' ||
    statisticsStatus === 'analyzing' ||
    !datasetProfile ||
    !statisticalSummary
  ) {
    return (
      <PageContainer width="standard">
        <div className="dd-anim-file-enter">
          <section
            data-testid="visualizations-loading-state"
            className="dd-surface-primary relative overflow-hidden flex items-center gap-4 p-6"
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_65%)]"
              aria-hidden="true"
            />
            <Loader2
              className="h-5 w-5 animate-spin text-[var(--dd-accent-cyan)]"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <h2 className="text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                Preparing Visualization Studio
              </h2>
              <p className="text-[0.8125rem] text-[var(--dd-text-secondary)]">
                Generating deterministic chart recommendations from schema
                classifications and statistical baselines…
              </p>
            </div>
          </section>
        </div>
      </PageContainer>
    );
  }

  // 4. Unsupported dataset state (0 rows or no chartable M03 columns)
  if (!anyChartSupported) {
    return (
      <PageContainer width="standard">
        <div
          className="dd-anim-file-enter space-y-6"
          data-testid="visualizations-unsupported-state"
        >
          <section className="dd-surface-primary relative overflow-hidden space-y-4 p-6 sm:p-8">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,var(--dd-status-warning-border),transparent_65%)]"
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <DossierLabel
                code="SEC-03"
                label="Visualization Studio · Unsupported Schema"
              />
              <StatusIndicator tone="warning" label="No Chartable Columns" />
            </div>

            <div className="space-y-2">
              <h2 className="text-[1.25rem] font-semibold tracking-[-0.02em] text-[var(--dd-text-primary)]">
                No valid chart combinations for {activeDataset.fileName}
              </h2>
              <p className="max-w-2xl text-[0.875rem] leading-relaxed text-[var(--dd-text-secondary)]">
                {datasetProfile.rowCount === 0
                  ? 'This dataset contains zero data rows. Import a file with tabular observations to generate visualizations.'
                  : 'None of the columns in this dataset were classified as numeric or categorical during schema profiling (columns containing only identifiers, free text, dates without numeric measures, or empty values cannot be plotted validly).'}
              </p>
            </div>

            <div className="border-t border-[var(--dd-border-subtle)] pt-3.5 font-mono dd-tabular text-[0.75rem] text-[var(--dd-text-muted)]">
              Active dataset in memory: {activeDataset.fileName} ·{' '}
              {formatCount(datasetProfile.rowCount)} rows ·{' '}
              {formatCount(datasetProfile.columnCount)} columns
            </div>
          </section>
        </div>
      </PageContainer>
    );
  }

  // 5. Populated Visualization Studio workspace
  return (
    <PageContainer width="wide">
      <div
        className="dd-anim-file-enter space-y-6"
        data-testid="visualizations-studio-workspace"
      >
        {/* Studio Header & Controls */}
        <WorkspaceHeader
          code="SEC-03"
          sectionLabel="Visualization Studio"
          title="Visualization Studio"
          context={`Active dataset in memory: ${activeDataset.fileName} · ${formatCount(datasetProfile.rowCount)} rows · ${formatCount(statisticalSummary.numericColumns.length)} numeric · ${formatCount(statisticalSummary.categoricalColumns.length)} categorical · ${formatCount(charts.length)} active ${charts.length === 1 ? 'chart' : 'charts'} (${formatCount(recommendations.length)} recommended)`}
          navigationLinks={[
            {
              label: 'Data Explorer',
              to: '/explorer',
              testId: 'visualizations-nav-explorer',
            },
            {
              label: 'Investigation Center',
              to: '/investigation',
              testId: 'visualizations-nav-investigation',
            },
          ]}
          actions={
            <>
              <div
                role="group"
                aria-label="Canvas grid layout"
                className="inline-flex rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={canvasLayout === 'grid'}
                  onClick={() => setCanvasLayout('grid')}
                  title="2x2 Studio grid"
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1 rounded-[2px] px-2.5 py-1.5 font-mono text-[0.72rem]',
                    canvasLayout === 'grid'
                      ? 'bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]'
                      : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
                  )}
                >
                  <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Matrix</span>
                </button>
                <button
                  type="button"
                  aria-pressed={canvasLayout === 'stack'}
                  onClick={() => setCanvasLayout('stack')}
                  title="Single column stack"
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1 rounded-[2px] px-2.5 py-1.5 font-mono text-[0.72rem]',
                    canvasLayout === 'stack'
                      ? 'bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]'
                      : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
                  )}
                >
                  <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Stack</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsBuilderOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3.5 py-2 text-[0.8125rem] font-semibold text-[var(--dd-text-inverse)] transition-colors hover:bg-[var(--dd-accent-cyan-hover)] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Chart</span>
              </button>

              <Link
                to="/reports?source=dataset&type=dataset_analysis&charts=studio"
                state={{
                  studioChartHandoff: {
                    datasetId: activeDataset.id,
                    profiledAt: datasetProfile.profiledAt,
                    charts: charts.map((cfg) => ({ ...cfg })),
                    stagedAt: Date.now(),
                  },
                }}
                onClick={() => {
                  reportsCtx?.stageChartsForReport(charts);
                }}
                data-testid="visualizations-create-report-link"
                className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-3.5 py-2 text-[0.8125rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
                <span>Include in Report</span>
              </Link>

              {recommendations.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetRecommended}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-3.5 py-2 text-[0.8125rem] font-medium text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)] whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset Recommended</span>
                </button>
              )}
            </>
          }
        />

        {/* Optional Custom Chart Builder */}
        {isBuilderOpen && (
          <NewChartBuilderPanel
            profile={datasetProfile}
            onAddChart={handleAddCustomChart}
            onCancel={() => setIsBuilderOpen(false)}
          />
        )}

        {/* Deterministic Recommendations Shelf (additional views not yet on canvas) */}
        {unaddedRecommendations.length > 0 && (
          <section
            aria-label="Additional recommended charts"
            data-testid="recommendations-shelf"
            className="dd-surface-primary overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-5 py-3">
              <div className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
                ADDITIONAL DETERMINISTIC RECOMMENDATIONS (
                {formatCount(unaddedRecommendations.length)})
              </div>
              <span className="font-mono text-[0.65rem] tracking-[0.06em] text-[var(--dd-text-muted)] uppercase">
                Schema-Validated
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
              {unaddedRecommendations.map((rec) => {
                const meta = getChartTypeMeta(rec.type);
                return (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/70 px-3.5 py-2.5 transition-colors hover:border-[var(--dd-accent-cyan-border)]"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[0.625rem] uppercase tracking-[0.08em] text-[var(--dd-accent-cyan)]">
                        {meta.label}
                      </div>
                      <div className="truncate text-[0.8125rem] font-medium text-[var(--dd-text-primary)]">
                        {rec.title}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddRecommendation(rec)}
                      aria-label={`Add recommended chart ${rec.title}`}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 text-[0.75rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-accent-cyan)]"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>Add</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Active Studio Cross-Filter Banner */}
        {activeCrossFilter && (
          <div
            data-testid="studio-cross-filter-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-manila-border,rgba(212,185,150,0.45))] bg-[var(--dd-surface-elevated)] px-4 py-2.5 font-mono text-[0.74rem]"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-[var(--dd-text-primary)] dd-tabular">
              <Filter
                className="h-3.5 w-3.5 text-[var(--dd-accent-manila,#d4b996)]"
                aria-hidden="true"
              />
              <span className="font-semibold text-[var(--dd-accent-manila,#d4b996)] uppercase">
                Cross-Filtering
              </span>
              <span>{activeCrossFilter.label}</span>
              <span className="text-[var(--dd-text-muted)]">
                ({formatCount(crossFilteredRowCount)} of {formatCount(activeDataset.rowCount)} rows match)
              </span>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to={
                  activeCrossFilter.kind === 'row' && activeCrossFilter.rowNumber
                    ? `/explorer?row=${activeCrossFilter.rowNumber}&column=${encodeURIComponent(activeCrossFilter.columnId)}`
                    : `/explorer?column=${encodeURIComponent(activeCrossFilter.columnId)}`
                }
                className="text-[var(--dd-accent-cyan)] underline hover:text-[var(--dd-accent-cyan-hover)]"
              >
                Inspect in Explorer
              </Link>
              <button
                type="button"
                onClick={() => setActiveCrossFilter(null)}
                className="inline-flex cursor-pointer items-center gap-1 text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Cross-Filter</span>
              </button>
            </div>
          </div>
        )}

        {/* Three-Pane Forensic Studio Workspace: Palette + Visual Canvas + Chart Inspector */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[225px_minmax(0,1fr)_290px] xl:items-start">
          {/* Left Variable & Archetype Palette */}
          <StudioVariableSidebar
            dataset={activeDataset}
            profile={datasetProfile}
            savedExhibits={savedExhibits}
            onQuickCreateFromColumn={handleQuickCreateFromColumn}
            onQuickCreateArchetype={handleQuickCreateArchetype}
            onSelectSavedExhibit={handleSelectSavedExhibit}
          />

          {/* Center Multi-Chart Analytical Canvas */}
          <div className="min-w-0 space-y-5">
            {charts.length === 0 ? (
              <section
                data-testid="visualizations-empty-canvas"
                className="dd-surface-primary relative overflow-hidden flex flex-col items-center justify-center gap-3.5 p-10 text-center"
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,var(--dd-accent-cyan-border),transparent)]"
                  aria-hidden="true"
                />
                <div className="flex h-10 w-10 items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)]">
                  <BarChart3
                    className="h-5 w-5 text-[var(--dd-accent-cyan)]"
                    aria-hidden="true"
                  />
                </div>
                <div className="space-y-1">
                  <h3 className="text-[1rem] font-semibold text-[var(--dd-text-primary)]">
                    Workspace canvas is empty
                  </h3>
                  <p className="max-w-md text-[0.8125rem] text-[var(--dd-text-secondary)]">
                    Add a custom chart above or restore the deterministic
                    recommendations generated from your dataset schema.
                  </p>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBuilderOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-[var(--dd-text-inverse)] transition-colors hover:bg-[var(--dd-accent-cyan-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Create Chart</span>
                  </button>
                  {recommendations.length > 0 && (
                    <button
                      type="button"
                      onClick={handleResetRecommended}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-3.5 py-1.5 text-[0.8125rem] font-medium text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Restore Recommended</span>
                    </button>
                  )}
                </div>
              </section>
            ) : (
              <section
                aria-label="Workspace charts"
                data-testid="visualizations-chart-grid"
                className={cn(
                  'grid grid-cols-1 gap-5',
                  canvasLayout === 'grid' && '2xl:grid-cols-2',
                )}
              >
                {charts.map((chartConfig, idx) => (
                  <ChartCard
                    key={chartConfig.id}
                    dataset={activeDataset}
                    profile={datasetProfile}
                    stats={statisticalSummary}
                    missingValuePolicy={missingValuePolicy}
                    config={chartConfig}
                    isSelected={selectedChart?.id === chartConfig.id}
                    canMoveUp={idx > 0}
                    canMoveDown={idx < charts.length - 1}
                    activeCrossFilter={activeCrossFilter}
                    onSelect={() => setSelectedChartId(chartConfig.id)}
                    onMoveUp={() => handleMoveChart(chartConfig.id, -1)}
                    onMoveDown={() => handleMoveChart(chartConfig.id, 1)}
                    onSaveExhibit={handleSaveExhibit}
                    onCrossFilter={setActiveCrossFilter}
                    onUpdate={handleUpdateChart}
                    onRemove={handleRemoveChart}
                  />
                ))}
              </section>
            )}
          </div>

          {/* Right Chart Inspector & Evidence Pinning Rail */}
          <ChartInspectorRail
            dataset={activeDataset}
            profile={datasetProfile}
            selectedChart={selectedChart}
            allCharts={charts}
            activeCrossFilter={activeCrossFilter}
            filteredRowCount={crossFilteredRowCount}
            isSavedExhibit={
              Boolean(selectedChart) &&
              savedExhibits.some((e) => e.id === selectedChart?.id)
            }
            onSaveExhibit={handleSaveExhibit}
            onStageReport={(stagedCharts) =>
              reportsCtx?.stageChartsForReport(stagedCharts)
            }
          />
        </div>
      </div>
    </PageContainer>
  );
}
