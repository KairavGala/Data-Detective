import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  RefreshCw,
  Table2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import { prepareChartData } from '@/engine/visualization';
import { getChartTypeMeta } from '@/features/visualizations/chartLabels';
import { BarChartSvg } from '@/features/visualizations/charts/BarChartSvg';
import { BoxPlotSvg } from '@/features/visualizations/charts/BoxPlotSvg';
import { HistogramSvg } from '@/features/visualizations/charts/HistogramSvg';
import { LineChartSvg } from '@/features/visualizations/charts/LineChartSvg';
import { ScatterPlotSvg } from '@/features/visualizations/charts/ScatterPlotSvg';
import type {
  ChartConfig,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  ImportedDataset,
  ProfilingStatus,
  StatisticalAnalysisStatus,
} from '@/types';
import { cn, formatCount, formatPercentage, formatStatNumber } from '@/utils';

interface OverviewChartPanelProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary | null;
  readonly stats: DatasetStatisticalSummary | null;
  readonly recommendedCharts: readonly ChartConfig[];
  readonly profilingStatus: ProfilingStatus;
  readonly statisticsStatus: StatisticalAnalysisStatus;
  readonly statisticsError: string | null;
  readonly onRetryStatistics: () => void;
}

const MAX_OVERVIEW_CHARTS = 4;

/**
 * Interactive primary visualization deck for the Overview Command Center.
 * Renders real schema-validated recommended charts using the existing
 * Visualization Studio engine and SVG chart components, with chart switching,
 * hover tooltips, loading skeletons, error recovery, and honest empty states.
 */
export function OverviewChartPanel({
  dataset,
  profile,
  stats,
  recommendedCharts,
  profilingStatus,
  statisticsStatus,
  statisticsError,
  onRetryStatistics,
}: OverviewChartPanelProps) {
  const selectableCharts = useMemo(
    () => recommendedCharts.slice(0, MAX_OVERVIEW_CHARTS),
    [recommendedCharts],
  );

  const [selectedChartId, setSelectedChartId] = useState<string>('');

  useEffect(() => {
    const first = selectableCharts[0];
    if (!first) {
      setSelectedChartId('');
      return;
    }
    if (!selectableCharts.some((c) => c.id === selectedChartId)) {
      setSelectedChartId(first.id);
    }
  }, [selectableCharts, selectedChartId]);

  const activeChart = useMemo(
    () =>
      selectableCharts.find((c) => c.id === selectedChartId) ??
      selectableCharts[0] ??
      null,
    [selectableCharts, selectedChartId],
  );

  const prepared = useMemo(() => {
    if (!activeChart || !profile || !stats) return null;
    return prepareChartData(dataset, profile, stats, activeChart);
  }, [activeChart, dataset, profile, stats]);

  const isLoading =
    (profilingStatus === 'profiling' || statisticsStatus === 'analyzing') &&
    !prepared;
  const isError =
    (profilingStatus === 'error' || statisticsStatus === 'error') && !prepared;

  const coverageParts: string[] = [];
  if (prepared) {
    coverageParts.push(`${formatCount(prepared.validCount)} valid`);
    if (prepared.missingExcluded > 0) {
      coverageParts.push(
        `${formatCount(prepared.missingExcluded)} missing excluded`,
      );
    }
    if (prepared.invalidExcluded > 0) {
      coverageParts.push(
        `${formatCount(prepared.invalidExcluded)} invalid excluded`,
      );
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
    }
  }

  const activeNumericBaseline = useMemo(() => {
    if (!activeChart || !stats) return null;
    const targetColId =
      activeChart.type === 'scatter' && activeChart.yColumnId
        ? activeChart.yColumnId
        : activeChart.xColumnId;
    return (
      stats.numericColumns.find((col) => col.columnId === targetColId) ?? null
    );
  }, [activeChart, stats]);

  const activeCategoricalBaseline = useMemo(() => {
    if (!activeChart || !stats || activeChart.type !== 'bar') return null;
    return (
      stats.categoricalColumns.find(
        (col) => col.columnId === activeChart.xColumnId,
      ) ?? null
    );
  }, [activeChart, stats]);

  return (
    <section
      aria-labelledby="overview-primary-chart-heading"
      data-testid="overview-primary-chart"
      className="dd-surface-primary relative flex h-full flex-col justify-between overflow-hidden"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_70%)]"
        aria-hidden="true"
      />

      {/* Recessed Panel Header + Interactive Chart Switcher */}
      <div className="space-y-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/75 px-5 py-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <DossierLabel
                code="VISUAL EVIDENCE"
                label={
                  activeChart
                    ? getChartTypeMeta(activeChart.type).shortTag
                    : 'Schema-Validated Charts'
                }
              />
              {activeChart && (
                <span className="font-mono text-[0.65rem] text-[var(--dd-text-muted)] dd-tabular">
                  X: <span className="text-[var(--dd-text-secondary)]">{activeChart.xAxisLabel}</span>
                  {activeChart.yAxisLabel ? (
                    <>
                      {' · '}Y:{' '}
                      <span className="text-[var(--dd-text-secondary)]">
                        {activeChart.yAxisLabel}
                      </span>
                    </>
                  ) : null}
                </span>
              )}
            </div>
            <h3
              id="overview-primary-chart-heading"
              className="truncate text-[1rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)]"
            >
              {activeChart ? activeChart.title : 'Primary Dataset Distribution'}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeChart && (
              <Link
                to={`/explorer?column=${encodeURIComponent(activeChart.xColumnId)}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/70 px-2.5 py-1.5 text-[0.75rem] font-medium text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)] whitespace-nowrap"
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Inspect Column</span>
              </Link>
            )}
            <Link
              to="/visualizations"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.75rem] font-medium text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-accent-cyan)] whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Visualization Studio</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Interactive Chart Selector Tabs */}
        {selectableCharts.length > 1 && (
          <div
            role="tablist"
            aria-label="Recommended dataset charts"
            className="flex flex-wrap items-center gap-1.5"
          >
            {selectableCharts.map((chart, index) => {
              const isSelected = activeChart?.id === chart.id;
              const meta = getChartTypeMeta(chart.type);
              return (
                <button
                  key={chart.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedChartId(chart.id)}
                  className={cn(
                    'inline-flex max-w-[240px] cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border px-2.5 py-1 text-[0.725rem] font-medium transition-colors whitespace-nowrap',
                    isSelected
                      ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)]'
                      : 'border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/70 text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-default)] hover:text-[var(--dd-text-primary)]',
                  )}
                >
                  <span className="shrink-0 font-mono text-[0.6rem] text-[var(--dd-text-muted)] dd-tabular">
                    0{index + 1}
                  </span>
                  <span className="shrink-0 font-mono text-[0.625rem] uppercase text-[var(--dd-accent-cyan)]">
                    {meta.shortTag}
                  </span>
                  <span className="truncate">{chart.xAxisLabel || chart.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Chart Viewport / States */}
      <div className="flex-1 p-4 sm:p-5">
        {isLoading ? (
          <div
            data-testid="overview-chart-loading"
            className="flex min-h-[288px] flex-col justify-between rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/75 p-5"
          >
            <div className="h-4 w-44 rounded-[var(--dd-radius-xs)] bg-[var(--dd-surface-elevated)] dd-anim-data-load" />
            <div className="grid h-44 grid-cols-8 items-end gap-3 px-4">
              {[42, 68, 54, 88, 61, 76, 39, 52].map((heightPct, idx) => (
                <div
                  key={idx}
                  style={{ height: `${heightPct}%` }}
                  className="rounded-t-[2px] bg-[var(--dd-surface-elevated)] dd-anim-data-load"
                />
              ))}
            </div>
            <div className="font-mono text-[0.72rem] text-[var(--dd-text-muted)]">
              Computing schema-validated chart baselines locally…
            </div>
          </div>
        ) : isError ? (
          <div
            role="alert"
            data-testid="overview-chart-error"
            className="flex min-h-[288px] flex-col items-center justify-center gap-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-anomaly-border)] bg-[var(--dd-bg-canvas)]/75 p-6 text-center"
          >
            <AlertCircle
              className="h-5 w-5 text-[var(--dd-status-anomaly)]"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-[0.875rem] font-medium text-[var(--dd-text-primary)]">
                Unable to build statistical visualizations
              </p>
              <p className="max-w-md text-[0.8125rem] text-[var(--dd-text-secondary)]">
                {statisticsError ??
                  'Statistical analysis is required before charts can be prepared.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRetryStatistics}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-3.5 py-2 text-[0.8125rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Analysis</span>
            </button>
          </div>
        ) : !activeChart || !prepared || prepared.status !== 'ready' ? (
          <div
            data-testid="overview-chart-empty"
            className="flex min-h-[288px] flex-col items-center justify-center gap-2.5 rounded-[var(--dd-radius-sm)] border border-dashed border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)]/75 p-6 text-center"
          >
            <BarChart3
              className="h-5 w-5 text-[var(--dd-text-muted)]"
              aria-hidden="true"
            />
            <p className="max-w-md text-[0.8125rem] text-[var(--dd-text-secondary)]">
              {prepared?.emptyReason ??
                'No chartable numeric, categorical, or date columns were detected in this dataset.'}
            </p>
            <Link
              to="/explorer"
              className="font-mono text-[0.75rem] text-[var(--dd-accent-cyan)] hover:underline"
            >
              Inspect raw records in Explorer →
            </Link>
          </div>
        ) : (
          <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/80 p-4">
            {prepared.type === 'bar' ? (
              <BarChartSvg
                data={prepared}
                xAxisLabel={activeChart.xAxisLabel}
                yAxisLabel={activeChart.yAxisLabel}
                showLegend={activeChart.showLegend}
                chartTitle={activeChart.title}
              />
            ) : prepared.type === 'histogram' ? (
              <HistogramSvg
                data={prepared}
                xAxisLabel={activeChart.xAxisLabel}
                yAxisLabel={activeChart.yAxisLabel}
                showLegend={activeChart.showLegend}
                chartTitle={activeChart.title}
              />
            ) : prepared.type === 'line' ? (
              <LineChartSvg
                data={prepared}
                xAxisLabel={activeChart.xAxisLabel}
                yAxisLabel={activeChart.yAxisLabel}
                showLegend={activeChart.showLegend}
                chartTitle={activeChart.title}
              />
            ) : prepared.type === 'scatter' ? (
              <ScatterPlotSvg
                data={prepared}
                xAxisLabel={activeChart.xAxisLabel}
                yAxisLabel={activeChart.yAxisLabel}
                showLegend={activeChart.showLegend}
                chartTitle={activeChart.title}
              />
            ) : (
              <BoxPlotSvg
                data={prepared}
                xAxisLabel={activeChart.xAxisLabel}
                showLegend={activeChart.showLegend}
                chartTitle={activeChart.title}
              />
            )}
          </div>
        )}
      </div>

      {/* Recessed Telemetry, Column Baseline & Provenance Footer */}
      {activeChart && prepared && prepared.status === 'ready' && (
        <div className="border-t border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/65">
          {(activeNumericBaseline || activeCategoricalBaseline) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--dd-border-subtle)] px-5 py-2 font-mono text-[0.6875rem] dd-tabular">
              {activeNumericBaseline && activeNumericBaseline.hasValidData ? (
                <>
                  <span className="text-[var(--dd-accent-cyan)] uppercase">
                    {activeNumericBaseline.name}:
                  </span>
                  <span className="text-[var(--dd-text-muted)]">
                    Min{' '}
                    <span className="text-[var(--dd-text-primary)]">
                      {formatStatNumber(activeNumericBaseline.min)}
                    </span>
                  </span>
                  <span className="text-[var(--dd-text-muted)]">
                    Median{' '}
                    <span className="text-[var(--dd-text-primary)]">
                      {formatStatNumber(activeNumericBaseline.median)}
                    </span>
                  </span>
                  <span className="text-[var(--dd-text-muted)]">
                    Mean{' '}
                    <span className="text-[var(--dd-text-primary)]">
                      {formatStatNumber(activeNumericBaseline.mean)}
                    </span>
                  </span>
                  <span className="text-[var(--dd-text-muted)]">
                    Max{' '}
                    <span className="text-[var(--dd-text-primary)]">
                      {formatStatNumber(activeNumericBaseline.max)}
                    </span>
                  </span>
                  <span className="text-[var(--dd-text-muted)]">
                    IQR{' '}
                    <span className="text-[var(--dd-text-primary)]">
                      {formatStatNumber(activeNumericBaseline.iqr)}
                    </span>
                  </span>
                </>
              ) : activeCategoricalBaseline ? (
                <>
                  <span className="text-[var(--dd-accent-cyan)] uppercase">
                    {activeCategoricalBaseline.name}:
                  </span>
                  <span className="text-[var(--dd-text-muted)]">
                    Distinct{' '}
                    <span className="text-[var(--dd-text-primary)]">
                      {formatCount(activeCategoricalBaseline.distinctCount)}
                    </span>
                  </span>
                  {activeCategoricalBaseline.mostFrequent && (
                    <span className="text-[var(--dd-text-muted)]">
                      Top{' '}
                      <span className="text-[var(--dd-text-primary)]">
                        {activeCategoricalBaseline.mostFrequent.values[0]} (
                        {formatPercentage(
                          activeCategoricalBaseline.mostFrequent.percentage,
                          1,
                        )}
                        )
                      </span>
                    </span>
                  )}
                </>
              ) : null}
            </div>
          )}

          <div className="flex flex-col gap-1 px-5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
              {coverageParts.join(' · ')}
            </div>
            {activeChart.recommendationReason && (
              <p className="truncate text-[0.725rem] text-[var(--dd-text-secondary)] sm:max-w-[58%] sm:text-right">
                {activeChart.recommendationReason}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
