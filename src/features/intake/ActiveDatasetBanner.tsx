import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Crosshair,
  FileSpreadsheet,
  FileText,
  Info,
  Table2,
  TerminalSquare,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import type {
  DatasetProfileSummary,
  ImportedDataset,
  ProfilingStatus,
} from '@/types';
import { cn, formatBytes, formatCount, formatTimestamp } from '@/utils';

interface ActiveDatasetBannerProps {
  readonly dataset: ImportedDataset;
  readonly profile?: DatasetProfileSummary | null;
  readonly profilingStatus?: ProfilingStatus;
  readonly anomalyCount?: number | null;
  readonly onClearDataset: () => void;
  readonly onRequestReplace: () => void;
  readonly isReplaceOpen?: boolean;
}

const QUICK_LAUNCH_ACTIONS = [
  {
    id: 'explorer',
    label: 'Explore',
    to: '/explorer',
    icon: Table2,
  },
  {
    id: 'analysis',
    label: 'Statistics',
    to: '/analysis',
    icon: Activity,
  },
  {
    id: 'visualizations',
    label: 'Visualize',
    to: '/visualizations',
    icon: BarChart3,
  },
  {
    id: 'investigation',
    label: 'Investigate',
    to: '/investigation',
    icon: Crosshair,
  },
] as const;

/**
 * Forensic command header banner for the active in-memory dataset.
 * Presents clear evidence hierarchy: dataset title, factual provenance metadata,
 * direct quick-launch links into analytical modules, AI/report entry points,
 * explicit local-memory disclosure, and cancelable replace/clear controls.
 */
export function ActiveDatasetBanner({
  dataset,
  profile = null,
  profilingStatus = 'idle',
  anomalyCount = null,
  onClearDataset,
  onRequestReplace,
  isReplaceOpen = false,
}: ActiveDatasetBannerProps) {
  const [confirmingClear, setConfirmingClear] = useState(false);

  const fileTypeLabel = dataset.fileType.toUpperCase();
  const hasAnomalies = anomalyCount !== null && anomalyCount > 0;

  const schemaBreakdown = profile
    ? [
        profile.typeDistribution.numeric > 0
          ? `${formatCount(profile.typeDistribution.numeric)} num`
          : null,
        profile.typeDistribution.categorical > 0
          ? `${formatCount(profile.typeDistribution.categorical)} cat`
          : null,
        profile.typeDistribution.date > 0
          ? `${formatCount(profile.typeDistribution.date)} date`
          : null,
        profile.typeDistribution.boolean > 0
          ? `${formatCount(profile.typeDistribution.boolean)} bool`
          : null,
        profile.typeDistribution.identifier > 0
          ? `${formatCount(profile.typeDistribution.identifier)} id`
          : null,
        profile.typeDistribution.unknown > 0
          ? `${formatCount(profile.typeDistribution.unknown)} other`
          : null,
      ]
        .filter((item): item is string => item !== null)
        .join(' · ')
    : null;

  return (
    <section
      aria-label="Active imported dataset"
      className="dd-surface-elevated relative overflow-hidden"
    >
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-px',
          hasAnomalies
            ? 'bg-[linear-gradient(90deg,var(--dd-accent-amber),rgba(50,197,207,0.28)_48%,transparent_82%)]'
            : 'bg-[linear-gradient(90deg,var(--dd-accent-cyan),rgba(50,197,207,0.22)_45%,transparent_80%)]',
        )}
        aria-hidden="true"
      />

      {/* Band 1: Case & Evidence Identity, Provenance Telemetry & Lifecycle Controls */}
      <div className="flex flex-col gap-3.5 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]"
            aria-hidden="true"
          >
            <FileSpreadsheet className="h-4 w-4" />
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <DossierLabel code="ACTIVE EVIDENCE" label={fileTypeLabel} />
              <StatusIndicator tone="verified" label="Active Dataset" />
              {hasAnomalies && (
                <StatusIndicator
                  tone="warning"
                  label={`${formatCount(anomalyCount)} ${anomalyCount === 1 ? 'anomaly' : 'anomalies'} flagged`}
                />
              )}
              {dataset.warnings.length > 0 && (
                <StatusIndicator
                  tone="warning"
                  label={`${dataset.warnings.length} intake notice${dataset.warnings.length === 1 ? '' : 's'}`}
                />
              )}
              {profilingStatus === 'profiling' && !profile && (
                <StatusIndicator tone="analytical" label="Profiling Schema" />
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2
                title={dataset.fileName}
                className="max-w-full truncate text-[1.2rem] font-semibold tracking-[-0.02em] text-[var(--dd-text-primary)]"
              >
                {dataset.fileName}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[0.7rem] text-[var(--dd-text-muted)] dd-tabular">
                <span className="text-[var(--dd-text-secondary)]">
                  {formatCount(dataset.rowCount)} rows ×{' '}
                  {formatCount(dataset.columnCount)} columns
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {fileTypeLabel} ({formatBytes(dataset.fileSizeBytes)})
                </span>
                {schemaBreakdown && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--dd-accent-cyan)]">
                      {schemaBreakdown}
                    </span>
                  </>
                )}
                {dataset.sheetName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Sheet: {dataset.sheetName}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Imported {formatTimestamp(dataset.importedAt)}</span>
                <span aria-hidden="true" className="hidden xl:inline">
                  ·
                </span>
                <span className="hidden xl:inline">ID: {dataset.id}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRequestReplace}
            aria-expanded={isReplaceOpen}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border px-3 py-1.5 text-[0.78125rem] font-medium transition-colors whitespace-nowrap shrink-0',
              isReplaceOpen
                ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]'
                : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]',
            )}
          >
            <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Load Another File</span>
          </button>

          {!confirmingClear ? (
            <button
              type="button"
              onClick={() => setConfirmingClear(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-anomaly-border)] bg-[var(--dd-status-anomaly-dim)] px-3 py-1.5 text-[0.78125rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:bg-[var(--dd-status-anomaly)]/25 whitespace-nowrap shrink-0"
            >
              <Trash2
                className="h-3.5 w-3.5 shrink-0 text-[var(--dd-status-anomaly)]"
                aria-hidden="true"
              />
              <span>Clear Dataset</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmingClear(false);
                  onClearDataset();
                }}
                className="cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-anomaly-border)] bg-[var(--dd-status-anomaly)] px-3 py-1.5 text-[0.75rem] font-medium text-[var(--dd-text-primary)] whitespace-nowrap shrink-0"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                className="cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1.5 text-[0.75rem] text-[var(--dd-text-secondary)] whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Band 2: Recessed Forensic Command Rail & Local-Memory Boundary */}
      <div className="flex flex-col gap-2.5 border-t border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/80 px-5 py-2.5 xl:flex-row xl:items-center xl:justify-between">
        <div
          aria-label="Quick workspace actions"
          data-testid="active-dataset-quick-actions"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="mr-1 font-mono text-[0.65rem] tracking-[0.08em] text-[var(--dd-text-muted)] uppercase whitespace-nowrap">
            Launch
          </span>
          {QUICK_LAUNCH_ACTIONS.map((action, index) => {
            const Icon = action.icon;
            const isPrimary = index === 0;
            return (
              <Link
                key={action.id}
                to={action.to}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border px-2.5 py-1 text-[0.75rem] font-medium transition-colors whitespace-nowrap shrink-0',
                  isPrimary
                    ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)] hover:bg-[var(--dd-accent-cyan)] hover:text-[var(--dd-text-inverse)]'
                    : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]',
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{action.label}</span>
              </Link>
            );
          })}

          <span
            aria-hidden="true"
            className="mx-1 hidden h-4 w-px bg-[var(--dd-border-subtle)] sm:inline-block"
          />

          <Link
            to="/assistant"
            className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/70 px-2.5 py-1 text-[0.75rem] font-medium text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-accent-cyan)] whitespace-nowrap shrink-0"
          >
            <TerminalSquare
              className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
              aria-hidden="true"
            />
            <span>AI Assistant</span>
          </Link>

          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)]/70 px-2.5 py-1 text-[0.75rem] font-medium text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)] whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Reports &amp; Export</span>
          </Link>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[0.675rem] text-[var(--dd-text-muted)]">
          <Info
            className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
            aria-hidden="true"
          />
          <span>
            Processed locally in browser memory · files never leave your device
          </span>
        </div>
      </div>
    </section>
  );
}
