import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_MISSING_VALUE_POLICY } from '@/engine/profiling';
import {
  getEligibleColumnsForChartType,
} from '@/engine/visualization';
import type {
  CategorySortOrder,
  ChartAggregationMode,
  ChartConfig,
  ChartStudioVariant,
  ChartType,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  ImportedDataset,
  MissingValuePolicy,
} from '@/types';
import { cn, formatCount } from '@/utils';
import { BarChartSvg } from './charts/BarChartSvg';
import { BoxPlotSvg } from './charts/BoxPlotSvg';
import { CorrelationMatrixChart } from './charts/CorrelationMatrixChart';
import { HeatmapSvg } from './charts/HeatmapSvg';
import { HistogramSvg } from './charts/HistogramSvg';
import { LineChartSvg } from './charts/LineChartSvg';
import { ScatterPlotSvg } from './charts/ScatterPlotSvg';
import {
  buildDefaultAxesForType,
  CATEGORY_SORT_OPTIONS,
  CHART_TYPE_OPTIONS,
  getChartTypeMeta,
  isChartTypeSupported,
} from './chartLabels';
import {
  filterStudioDataset,
  prepareContingencyHeatmap,
  prepareStudioChartData,
  type StudioCrossFilter,
} from './studioFilters';

interface ChartCardProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary;
  readonly stats: DatasetStatisticalSummary;
  readonly missingValuePolicy?: MissingValuePolicy;
  readonly config: ChartConfig;
  readonly isSelected?: boolean;
  readonly canMoveUp?: boolean;
  readonly canMoveDown?: boolean;
  readonly activeCrossFilter?: StudioCrossFilter | null;
  readonly onSelect?: () => void;
  readonly onMoveUp?: () => void;
  readonly onMoveDown?: () => void;
  readonly onSaveExhibit?: (config: ChartConfig) => void;
  readonly onCrossFilter?: (filter: StudioCrossFilter | null) => void;
  readonly onUpdate: (updated: ChartConfig) => void;
  readonly onRemove: (chartId: string) => void;
}

const MAX_CATEGORY_CHOICES = [5, 10, 15, 20, 30] as const;
const BIN_COUNT_CHOICES = [6, 8, 10, 12, 16, 20, 24] as const;

export function ChartCard({
  dataset,
  profile,
  stats,
  missingValuePolicy = DEFAULT_MISSING_VALUE_POLICY,
  config,
  isSelected = false,
  canMoveUp = false,
  canMoveDown = false,
  activeCrossFilter = null,
  onSelect,
  onMoveUp,
  onMoveDown,
  onSaveExhibit,
  onCrossFilter,
  onUpdate,
  onRemove,
}: ChartCardProps) {
  const [isConfiguring, setIsConfiguring] = useState(false);

  // Source chart keeps its unbrushed domain visible while applying any external cross-filter from siblings + local chart filter
  const externalCrossFilter =
    activeCrossFilter && activeCrossFilter.sourceChartId !== config.id
      ? activeCrossFilter
      : null;

  const filteredSlice = useMemo(
    () =>
      filterStudioDataset(dataset, profile, stats, missingValuePolicy, externalCrossFilter, {
        columnId: config.filterColumnId,
        value: config.filterValue,
      }),
    [
      dataset,
      profile,
      stats,
      missingValuePolicy,
      externalCrossFilter,
      config.filterColumnId,
      config.filterValue,
    ],
  );

  const numericColumns = useMemo(
    () => profile.columns.filter((c) => c.detectedType === 'numeric'),
    [profile.columns],
  );

  const prepared = useMemo(
    () =>
      prepareStudioChartData(
        filteredSlice.dataset,
        filteredSlice.profile,
        filteredSlice.stats,
        config,
        missingValuePolicy,
      ),
    [filteredSlice, config, missingValuePolicy],
  );

  const heatmapData = useMemo(() => {
    if (config.variant !== 'heatmap' || !config.yColumnId) return null;
    return prepareContingencyHeatmap(
      filteredSlice.dataset,
      config.xColumnId,
      config.yColumnId,
      missingValuePolicy,
      Math.min(10, config.maxCategories),
    );
  }, [
    filteredSlice.dataset,
    config.variant,
    config.xColumnId,
    config.yColumnId,
    config.maxCategories,
    missingValuePolicy,
  ]);

  const eligible = useMemo(
    () => getEligibleColumnsForChartType(config.type, profile),
    [config.type, profile],
  );

  const validYColumns = useMemo(
    () => eligible.yColumns.filter((c) => c.columnId !== config.xColumnId),
    [eligible.yColumns, config.xColumnId],
  );

  const meta = getChartTypeMeta(config.type);

  const handleTypeChange = (nextType: ChartType) => {
    if (nextType === config.type) return;
    const defaults = buildDefaultAxesForType(nextType, profile);
    if (!defaults) return;
    onUpdate({
      ...config,
      type: nextType,
      xColumnId: defaults.xColumnId,
      yColumnId: defaults.yColumnId,
      title: defaults.title,
      xAxisLabel: defaults.xAxisLabel,
      yAxisLabel: defaults.yAxisLabel,
      recommendationReason: undefined,
    });
  };

  const handleXColumnChange = (nextXId: string) => {
    const nextXCol = eligible.xColumns.find((c) => c.columnId === nextXId);
    if (!nextXCol) return;

    let nextYId = config.yColumnId;
    let nextYName =
      eligible.yColumns.find((c) => c.columnId === config.yColumnId)?.name ?? '';

    if (eligible.requiresY && (!nextYId || nextYId === nextXId)) {
      const fallbackY = eligible.yColumns.find((c) => c.columnId !== nextXId);
      nextYId = fallbackY?.columnId;
      nextYName = fallbackY?.name ?? '';
    }

    const prevXCol = profile.columns.find((c) => c.columnId === config.xColumnId);
    const shouldSyncXLabel =
      !config.xAxisLabel || config.xAxisLabel === prevXCol?.name;

    const prevYCol = config.yColumnId
      ? profile.columns.find((c) => c.columnId === config.yColumnId)
      : undefined;
    const shouldSyncYLabel =
      eligible.requiresY &&
      nextYId !== config.yColumnId &&
      (!config.yAxisLabel || config.yAxisLabel === prevYCol?.name);

    onUpdate({
      ...config,
      xColumnId: nextXId,
      ...(eligible.requiresY ? { yColumnId: nextYId } : { yColumnId: undefined }),
      xAxisLabel: shouldSyncXLabel ? nextXCol.name : config.xAxisLabel,
      yAxisLabel: shouldSyncYLabel ? nextYName : config.yAxisLabel,
    });
  };

  const handleYColumnChange = (nextYId: string) => {
    const nextYCol = validYColumns.find((c) => c.columnId === nextYId);
    if (!nextYCol) return;
    const prevYCol = config.yColumnId
      ? profile.columns.find((c) => c.columnId === config.yColumnId)
      : undefined;
    const shouldSyncYLabel =
      !config.yAxisLabel || config.yAxisLabel === prevYCol?.name;

    onUpdate({
      ...config,
      yColumnId: nextYId,
      yAxisLabel: shouldSyncYLabel ? nextYCol.name : config.yAxisLabel,
    });
  };

  const coverageParts: string[] = [
    `${formatCount(prepared.validCount)} valid`,
  ];
  if (prepared.missingExcluded > 0) {
    coverageParts.push(`${formatCount(prepared.missingExcluded)} missing excluded`);
  }
  if (prepared.invalidExcluded > 0) {
    coverageParts.push(`${formatCount(prepared.invalidExcluded)} invalid excluded`);
  }
  if (prepared.type === 'bar' && prepared.omittedCategoryCount > 0) {
    coverageParts.push(
      `+${formatCount(prepared.omittedCategoryCount)} categories omitted`,
    );
  }
  if (prepared.type === 'scatter' && prepared.isSampled) {
    coverageParts.push(
      `sampled ${formatCount(prepared.points.length)}/${formatCount(prepared.totalValidPairs)}`,
    );
  }
  if (prepared.type === 'line' && prepared.isDownsampled) {
    coverageParts.push(
      `downsampled ${formatCount(prepared.points.length)}/${formatCount(prepared.originalPointCount)}`,
    );
  } else if (prepared.type === 'line' && prepared.isAggregated) {
    coverageParts.push('mean per X');
  }

  return (
    <article
      data-testid={`chart-card-${config.id}`}
      data-chart-type={config.type}
      onClick={onSelect}
      className={cn(
        'dd-surface-primary flex flex-col justify-between overflow-hidden transition-colors',
        isSelected &&
          'ring-1 ring-[var(--dd-accent-cyan)] border-[var(--dd-accent-cyan-border)]',
      )}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-4 py-3 sm:px-5 sm:py-3.5">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[0.65rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
            <span className="text-[var(--dd-accent-cyan)]">
              {config.variant === 'area'
                ? 'AREA · ORDERED SERIES'
                : config.variant === 'heatmap'
                  ? 'HEATMAP · 2D CONTINGENCY'
                  : config.variant === 'correlation_matrix'
                    ? 'MATRIX · CORRELATION'
                    : meta.shortTag}
            </span>
            {config.recommendationReason && (
              <>
                <span aria-hidden="true">·</span>
                <span>RECOMMENDED</span>
              </>
            )}
            {externalCrossFilter && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--dd-accent-manila,#d4b996)]">
                  FILTERED
                </span>
              </>
            )}
          </div>
          <h3 className="truncate text-[0.9375rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)]">
            {config.title || 'Untitled Chart'}
          </h3>
        </div>

        <div
          className="flex shrink-0 items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {onMoveUp && (
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={onMoveUp}
              aria-label={`Move ${config.title || 'chart'} earlier`}
              title="Move earlier"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-muted)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)] disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {onMoveDown && (
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={onMoveDown}
              aria-label={`Move ${config.title || 'chart'} later`}
              title="Move later"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-muted)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)] disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {onSaveExhibit && (
            <button
              type="button"
              onClick={() => onSaveExhibit(config)}
              aria-label={`Save exhibit ${config.title || 'chart'}`}
              title="Save exhibit"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-muted)] hover:border-[var(--dd-accent-manila,#d4b996)] hover:text-[var(--dd-accent-manila,#d4b996)]"
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsConfiguring((prev) => !prev)}
            aria-expanded={isConfiguring}
            aria-label={`Configure ${config.title || 'chart'}`}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border px-2.5 py-1.5 text-[0.75rem] font-medium transition-colors whitespace-nowrap',
              isConfiguring
                ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)]'
                : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]',
            )}
          >
            {isConfiguring ? (
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isConfiguring ? 'Done' : 'Configure'}</span>
          </button>

          <button
            type="button"
            onClick={() => onRemove(config.id)}
            aria-label={`Remove ${config.title || 'chart'}`}
            className="inline-flex cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] p-1.5 text-[var(--dd-text-muted)] transition-colors hover:border-[var(--dd-status-anomaly-border)] hover:text-[var(--dd-status-anomaly)]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Inline Configuration Drawer */}
      {isConfiguring && (
        <div
          data-testid={`chart-config-panel-${config.id}`}
          className="space-y-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/70 px-5 py-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Chart Type */}
            <label className="space-y-1">
              <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                Chart Type
              </span>
              <select
                aria-label="Chart Type"
                value={config.type}
                onChange={(e) => handleTypeChange(e.target.value as ChartType)}
                className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
              >
                {CHART_TYPE_OPTIONS.map((opt) => {
                  const supported = isChartTypeSupported(opt.value, profile);
                  return (
                    <option
                      key={opt.value}
                      value={opt.value}
                      disabled={!supported}
                    >
                      {opt.label}
                      {!supported ? ' (unavailable)' : ''}
                    </option>
                  );
                })}
              </select>
            </label>

            {/* Chart Title */}
            <label className="space-y-1">
              <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                Chart Title
              </span>
              <input
                type="text"
                aria-label="Chart Title"
                value={config.title}
                onChange={(e) => onUpdate({ ...config, title: e.target.value })}
                placeholder="Enter chart title"
                className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
              />
            </label>

            {/* X-Axis Column */}
            <label className="space-y-1">
              <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                {eligible.requiresY ? 'X-Axis Column' : 'Column'}
              </span>
              <select
                aria-label="X-Axis Column"
                value={config.xColumnId}
                onChange={(e) => handleXColumnChange(e.target.value)}
                className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
              >
                {eligible.xColumns.map((col) => (
                  <option key={col.columnId} value={col.columnId}>
                    {col.name} ({col.detectedType})
                  </option>
                ))}
              </select>
            </label>

            {/* Y-Axis Column (Line & Scatter) */}
            {eligible.requiresY && (
              <label className="space-y-1">
                <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                  Y-Axis Column
                </span>
                <select
                  aria-label="Y-Axis Column"
                  value={config.yColumnId ?? ''}
                  onChange={(e) => handleYColumnChange(e.target.value)}
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                >
                  {validYColumns.map((col) => (
                    <option key={col.columnId} value={col.columnId}>
                      {col.name} ({col.detectedType})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* X-Axis Label */}
            <label className="space-y-1">
              <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                X-Axis Label
              </span>
              <input
                type="text"
                aria-label="X-Axis Label"
                value={config.xAxisLabel}
                onChange={(e) =>
                  onUpdate({ ...config, xAxisLabel: e.target.value })
                }
                placeholder="X-axis label"
                className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
              />
            </label>

            {/* Y-Axis Label (all except box plot) */}
            {config.type !== 'boxplot' && (
              <label className="space-y-1">
                <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                  Y-Axis Label
                </span>
                <input
                  type="text"
                  aria-label="Y-Axis Label"
                  value={config.yAxisLabel}
                  onChange={(e) =>
                    onUpdate({ ...config, yAxisLabel: e.target.value })
                  }
                  placeholder="Y-axis label"
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                />
              </label>
            )}

            {/* Bar-specific controls */}
            {config.type === 'bar' && (
              <>
                <label className="space-y-1">
                  <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                    Category Sort
                  </span>
                  <select
                    aria-label="Category Sort"
                    value={config.categorySort}
                    onChange={(e) =>
                      onUpdate({
                        ...config,
                        categorySort: e.target.value as CategorySortOrder,
                      })
                    }
                    className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                  >
                    {CATEGORY_SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                    Max Categories
                  </span>
                  <select
                    aria-label="Max Categories"
                    value={config.maxCategories}
                    onChange={(e) =>
                      onUpdate({
                        ...config,
                        maxCategories: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                  >
                    {MAX_CATEGORY_CHOICES.map((n) => (
                      <option key={n} value={n}>
                        Top {n}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {/* Histogram-specific bin count */}
            {config.type === 'histogram' && (
              <label className="space-y-1">
                <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                  Histogram Bins
                </span>
                <select
                  aria-label="Histogram Bins"
                  value={config.binCount ?? ''}
                  onChange={(e) =>
                    onUpdate({
                      ...config,
                      binCount:
                        e.target.value === ''
                          ? undefined
                          : Number(e.target.value),
                    })
                  }
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                >
                  <option value="">Auto (Sturges)</option>
                  {BIN_COUNT_CHOICES.map((n) => (
                    <option key={n} value={n}>
                      {n} bins
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Line Area Mode */}
            {config.type === 'line' && (
              <label className="space-y-1">
                <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                  Series Style
                </span>
                <select
                  aria-label="Series Style"
                  value={config.variant ?? 'default'}
                  onChange={(e) =>
                    onUpdate({
                      ...config,
                      variant: e.target.value as ChartStudioVariant,
                    })
                  }
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none"
                >
                  <option value="default">Standard Line</option>
                  <option value="area">Filled Area</option>
                </select>
              </label>
            )}

            {/* Bar Aggregation & Metric */}
            {config.type === 'bar' && numericColumns.length > 0 && (
              <>
                <label className="space-y-1">
                  <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                    Bar Aggregation
                  </span>
                  <select
                    aria-label="Bar Aggregation"
                    value={config.aggregation ?? 'count'}
                    onChange={(e) => {
                      const nextAgg = e.target.value as ChartAggregationMode;
                      const defaultY =
                        nextAgg !== 'count'
                          ? (config.yColumnId ?? numericColumns[0]?.columnId)
                          : undefined;
                      const yName = numericColumns.find(
                        (c) => c.columnId === defaultY,
                      )?.name;
                      onUpdate({
                        ...config,
                        aggregation: nextAgg,
                        yColumnId: defaultY,
                        yAxisLabel:
                          nextAgg === 'count'
                            ? 'Count'
                            : `${nextAgg.toUpperCase()}(${yName ?? 'value'})`,
                      });
                    }}
                    className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none"
                  >
                    <option value="count">Row Count</option>
                    <option value="sum">Sum of Metric</option>
                    <option value="mean">Mean of Metric</option>
                  </select>
                </label>

                {config.aggregation && config.aggregation !== 'count' && (
                  <label className="space-y-1">
                    <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                      Metric Column
                    </span>
                    <select
                      aria-label="Aggregation Metric Column"
                      value={config.yColumnId ?? numericColumns[0]!.columnId}
                      onChange={(e) => {
                        const yName = numericColumns.find(
                          (c) => c.columnId === e.target.value,
                        )?.name;
                        onUpdate({
                          ...config,
                          yColumnId: e.target.value,
                          yAxisLabel: `${(config.aggregation ?? 'sum').toUpperCase()}(${yName ?? ''})`,
                        });
                      }}
                      className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none"
                    >
                      {numericColumns.map((nc) => (
                        <option key={nc.columnId} value={nc.columnId}>
                          {nc.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}

            {/* Per-Chart Filter */}
            <label className="space-y-1">
              <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                Filter Column
              </span>
              <select
                aria-label="Per-Chart Filter Column"
                value={config.filterColumnId ?? ''}
                onChange={(e) =>
                  onUpdate({
                    ...config,
                    filterColumnId: e.target.value || undefined,
                  })
                }
                className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none"
              >
                <option value="">No column filter</option>
                {profile.columns.map((c) => (
                  <option key={c.columnId} value={c.columnId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            {config.filterColumnId && (
              <label className="space-y-1">
                <span className="block font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                  Filter Contains Value
                </span>
                <input
                  type="text"
                  aria-label="Per-Chart Filter Value"
                  value={config.filterValue ?? ''}
                  onChange={(e) =>
                    onUpdate({ ...config, filterValue: e.target.value })
                  }
                  placeholder="Match substring…"
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none"
                />
              </label>
            )}
          </div>

          {/* Show Legend toggle */}
          <div className="flex items-center justify-between border-t border-[var(--dd-border-subtle)] pt-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[0.8125rem] text-[var(--dd-text-secondary)]">
              <input
                type="checkbox"
                checked={config.showLegend}
                onChange={(e) =>
                  onUpdate({ ...config, showLegend: e.target.checked })
                }
                className="h-3.5 w-3.5 accent-[var(--dd-accent-cyan)]"
              />
              <span>Show Legend</span>
            </label>
          </div>
        </div>
      )}

      {/* Chart Plot Surface */}
      <div className="flex-1 p-5" onClick={(e) => e.stopPropagation()}>
        {config.variant === 'correlation_matrix' ? (
          <CorrelationMatrixChart
            dataset={filteredSlice.dataset}
            profile={filteredSlice.profile}
            missingValuePolicy={missingValuePolicy}
          />
        ) : config.variant === 'heatmap' && heatmapData ? (
          <HeatmapSvg
            data={heatmapData}
            selectedCell={
              activeCrossFilter?.sourceChartId === config.id &&
              activeCrossFilter.kind === 'cell' &&
              activeCrossFilter.categoryValue &&
              activeCrossFilter.secondaryCategoryValue
                ? {
                    x: activeCrossFilter.categoryValue,
                    y: activeCrossFilter.secondaryCategoryValue,
                  }
                : null
            }
            onSelectCell={
              onCrossFilter && config.yColumnId
                ? (xVal, yVal) => {
                    const already =
                      activeCrossFilter?.sourceChartId === config.id &&
                      activeCrossFilter.kind === 'cell' &&
                      activeCrossFilter.categoryValue === xVal &&
                      activeCrossFilter.secondaryCategoryValue === yVal;
                    if (already) {
                      onCrossFilter(null);
                      return;
                    }
                    onCrossFilter({
                      sourceChartId: config.id,
                      kind: 'cell',
                      columnId: config.xColumnId,
                      secondaryColumnId: config.yColumnId,
                      categoryValue: xVal,
                      secondaryCategoryValue: yVal,
                      label: `${heatmapData.xColumnName}="${xVal}" AND ${heatmapData.yColumnName}="${yVal}"`,
                    });
                  }
                : undefined
            }
          />
        ) : prepared.status !== 'ready' ? (
          <div
            data-testid={`chart-empty-${config.id}`}
            className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-[var(--dd-radius-sm)] border border-dashed border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)]/60 p-6 text-center"
          >
            <AlertCircle
              className="h-5 w-5 text-[var(--dd-text-muted)]"
              aria-hidden="true"
            />
            <p className="max-w-md text-[0.8125rem] text-[var(--dd-text-secondary)]">
              {prepared.emptyReason ??
                'No valid observations available to render this chart.'}
            </p>
          </div>
        ) : prepared.type === 'bar' ? (
          <BarChartSvg
            data={prepared}
            xAxisLabel={config.xAxisLabel}
            yAxisLabel={config.yAxisLabel}
            showLegend={config.showLegend}
            chartTitle={config.title}
            selectedLabel={
              activeCrossFilter?.sourceChartId === config.id &&
              activeCrossFilter.kind === 'category'
                ? activeCrossFilter.categoryValue ?? null
                : null
            }
            onSelectBar={
              onCrossFilter
                ? (label) => {
                    const already =
                      activeCrossFilter?.sourceChartId === config.id &&
                      activeCrossFilter.categoryValue === label;
                    if (already) {
                      onCrossFilter(null);
                      return;
                    }
                    onCrossFilter({
                      sourceChartId: config.id,
                      kind: 'category',
                      columnId: config.xColumnId,
                      categoryValue: label,
                      label: `${prepared.xColumnName} = "${label}"`,
                    });
                  }
                : undefined
            }
          />
        ) : prepared.type === 'histogram' ? (
          <HistogramSvg
            data={prepared}
            xAxisLabel={config.xAxisLabel}
            yAxisLabel={config.yAxisLabel}
            showLegend={config.showLegend}
            chartTitle={config.title}
            selectedBinLabel={
              activeCrossFilter?.sourceChartId === config.id &&
              activeCrossFilter.kind === 'numeric_range'
                ? activeCrossFilter.label
                : null
            }
            onSelectBin={
              onCrossFilter
                ? (bin) => {
                    const label = `${prepared.xColumnName} in ${bin.label}`;
                    const already =
                      activeCrossFilter?.sourceChartId === config.id &&
                      activeCrossFilter.min === bin.start &&
                      activeCrossFilter.max === bin.end;
                    if (already) {
                      onCrossFilter(null);
                      return;
                    }
                    onCrossFilter({
                      sourceChartId: config.id,
                      kind: 'numeric_range',
                      columnId: config.xColumnId,
                      min: bin.start,
                      max: bin.end,
                      maxInclusive: bin.isLastInclusive,
                      label,
                    });
                  }
                : undefined
            }
          />
        ) : prepared.type === 'line' ? (
          <LineChartSvg
            data={prepared}
            xAxisLabel={config.xAxisLabel}
            yAxisLabel={config.yAxisLabel}
            showLegend={config.showLegend}
            chartTitle={config.title}
            fillArea={config.variant === 'area'}
          />
        ) : prepared.type === 'scatter' ? (
          <ScatterPlotSvg
            data={prepared}
            xAxisLabel={config.xAxisLabel}
            yAxisLabel={config.yAxisLabel}
            showLegend={config.showLegend}
            chartTitle={config.title}
            selectedRowNumber={
              activeCrossFilter?.sourceChartId === config.id &&
              activeCrossFilter.kind === 'row'
                ? activeCrossFilter.rowNumber ?? null
                : null
            }
            onSelectPoint={
              onCrossFilter
                ? (pt) => {
                    const already =
                      activeCrossFilter?.sourceChartId === config.id &&
                      activeCrossFilter.kind === 'row' &&
                      activeCrossFilter.rowNumber === pt.rowNumber;
                    if (already) {
                      onCrossFilter(null);
                      return;
                    }
                    onCrossFilter({
                      sourceChartId: config.id,
                      kind: 'row',
                      columnId: config.xColumnId,
                      rowNumber: pt.rowNumber,
                      label: `Scatter Row #${pt.rowNumber} (${prepared.xColumnName}=${pt.x}, ${prepared.yColumnName ?? 'Y'}=${pt.y})`,
                    });
                  }
                : undefined
            }
          />
        ) : (
          <BoxPlotSvg
            data={prepared}
            xAxisLabel={config.xAxisLabel}
            showLegend={config.showLegend}
            chartTitle={config.title}
          />
        )}
      </div>

      {/* Forensic coverage & data-quality footer */}
      <div className="space-y-1 border-t border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/35 px-5 py-3">
        <div
          className="font-mono dd-tabular text-[0.6875rem] text-[var(--dd-text-muted)]"
          data-testid={`chart-coverage-${config.id}`}
        >
          {coverageParts.join(' · ')}
        </div>
        {config.recommendationReason && (
          <p className="text-[0.75rem] leading-relaxed text-[var(--dd-text-secondary)]">
            {config.recommendationReason}
          </p>
        )}
      </div>
    </article>
  );
}
