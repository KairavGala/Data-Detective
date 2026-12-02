import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Database,
  FileText,
  GitBranch,
  Pin,
  Search,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import { useOptionalInvestigation } from '@/context/InvestigationContext';
import { buildVisualizationEvidenceItem } from '@/engine/cases';
import type {
  ChartConfig,
  DatasetProfileSummary,
  ImportedDataset,
} from '@/types';
import type { StudioCrossFilter } from './studioFilters';

interface ChartInspectorRailProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary;
  readonly selectedChart: ChartConfig | null;
  readonly allCharts: readonly ChartConfig[];
  readonly activeCrossFilter: StudioCrossFilter | null;
  readonly filteredRowCount: number;
  readonly isSavedExhibit: boolean;
  readonly onSaveExhibit: (chart: ChartConfig) => void;
  readonly onStageReport: (charts: readonly ChartConfig[]) => void;
}

/**
 * Right Studio Chart Inspector & Forensic Evidence Integration Rail.
 * Preserves chart config, columns used, filters, aggregation settings, and
 * creation metadata when pinning a chart to an Investigation Room case or Report.
 */
export function ChartInspectorRail({
  dataset,
  profile,
  selectedChart,
  allCharts,
  activeCrossFilter,
  filteredRowCount,
  isSavedExhibit,
  onSaveExhibit,
  onStageReport,
}: ChartInspectorRailProps) {
  const investigationCtx = useOptionalInvestigation();
  const [targetCaseId, setTargetCaseId] = useState<string>('__new__');
  const [pinConfirmation, setPinConfirmation] = useState<{
    readonly caseId: string;
    readonly label: string;
  } | null>(null);

  const activeCases = useMemo(
    () =>
      investigationCtx
        ? investigationCtx.currentDatasetCases.filter((c) => !c.archived)
        : [],
    [investigationCtx],
  );

  useEffect(() => {
    if (activeCases.length > 0 && targetCaseId === '__new__') {
      setTargetCaseId(activeCases[0]!.id);
    } else if (
      targetCaseId !== '__new__' &&
      !activeCases.some((c) => c.id === targetCaseId)
    ) {
      setTargetCaseId(activeCases[0]?.id ?? '__new__');
    }
  }, [activeCases, targetCaseId]);

  useEffect(() => {
    setPinConfirmation(null);
  }, [selectedChart?.id]);

  const explorerLink = useMemo(() => {
    if (!selectedChart) return '/explorer';
    const params = new URLSearchParams();
    params.set('column', selectedChart.xColumnId);
    if (activeCrossFilter?.kind === 'row' && activeCrossFilter.rowNumber) {
      params.set('row', String(activeCrossFilter.rowNumber));
    }
    return `/explorer?${params.toString()}`;
  }, [selectedChart, activeCrossFilter]);

  if (!selectedChart) {
    return (
      <aside
        aria-label="Chart inspector"
        data-testid="studio-chart-inspector"
        className="dd-surface-elevated p-4 font-mono text-[0.74rem] text-[var(--dd-text-muted)]"
      >
        Select any chart card on the canvas to inspect encoding, filters, and pin it as forensic evidence.
      </aside>
    );
  }

  const xCol = profile.columns.find((c) => c.columnId === selectedChart.xColumnId);
  const yCol = selectedChart.yColumnId
    ? profile.columns.find((c) => c.columnId === selectedChart.yColumnId)
    : undefined;

  const variantLabel =
    selectedChart.variant && selectedChart.variant !== 'default'
      ? `${selectedChart.type} (${selectedChart.variant})`
      : selectedChart.type;

  const handlePinToInvestigationRoom = () => {
    if (!investigationCtx) return;

    const filterParts: string[] = [];
    if (selectedChart.filterColumnId && selectedChart.filterValue) {
      const fCol = profile.columns.find(
        (c) => c.columnId === selectedChart.filterColumnId,
      );
      filterParts.push(
        `Filter: ${fCol?.name ?? selectedChart.filterColumnId}="${selectedChart.filterValue}"`,
      );
    }
    if (activeCrossFilter) {
      filterParts.push(`Brush: ${activeCrossFilter.label}`);
    }

    const metaParts = [
      `Type: ${variantLabel}`,
      `X: ${xCol?.name ?? selectedChart.xColumnId}`,
      ...(yCol ? [`Y: ${yCol.name}`] : []),
      ...(selectedChart.aggregation
        ? [`Agg: ${selectedChart.aggregation}`]
        : []),
      ...filterParts,
      `Dataset: ${dataset.fileName} (${filteredRowCount}/${dataset.rowCount} rows)`,
    ];

    const evidence = buildVisualizationEvidenceItem(
      {
        chartType: selectedChart.type,
        xColumnId: selectedChart.xColumnId,
        ...(selectedChart.yColumnId
          ? { yColumnId: selectedChart.yColumnId }
          : {}),
        title: selectedChart.title,
      },
      metaParts.join(' · '),
    );

    if (targetCaseId === '__new__' || activeCases.length === 0) {
      const created = investigationCtx.createCase({
        title: `Visual Exhibit · ${selectedChart.title}`,
        description: `Pinned from Visualization Studio (${metaParts.join(' · ')}).`,
        priority: 'medium',
        initialEvidence: [evidence],
      });
      if (created) {
        setTargetCaseId(created.caseItem.id);
        setPinConfirmation({
          caseId: created.caseItem.id,
          label: `Pinned exhibit to ${created.caseItem.id}`,
        });
      }
      return;
    }

    const ok = investigationCtx.addEvidence(targetCaseId, evidence);
    setPinConfirmation({
      caseId: targetCaseId,
      label: ok
        ? `Pinned exhibit to ${targetCaseId}`
        : `Exhibit already linked in ${targetCaseId}`,
    });
  };

  return (
    <aside
      aria-label="Chart inspector"
      data-testid="studio-chart-inspector"
      className="dd-surface-elevated space-y-4 p-4"
    >
      <div className="space-y-1.5 border-b border-[var(--dd-border-subtle)] pb-3">
        <DossierLabel code="CHART INSPECTOR" label="Exhibit Encoding" />
        <h3 className="text-[0.95rem] font-semibold text-[var(--dd-text-primary)]">
          {selectedChart.title}
        </h3>
        <div className="flex items-center gap-1.5 font-mono text-[0.65rem] text-[var(--dd-text-muted)]">
          <Database className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{dataset.fileName}</span>
        </div>
      </div>

      {/* Data Channel Encoding */}
      <dl className="space-y-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-3 font-mono text-[0.71rem]">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--dd-text-muted)] uppercase">Archetype</dt>
          <dd className="font-semibold text-[var(--dd-accent-cyan)] uppercase">
            {variantLabel}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--dd-text-muted)] uppercase">X-Axis</dt>
          <dd className="truncate text-[var(--dd-text-primary)]">
            {xCol?.name ?? selectedChart.xColumnId}
          </dd>
        </div>
        {yCol && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--dd-text-muted)] uppercase">Y-Axis</dt>
            <dd className="truncate text-[var(--dd-text-primary)]">{yCol.name}</dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--dd-text-muted)] uppercase">Aggregation</dt>
          <dd className="text-[var(--dd-text-secondary)] uppercase">
            {selectedChart.aggregation ?? 'count / raw'}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--dd-text-muted)] uppercase">Scope Rows</dt>
          <dd className="text-[var(--dd-text-secondary)] dd-tabular">
            {filteredRowCount} / {dataset.rowCount}
          </dd>
        </div>
        {selectedChart.createdAt && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--dd-text-muted)] uppercase">Created</dt>
            <dd className="text-[var(--dd-text-muted)]">
              {new Date(selectedChart.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </dd>
          </div>
        )}
      </dl>

      {/* Save Exhibit Toggle */}
      <button
        type="button"
        onClick={() => onSaveExhibit(selectedChart)}
        data-testid="studio-save-exhibit-btn"
        className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-3 py-1.5 font-mono text-[0.72rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-manila,#d4b996)]"
      >
        <Bookmark
          className="h-3.5 w-3.5 text-[var(--dd-accent-manila,#d4b996)]"
          aria-hidden="true"
        />
        <span>{isSavedExhibit ? 'Update Saved Exhibit' : 'Save Visualization'}</span>
      </button>

      {/* Investigation Pinning */}
      {investigationCtx && (
        <div className="space-y-2 border-t border-[var(--dd-border-subtle)] pt-3">
          <label
            htmlFor="studio-pin-case-select"
            className="block font-mono text-[0.62rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase"
          >
            Investigation Evidence Integration
          </label>
          <select
            id="studio-pin-case-select"
            value={targetCaseId}
            onChange={(e) => setTargetCaseId(e.target.value)}
            className="w-full rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.72rem] text-[var(--dd-text-primary)]"
          >
            {activeCases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} · {c.title}
              </option>
            ))}
            <option value="__new__">+ New Case from Exhibit</option>
          </select>

          <button
            type="button"
            onClick={handlePinToInvestigationRoom}
            data-testid="studio-pin-to-wall-btn"
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3 py-2 font-mono text-[0.74rem] font-semibold text-[#0c0e12] transition-opacity hover:opacity-90"
          >
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pin to Investigation Room</span>
          </button>

          {pinConfirmation && (
            <div
              data-testid="studio-pin-confirmation"
              className="flex items-center justify-between gap-2 rounded-[var(--dd-radius-xs)] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] px-2.5 py-1.5 font-mono text-[0.68rem] text-[var(--dd-status-verified)]"
            >
              <span className="inline-flex items-center gap-1">
                <Check className="h-3 w-3" aria-hidden="true" />
                {pinConfirmation.label}
              </span>
              <Link
                to={`/investigation?case=${encodeURIComponent(pinConfirmation.caseId)}`}
                className="underline"
              >
                Open Wall
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Cross-Module Actions */}
      <div className="space-y-1.5 border-t border-[var(--dd-border-subtle)] pt-3 font-mono text-[0.7rem]">
        <Link
          to={
            pinConfirmation
              ? `/investigation?case=${encodeURIComponent(pinConfirmation.caseId)}`
              : targetCaseId !== '__new__'
                ? `/investigation?case=${encodeURIComponent(targetCaseId)}`
                : '/investigation'
          }
          className="flex items-center justify-between rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
            Link with Evidence Item
          </span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>

        <Link
          to={explorerLink}
          className="flex items-center justify-between rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Search className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
            Open Underlying Records
          </span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>

        <Link
          to="/reports?source=dataset&type=dataset_analysis&charts=studio"
          state={{
            studioChartHandoff: {
              datasetId: dataset.id,
              profiledAt: profile.profiledAt,
              charts: allCharts.map((c) => ({ ...c })),
              stagedAt: Date.now(),
            },
          }}
          onClick={() => onStageReport([selectedChart])}
          className="flex items-center justify-between rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
            Attach Exhibit to Report
          </span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
