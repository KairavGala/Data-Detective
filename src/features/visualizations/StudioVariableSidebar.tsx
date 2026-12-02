import {
  Activity,
  AreaChart,
  BarChart3,
  Bookmark,
  BoxSelect,
  Grid,
  LineChart,
  Plus,
  ScatterChart,
  Table2,
} from 'lucide-react';
import { COLUMN_TYPE_META } from '@/features/profiling/TypeDistributionStrip';
import type {
  ChartConfig,
  ChartStudioVariant,
  ChartType,
  DatasetProfileSummary,
  ImportedDataset,
} from '@/types';
import { cn, formatCount } from '@/utils';
import { isChartTypeSupported } from './chartLabels';

interface StudioVariableSidebarProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary;
  readonly savedExhibits: readonly ChartConfig[];
  readonly onQuickCreateFromColumn: (columnId: string) => void;
  readonly onQuickCreateArchetype: (
    type: ChartType,
    variant?: ChartStudioVariant,
  ) => void;
  readonly onSelectSavedExhibit: (chart: ChartConfig) => void;
}

const ARCHETYPES: readonly {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly type: ChartType;
  readonly variant?: ChartStudioVariant;
  readonly icon: typeof BarChart3;
}[] = [
  { id: 'bar', label: 'Bar Chart', subtitle: 'Categorical counts / metrics', type: 'bar', icon: BarChart3 },
  { id: 'histogram', label: 'Histogram', subtitle: 'Numeric distribution', type: 'histogram', icon: Activity },
  { id: 'line', label: 'Line / Time Series', subtitle: 'Ordered & temporal trends', type: 'line', icon: LineChart },
  { id: 'area', label: 'Area Chart', subtitle: 'Filled magnitude series', type: 'line', variant: 'area', icon: AreaChart },
  { id: 'scatter', label: 'Scatter Plot', subtitle: 'Paired correlation points', type: 'scatter', icon: ScatterChart },
  { id: 'boxplot', label: 'Box Plot', subtitle: 'Quartiles & outlier spread', type: 'boxplot', icon: BoxSelect },
  { id: 'heatmap', label: 'Category Heatmap', subtitle: '2D contingency counts', type: 'bar', variant: 'heatmap', icon: Grid },
  { id: 'corr', label: 'Correlation Matrix', subtitle: 'Pearson & Spearman grid', type: 'scatter', variant: 'correlation_matrix', icon: Table2 },
];

/**
 * Left Studio Palette listing active observable variables, forensic chart
 * archetypes, and session-saved chart exhibits.
 */
export function StudioVariableSidebar({
  dataset,
  profile,
  savedExhibits,
  onQuickCreateFromColumn,
  onQuickCreateArchetype,
  onSelectSavedExhibit,
}: StudioVariableSidebarProps) {
  const numericCols = profile.columns.filter((c) => c.detectedType === 'numeric');
  const catCols = profile.columns.filter(
    (c) => c.detectedType === 'categorical' || c.detectedType === 'boolean',
  );

  const isArchetypeEnabled = (arch: (typeof ARCHETYPES)[number]): boolean => {
    if (arch.variant === 'heatmap') return catCols.length >= 2;
    if (arch.variant === 'correlation_matrix') return numericCols.length >= 2;
    return isChartTypeSupported(arch.type, profile);
  };

  return (
    <aside
      aria-label="Visualization studio palette"
      data-testid="studio-variable-sidebar"
      className="dd-surface-primary space-y-5 p-4"
    >
      {/* Dataset Telemetry Header */}
      <div className="space-y-1.5 border-b border-[var(--dd-border-subtle)] pb-3">
        <div className="flex items-center justify-between gap-2 font-mono text-[0.62rem] uppercase tracking-[0.08em]">
          <span className="font-semibold text-[var(--dd-text-primary)]">
            Active Dataset
          </span>
          <span className="rounded-[2px] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] px-1.5 py-0.5 text-[0.58rem] text-[var(--dd-status-verified)]">
            Live Parsed
          </span>
        </div>
        <div className="truncate font-mono text-[0.74rem] text-[var(--dd-accent-cyan)]">
          {dataset.fileName}
        </div>
        <div className="font-mono text-[0.65rem] text-[var(--dd-text-muted)] dd-tabular">
          {formatCount(dataset.rowCount)} rows · {formatCount(dataset.columnCount)} cols
        </div>
      </div>

      {/* Observable Variables */}
      <div className="space-y-2">
        <div className="font-mono text-[0.62rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
          Observable Variables ({formatCount(profile.columns.length)})
        </div>
        <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
          {profile.columns.map((col) => {
            const meta = COLUMN_TYPE_META[col.detectedType];
            const plottable =
              col.detectedType === 'numeric' ||
              col.detectedType === 'categorical' ||
              col.detectedType === 'boolean' ||
              col.detectedType === 'date';
            return (
              <button
                key={col.columnId}
                type="button"
                disabled={!plottable}
                onClick={() => onQuickCreateFromColumn(col.columnId)}
                title={
                  plottable
                    ? `Create visualization using "${col.name}"`
                    : `${col.name} (${meta.label}) cannot be plotted standalone`
                }
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-[var(--dd-radius-xs)] border px-2 py-1.5 text-left font-mono text-[0.7rem] transition-colors',
                  plottable
                    ? 'cursor-pointer border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] text-[var(--dd-text-primary)] hover:border-[var(--dd-accent-cyan-border)]'
                    : 'cursor-not-allowed border-transparent bg-transparent text-[var(--dd-text-muted)] opacity-50',
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: meta.accentVar }}
                  />
                  <span className="truncate">{col.name}</span>
                </span>
                <span className="shrink-0 text-[0.58rem] text-[var(--dd-text-muted)]">
                  {meta.shortCode}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart Archetypes */}
      <div className="space-y-2">
        <div className="font-mono text-[0.62rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
          Chart Archetypes ({formatCount(ARCHETYPES.length)})
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {ARCHETYPES.map((arch) => {
            const Icon = arch.icon;
            const enabled = isArchetypeEnabled(arch);
            return (
              <button
                key={arch.id}
                type="button"
                disabled={!enabled}
                onClick={() => onQuickCreateArchetype(arch.type, arch.variant)}
                data-testid={`studio-archetype-${arch.id}`}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-[var(--dd-radius-xs)] border px-2.5 py-2 text-left transition-colors',
                  enabled
                    ? 'cursor-pointer border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] hover:border-[var(--dd-accent-cyan-border)]'
                    : 'cursor-not-allowed border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/40 opacity-45',
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Icon
                    className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[0.75rem] font-medium text-[var(--dd-text-primary)]">
                      {arch.label}
                    </div>
                    <div className="truncate font-mono text-[0.6rem] text-[var(--dd-text-muted)]">
                      {arch.subtitle}
                    </div>
                  </div>
                </div>
                <Plus className="h-3 w-3 shrink-0 text-[var(--dd-text-muted)]" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Saved Exhibits */}
      <div className="space-y-2 border-t border-[var(--dd-border-subtle)] pt-3">
        <div className="flex items-center justify-between font-mono text-[0.62rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
          <span>Saved Exhibits</span>
          <span>{formatCount(savedExhibits.length)}</span>
        </div>
        {savedExhibits.length === 0 ? (
          <p className="font-mono text-[0.66rem] text-[var(--dd-text-muted)]">
            Save any configured chart from the Inspector or Card menu to keep it in this session ledger.
          </p>
        ) : (
          <div className="space-y-1.5" data-testid="studio-saved-exhibits">
            {savedExhibits.map((exhibit) => (
              <button
                key={exhibit.id}
                type="button"
                onClick={() => onSelectSavedExhibit(exhibit)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1.5 text-left font-mono text-[0.7rem] text-[var(--dd-text-primary)] hover:border-[var(--dd-accent-cyan)]"
              >
                <Bookmark
                  className="h-3 w-3 shrink-0 text-[var(--dd-accent-manila,#d4b996)]"
                  aria-hidden="true"
                />
                <span className="truncate">{exhibit.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
