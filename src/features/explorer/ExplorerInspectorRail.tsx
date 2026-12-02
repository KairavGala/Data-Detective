import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart2,
  BookmarkPlus,
  Check,
  Database,
  FileSearch,
  Filter,
  GitBranch,
  Link2,
  ShieldAlert,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import { useOptionalInvestigation } from '@/context/InvestigationContext';
import {
  buildColumnEvidenceItem,
  buildRecordExcerptEvidenceItem,
} from '@/engine/cases';
import {
  extractColumnCategoryOptions,
  type ExplorerColumnDescriptor,
  type ExplorerRowAnomalySummary,
} from '@/engine/explorer';
import { classifyMissingValue, compileMissingPolicy } from '@/engine/profiling';
import { prepareChartData } from '@/engine/visualization';
import { SEVERITY_META } from '@/features/investigation/investigationLabels';
import { COLUMN_TYPE_META } from '@/features/profiling/TypeDistributionStrip';
import type {
  DatasetInsight,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  ImportedDataset,
  MissingValuePolicy,
} from '@/types';
import { cn, formatCellValue, formatCount, formatStatNumber } from '@/utils';

export type ExplorerInspectorTab = 'record' | 'column';

interface ExplorerInspectorRailProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary | null;
  readonly stats: DatasetStatisticalSummary | null;
  readonly missingValuePolicy: MissingValuePolicy;
  readonly columns: readonly ExplorerColumnDescriptor[];
  readonly insights: readonly DatasetInsight[];
  readonly selectedRowIndex: number | null;
  readonly selectedRowFlags?: ExplorerRowAnomalySummary;
  readonly inspectedColumnId: string | null;
  readonly activeTab: ExplorerInspectorTab;
  readonly onChangeTab: (tab: ExplorerInspectorTab) => void;
  readonly onSelectColumnForInspection: (columnId: string) => void;
  readonly onFilterColumn: (columnId: string) => void;
}

/**
 * Forensic Record & Column Intelligence Rail for Dataset Explorer (`/explorer`).
 * Reads strictly actual dataset rows, M03 profile telemetry, M04 statistics,
 * M07 findings, and M09 in-memory investigation cases.
 */
export function ExplorerInspectorRail({
  dataset,
  profile,
  stats,
  missingValuePolicy,
  columns,
  insights,
  selectedRowIndex,
  selectedRowFlags,
  inspectedColumnId,
  activeTab,
  onChangeTab,
  onSelectColumnForInspection,
  onFilterColumn,
}: ExplorerInspectorRailProps) {
  const investigationCtx = useOptionalInvestigation();
  const [targetCaseId, setTargetCaseId] = useState<string>('__new__');
  const [attachConfirmation, setAttachConfirmation] = useState<{
    readonly caseId: string;
    readonly caseTitle: string;
    readonly label: string;
  } | null>(null);

  const activeCases = useMemo(() => {
    if (!investigationCtx) return [];
    return investigationCtx.currentDatasetCases.filter((c) => !c.archived);
  }, [investigationCtx]);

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
    setAttachConfirmation(null);
  }, [selectedRowIndex, inspectedColumnId, activeTab]);

  const compiledMissing = useMemo(
    () => compileMissingPolicy(missingValuePolicy),
    [missingValuePolicy],
  );

  // Determine the record's primary display identifier if an identifier column exists
  const effectiveRowIndex =
    selectedRowIndex !== null &&
    selectedRowIndex >= 0 &&
    selectedRowIndex < dataset.rows.length
      ? selectedRowIndex
      : dataset.rows.length > 0
        ? 0
        : null;

  const identifierColumn = useMemo(
    () =>
      columns.find((d) => d.detectedType === 'identifier') ?? columns[0] ?? null,
    [columns],
  );

  const activeRow =
    effectiveRowIndex !== null ? dataset.rows[effectiveRowIndex] : undefined;

  const rowDisplayId = useMemo(() => {
    if (effectiveRowIndex === null || !activeRow || !identifierColumn) {
      return null;
    }
    const raw =
      identifierColumn.column.index < activeRow.length
        ? activeRow[identifierColumn.column.index]
        : undefined;
    if (classifyMissingValue(raw, compiledMissing).kind !== 'present') {
      return `Row #${effectiveRowIndex + 1}`;
    }
    return formatCellValue(raw).trim() || `Row #${effectiveRowIndex + 1}`;
  }, [effectiveRowIndex, activeRow, identifierColumn, compiledMissing]);

  const rowFlagByColumnId = useMemo(() => {
    const map = new Map<string, (typeof selectedRowFlags extends undefined ? never : NonNullable<typeof selectedRowFlags>['flags'][number])>();
    if (!selectedRowFlags) return map;
    for (const f of selectedRowFlags.flags) {
      map.set(f.columnId, f);
    }
    return map;
  }, [selectedRowFlags]);

  const rowInsights = useMemo(() => {
    if (effectiveRowIndex === null) return [];
    const ids = new Set(selectedRowFlags?.findingIds ?? []);
    if (ids.size === 0) return [];
    return insights.filter((ins) => ids.has(ins.id));
  }, [effectiveRowIndex, selectedRowFlags, insights]);

  // Existing investigation references + connected relationships for this record
  const existingRecordLinks = useMemo(() => {
    if (effectiveRowIndex === null || !investigationCtx) return [];
    const rowNumber = effectiveRowIndex + 1;
    const rowPrefix = `row:${rowNumber}:`;
    const findingIdSet = new Set(selectedRowFlags?.findingIds ?? []);

    const matches: {
      readonly caseId: string;
      readonly caseTitle: string;
      readonly evidenceTitle: string;
      readonly relationCount: number;
    }[] = [];

    for (const c of investigationCtx.currentDatasetCases) {
      for (const ev of c.evidence) {
        const directRowMatch =
          ev.sourceRef.startsWith(rowPrefix) ||
          ev.excerptRows?.some((er) => er.rowNumber === rowNumber);
        const relatedFindingMatch =
          ev.findingId !== undefined && findingIdSet.has(ev.findingId);
        if (directRowMatch || relatedFindingMatch) {
          const relationCount = (c.relationships ?? []).filter(
            (r) => r.sourceId === ev.id || r.targetId === ev.id,
          ).length;
          matches.push({
            caseId: c.id,
            caseTitle: c.title,
            evidenceTitle: ev.title,
            relationCount,
          });
        }
      }
    }
    return matches;
  }, [effectiveRowIndex, investigationCtx, selectedRowFlags]);

  // Column Intelligence computations
  const activeColDescriptor =
    columns.find((d) => d.column.id === inspectedColumnId) ?? columns[0] ?? null;

  const colProfile = useMemo(() => {
    if (!profile || !activeColDescriptor) return null;
    return (
      profile.columns.find((c) => c.columnId === activeColDescriptor.column.id) ??
      null
    );
  }, [profile, activeColDescriptor]);

  const colNumericStats = useMemo(() => {
    if (!stats || !activeColDescriptor) return null;
    return (
      stats.numericColumns.find(
        (c) => c.columnId === activeColDescriptor.column.id,
      ) ?? null
    );
  }, [stats, activeColDescriptor]);

  const colCategoricalStats = useMemo(() => {
    if (!stats || !activeColDescriptor) return null;
    return (
      stats.categoricalColumns.find(
        (c) => c.columnId === activeColDescriptor.column.id,
      ) ?? null
    );
  }, [stats, activeColDescriptor]);

  const colHistogram = useMemo(() => {
    if (
      !profile ||
      !stats ||
      !activeColDescriptor ||
      activeColDescriptor.detectedType !== 'numeric'
    ) {
      return null;
    }
    const prepared = prepareChartData(dataset, profile, stats, {
      id: '__col_intel_hist__',
      type: 'histogram',
      title: activeColDescriptor.column.name,
      xColumnId: activeColDescriptor.column.id,
      xAxisLabel: activeColDescriptor.column.name,
      yAxisLabel: 'Count',
      categorySort: 'freq_desc',
      maxCategories: 10,
      binCount: 8,
      showLegend: false,
    });
    return prepared.type === 'histogram' && prepared.status === 'ready'
      ? prepared
      : null;
  }, [dataset, profile, stats, activeColDescriptor]);

  const colTopCategories = useMemo(() => {
    if (
      !activeColDescriptor ||
      activeColDescriptor.detectedType === 'numeric'
    ) {
      return null;
    }
    return extractColumnCategoryOptions(
      dataset,
      activeColDescriptor.column.id,
      stats,
      missingValuePolicy,
      8,
    );
  }, [dataset, activeColDescriptor, stats, missingValuePolicy]);

  const colRelatedInsights = useMemo(() => {
    if (!activeColDescriptor) return [];
    const colId = activeColDescriptor.column.id;
    return insights.filter((ins) => ins.affectedColumnIds.includes(colId));
  }, [insights, activeColDescriptor]);

  const handleAttachRecordToCase = () => {
    if (
      !investigationCtx ||
      effectiveRowIndex === null ||
      !activeRow ||
      !profile
    ) {
      return;
    }

    const rowNumber = effectiveRowIndex + 1;
    // Choose the most relevant column for the excerpt: flagged column first, else identifier/first column
    const flaggedColId = selectedRowFlags?.flags[0]?.columnId;
    const anchorColId =
      flaggedColId ?? identifierColumn?.column.id ?? dataset.columns[0]?.id;
    const colProf =
      profile.columns.find((c) => c.columnId === anchorColId) ??
      profile.columns[0];
    if (!colProf) return;

    const anchorIdx = colProf.index;
    const rawAnchor =
      anchorIdx < activeRow.length ? formatCellValue(activeRow[anchorIdx]) : 'n/a';
    const flagReason = selectedRowFlags?.flags[0]?.reason;
    const summary = flagReason
      ? `${colProf.name}=${rawAnchor} (${flagReason})`
      : `${colProf.name}=${rawAnchor} · ${dataset.columns.length} fields inspected from ${dataset.fileName}`;

    const item = buildRecordExcerptEvidenceItem(rowNumber, colProf, summary);

    if (targetCaseId === '__new__' || activeCases.length === 0) {
      const created = investigationCtx.createCase({
        title: flagReason
          ? `Anomaly Triage · Row #${rowNumber} (${colProf.name})`
          : `Record Review · Row #${rowNumber}`,
        description: `Record-level forensic review from Dataset Explorer (${dataset.fileName}, Row #${rowNumber}).`,
        priority:
          selectedRowFlags?.highestSeverity === 'critical' ||
          selectedRowFlags?.highestSeverity === 'high'
            ? 'high'
            : 'medium',
        initialFindings: rowInsights.slice(0, 2),
        initialEvidence: [item],
      });
      if (created) {
        setTargetCaseId(created.caseItem.id);
        setAttachConfirmation({
          caseId: created.caseItem.id,
          caseTitle: created.caseItem.title,
          label: `Added Row #${rowNumber} to ${created.caseItem.id}`,
        });
      }
      return;
    }

    const added = investigationCtx.addEvidence(targetCaseId, item);
    const chosen = activeCases.find((c) => c.id === targetCaseId);
    if (added && chosen) {
      setAttachConfirmation({
        caseId: chosen.id,
        caseTitle: chosen.title,
        label: `Added Row #${rowNumber} to ${chosen.id}`,
      });
    } else if (chosen) {
      setAttachConfirmation({
        caseId: chosen.id,
        caseTitle: chosen.title,
        label: `Row #${rowNumber} is already linked to ${chosen.id}`,
      });
    }
  };

  const handleAttachColumnToCase = () => {
    if (!investigationCtx || !colProfile) return;
    const item = buildColumnEvidenceItem(colProfile);
    if (targetCaseId === '__new__' || activeCases.length === 0) {
      const created = investigationCtx.createCase({
        title: `Column Audit · ${colProfile.name}`,
        description: `Column profiling and anomaly investigation initiated from Dataset Explorer (${dataset.fileName}).`,
        priority: colRelatedInsights.length > 0 ? 'high' : 'medium',
        initialFindings: colRelatedInsights.slice(0, 2),
        initialEvidence: [item],
      });
      if (created) {
        setTargetCaseId(created.caseItem.id);
        setAttachConfirmation({
          caseId: created.caseItem.id,
          caseTitle: created.caseItem.title,
          label: `Attached "${colProfile.name}" to ${created.caseItem.id}`,
        });
      }
      return;
    }
    const added = investigationCtx.addEvidence(targetCaseId, item);
    const chosen = activeCases.find((c) => c.id === targetCaseId);
    if (chosen) {
      setAttachConfirmation({
        caseId: chosen.id,
        caseTitle: chosen.title,
        label: added
          ? `Attached "${colProfile.name}" to ${chosen.id}`
          : `"${colProfile.name}" is already attached to ${chosen.id}`,
      });
    }
  };

  const severityMeta = selectedRowFlags
    ? SEVERITY_META[selectedRowFlags.highestSeverity]
    : null;

  return (
    <aside
      aria-label="Forensic record and column inspector"
      data-testid="explorer-inspector-rail"
      className="dd-surface-primary flex flex-col overflow-hidden"
    >
      {/* Top tab switchers: Record vs Column */}
      <div
        role="tablist"
        aria-label="Explorer inspector view"
        className="grid grid-cols-2 border-b border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'record'}
          onClick={() => onChangeTab('record')}
          data-testid="explorer-tab-record"
          className={cn(
            'flex cursor-pointer items-center justify-center gap-1.5 border-r border-[var(--dd-border-subtle)] px-3 py-2.5 font-mono text-[0.72rem] transition-colors dd-tabular',
            activeTab === 'record'
              ? 'border-b-2 border-b-[var(--dd-accent-cyan)] bg-[var(--dd-surface-elevated)] font-semibold text-[var(--dd-accent-cyan)]'
              : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
          )}
        >
          <FileSearch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            Record: {effectiveRowIndex !== null ? `#${formatCount(effectiveRowIndex + 1)}` : 'None'}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'column'}
          onClick={() => onChangeTab('column')}
          data-testid="explorer-tab-column"
          className={cn(
            'flex cursor-pointer items-center justify-center gap-1.5 px-3 py-2.5 font-mono text-[0.72rem] transition-colors',
            activeTab === 'column'
              ? 'border-b-2 border-b-[var(--dd-accent-cyan)] bg-[var(--dd-surface-elevated)] font-semibold text-[var(--dd-accent-cyan)]'
              : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
          )}
        >
          <BarChart2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            Col: {activeColDescriptor ? activeColDescriptor.column.name : 'None'}
          </span>
        </button>
      </div>

      {activeTab === 'record' ? (
        <div
          className="space-y-4 p-4"
          data-testid="explorer-record-inspector"
        >
          {effectiveRowIndex === null || !activeRow ? (
            <p className="py-6 text-center font-mono text-[0.75rem] text-[var(--dd-text-muted)]">
              No records available to inspect in this dataset.
            </p>
          ) : (
            <>
              {/* Record Dossier Identity */}
              <div className="space-y-2 border-b border-[var(--dd-border-subtle)] pb-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <DossierLabel code="RECORD" label="Dossier Artifact" />
                  {severityMeta ? (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-[2px] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-1.5 py-0.5 font-mono text-[0.62rem] font-semibold uppercase',
                        severityMeta.textClass,
                      )}
                    >
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      {severityMeta.label} Flag
                    </span>
                  ) : (
                    <span className="rounded-[2px] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-1.5 py-0.5 font-mono text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                      No Flags
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="truncate text-[1.0625rem] font-semibold text-[var(--dd-text-primary)]">
                    {rowDisplayId ?? `Row #${formatCount(effectiveRowIndex + 1)}`}
                  </h2>
                  <span className="shrink-0 font-mono text-[0.72rem] font-semibold text-[var(--dd-accent-cyan)] dd-tabular">
                    ROW #{formatCount(effectiveRowIndex + 1)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[0.66rem] text-[var(--dd-text-muted)] dd-tabular">
                  <Database className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{dataset.fileName}</span>
                  <span>·</span>
                  <span>Index {effectiveRowIndex}</span>
                  <span>·</span>
                  <span>In-memory</span>
                </div>
              </div>

              {/* Anomaly Vectors on this Row */}
              {selectedRowFlags && selectedRowFlags.flags.length > 0 && (
                <div
                  data-testid="record-inspector-anomalies"
                  className="space-y-2"
                >
                  <div className="font-mono text-[0.65rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                    Detected Anomalies ({formatCount(selectedRowFlags.flags.length)})
                  </div>
                  <div className="space-y-1.5">
                    {selectedRowFlags.flags.map((flag) => (
                      <div
                        key={`${flag.columnId}-${flag.kind}`}
                        className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-anomaly-border)]/70 bg-[var(--dd-status-anomaly-dim)]/55 p-2.5 text-[0.74rem]"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[0.68rem]">
                          <span className="font-semibold text-[var(--dd-text-primary)]">
                            {flag.columnName}
                          </span>
                          <span className="text-[var(--dd-status-anomaly)] uppercase">
                            {flag.kind === 'invalid_numeric'
                              ? 'Type Violation'
                              : 'Statistical Outlier'}
                          </span>
                        </div>
                        <p className="mt-1 text-[0.73rem] leading-snug text-[var(--dd-text-secondary)]">
                          {flag.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Case Links / Relationships */}
              {existingRecordLinks.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-mono text-[0.65rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                    Linked Investigation Evidence ({formatCount(existingRecordLinks.length)})
                  </div>
                  <div className="space-y-1.5">
                    {existingRecordLinks.map((lnk, idx) => (
                      <Link
                        key={`${lnk.caseId}-${idx}`}
                        to={`/investigation?case=${encodeURIComponent(lnk.caseId)}`}
                        className="flex items-center justify-between gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)]/60 bg-[var(--dd-accent-cyan-dim)]/45 px-2.5 py-1.5 font-mono text-[0.69rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan)]"
                      >
                        <span className="min-w-0 truncate">
                          <strong className="text-[var(--dd-accent-cyan)]">
                            {lnk.caseId}
                          </strong>{' '}
                          · {lnk.evidenceTitle}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-[0.64rem] text-[var(--dd-text-muted)]">
                          <GitBranch className="h-3 w-3" aria-hidden="true" />
                          {lnk.relationCount}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Add Record Excerpt to Investigation Case */}
              {investigationCtx && (
                <div className="space-y-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] p-3">
                  <label
                    htmlFor="explorer-attach-case-select"
                    className="block font-mono text-[0.64rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase"
                  >
                    Attach Record To Investigation
                  </label>
                  <div className="flex flex-col gap-2">
                    <select
                      id="explorer-attach-case-select"
                      value={targetCaseId}
                      onChange={(e) => setTargetCaseId(e.target.value)}
                      className="w-full rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.72rem] text-[var(--dd-text-primary)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
                    >
                      {activeCases.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} · {c.title}
                        </option>
                      ))}
                      <option value="__new__">+ New Case from Row #{effectiveRowIndex + 1}</option>
                    </select>

                    <button
                      type="button"
                      onClick={handleAttachRecordToCase}
                      data-testid="explorer-add-record-to-case"
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3 py-1.5 font-mono text-[0.74rem] font-semibold text-[#0c0e12] transition-opacity hover:opacity-90"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add to Investigation</span>
                    </button>

                    {attachConfirmation && (
                      <div
                        data-testid="explorer-attach-confirmation"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--dd-radius-xs)] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] px-2.5 py-1.5 font-mono text-[0.68rem] text-[var(--dd-status-verified)]"
                      >
                        <span className="inline-flex items-center gap-1">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          {attachConfirmation.label}
                        </span>
                        <Link
                          to={`/investigation?case=${encodeURIComponent(attachConfirmation.caseId)}`}
                          className="inline-flex items-center gap-0.5 underline hover:text-[var(--dd-text-primary)]"
                        >
                          Wall <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Complete Actual Field Values Table */}
              <div className="space-y-1.5">
                <div className="font-mono text-[0.65rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                  Field Values ({formatCount(columns.length)})
                </div>
                <div className="max-h-[300px] divide-y divide-[var(--dd-border-subtle)] overflow-y-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)]">
                  {columns.map((desc) => {
                    const col = desc.column;
                    const rawVal =
                      col.index < activeRow.length ? activeRow[col.index] : undefined;
                    const miss = classifyMissingValue(rawVal, compiledMissing);
                    const formatted = formatCellValue(rawVal);
                    const cellFlag = rowFlagByColumnId.get(col.id);
                    const typeMeta = COLUMN_TYPE_META[desc.detectedType];

                    return (
                      <div
                        key={col.id}
                        className={cn(
                          'flex items-start justify-between gap-3 px-2.5 py-2 font-mono text-[0.72rem]',
                          cellFlag && 'bg-[var(--dd-status-anomaly-dim)]/35',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectColumnForInspection(col.id);
                            onChangeTab('column');
                          }}
                          title={`Inspect column ${col.name}`}
                          className="min-w-0 cursor-pointer text-left hover:text-[var(--dd-accent-cyan)]"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-medium text-[var(--dd-text-secondary)]">
                              {col.name}
                            </span>
                            <span className="text-[0.6rem] text-[var(--dd-text-muted)]">
                              {typeMeta.shortCode}
                            </span>
                          </div>
                        </button>

                        <div className="max-w-[55%] text-right">
                          {miss.kind === 'structural' ? (
                            <span className="italic text-[var(--dd-text-muted)]/60">
                              null
                            </span>
                          ) : miss.kind === 'marker' ? (
                            <span className="text-[var(--dd-status-warning)]">
                              {formatted}
                            </span>
                          ) : (
                            <span
                              className={cn(
                                'break-all',
                                cellFlag
                                  ? 'font-semibold text-[var(--dd-status-anomaly)]'
                                  : 'text-[var(--dd-text-primary)]',
                              )}
                            >
                              {formatted}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div
          className="space-y-4 p-4"
          data-testid="explorer-column-inspector"
        >
          {!activeColDescriptor ? (
            <p className="py-6 text-center font-mono text-[0.75rem] text-[var(--dd-text-muted)]">
              No columns available to inspect.
            </p>
          ) : (
            <>
              {/* Column selector & actions */}
              <div className="space-y-2.5 border-b border-[var(--dd-border-subtle)] pb-3.5">
                <DossierLabel code="COLUMN" label="Schema & Distribution" />
                <select
                  aria-label="Inspect column"
                  value={activeColDescriptor.column.id}
                  onChange={(e) => onSelectColumnForInspection(e.target.value)}
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
                >
                  {columns.map((d) => (
                    <option key={d.column.id} value={d.column.id}>
                      {d.column.name} ({COLUMN_TYPE_META[d.detectedType].shortCode})
                    </option>
                  ))}
                </select>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onFilterColumn(activeColDescriptor.column.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-2 py-1 font-mono text-[0.68rem] text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
                  >
                    <Filter className="h-3 w-3" aria-hidden="true" />
                    Filter
                  </button>
                  <Link
                    to="/analysis"
                    className="inline-flex items-center gap-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-2 py-1 font-mono text-[0.68rem] text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
                  >
                    <Link2 className="h-3 w-3" aria-hidden="true" />
                    Stats Lab
                  </Link>
                  {investigationCtx && colProfile && (
                    <button
                      type="button"
                      onClick={handleAttachColumnToCase}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-2 py-1 font-mono text-[0.68rem] text-[var(--dd-text-primary)] hover:bg-[var(--dd-accent-cyan)]/20"
                    >
                      <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
                      Add to Case
                    </button>
                  )}
                </div>

                {attachConfirmation && (
                  <div className="flex items-center justify-between rounded-[var(--dd-radius-xs)] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] px-2.5 py-1.5 font-mono text-[0.68rem] text-[var(--dd-status-verified)]">
                    <span>{attachConfirmation.label}</span>
                    <Link
                      to={`/investigation?case=${encodeURIComponent(attachConfirmation.caseId)}`}
                      className="underline"
                    >
                      Wall
                    </Link>
                  </div>
                )}
              </div>

              {/* Profiling Metrics */}
              {colProfile && (
                <div className="grid grid-cols-2 gap-2 font-mono text-[0.7rem] dd-tabular">
                  <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2">
                    <div className="text-[0.6rem] text-[var(--dd-text-muted)] uppercase">
                      Type ({colProfile.confidence})
                    </div>
                    <div className="mt-0.5 font-semibold text-[var(--dd-accent-cyan)]">
                      {COLUMN_TYPE_META[colProfile.detectedType].label}
                    </div>
                  </div>
                  <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2">
                    <div className="text-[0.6rem] text-[var(--dd-text-muted)] uppercase">
                      Completeness
                    </div>
                    <div className="mt-0.5 font-semibold text-[var(--dd-text-primary)]">
                      {(100 - colProfile.missingPercentage).toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2">
                    <div className="text-[0.6rem] text-[var(--dd-text-muted)] uppercase">
                      Missing Values
                    </div>
                    <div className="mt-0.5 font-semibold text-[var(--dd-status-warning)]">
                      {formatCount(colProfile.missingCount)}
                    </div>
                  </div>
                  <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2">
                    <div className="text-[0.6rem] text-[var(--dd-text-muted)] uppercase">
                      Distinct Values
                    </div>
                    <div className="mt-0.5 font-semibold text-[var(--dd-text-primary)]">
                      {formatCount(colProfile.uniqueCount)}
                    </div>
                  </div>
                </div>
              )}

              {/* Numeric Statistics & Distribution */}
              {colNumericStats && colNumericStats.hasValidData && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5 font-mono text-[0.7rem] dd-tabular">
                    <div>
                      <span className="text-[var(--dd-text-muted)]">MIN:</span>{' '}
                      <strong className="text-[var(--dd-text-primary)]">
                        {formatStatNumber(colNumericStats.min)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[var(--dd-text-muted)]">MAX:</span>{' '}
                      <strong className="text-[var(--dd-text-primary)]">
                        {formatStatNumber(colNumericStats.max)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[var(--dd-text-muted)]">MEAN:</span>{' '}
                      <strong className="text-[var(--dd-text-primary)]">
                        {formatStatNumber(colNumericStats.mean)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[var(--dd-text-muted)]">MEDIAN:</span>{' '}
                      <strong className="text-[var(--dd-text-primary)]">
                        {formatStatNumber(colNumericStats.median)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[var(--dd-text-muted)]">Q1 / Q3:</span>{' '}
                      <strong className="text-[var(--dd-text-secondary)]">
                        {formatStatNumber(colNumericStats.q1)} / {formatStatNumber(colNumericStats.q3)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[var(--dd-text-muted)]">STD DEV:</span>{' '}
                      <strong className="text-[var(--dd-text-secondary)]">
                        {formatStatNumber(colNumericStats.sampleStdDev)}
                      </strong>
                    </div>
                  </div>

                  {colHistogram && colHistogram.bins.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-mono text-[0.64rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                        Value Distribution ({formatCount(colHistogram.validCount)} valid)
                      </div>
                      <div className="flex h-20 items-end gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] px-2.5 pt-3 pb-2">
                        {(() => {
                          const peak = Math.max(
                            1,
                            ...colHistogram.bins.map((b) => b.count),
                          );
                          return colHistogram.bins.map((bin, idx) => {
                            const hPct = Math.max(
                              6,
                              Math.round((bin.count / peak) * 100),
                            );
                            return (
                              <div
                                key={`${bin.start}-${idx}`}
                                title={`${bin.label}: ${bin.count} (${bin.percentage.toFixed(1)}%)`}
                                className="flex flex-1 flex-col items-center justify-end gap-1"
                              >
                                <div
                                  className="w-full rounded-t-[2px] bg-[var(--dd-accent-cyan)]/75 transition-all hover:bg-[var(--dd-accent-cyan)]"
                                  style={{ height: `${hPct}%` }}
                                />
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Common / Top Values (Categorical, Boolean, or Non-numeric) */}
              {colTopCategories && colTopCategories.options.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-mono text-[0.64rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                    Common Values ({formatCount(colTopCategories.totalDistinctCount)} distinct)
                  </div>
                  <div className="space-y-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5 font-mono text-[0.7rem] dd-tabular">
                    {colTopCategories.options.map((opt) => {
                      const denom = Math.max(
                        1,
                        colCategoricalStats?.validCount ?? dataset.rowCount,
                      );
                      const pct = Math.min(100, (opt.count / denom) * 100);
                      return (
                        <div key={opt.value} className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="truncate text-[var(--dd-text-primary)]"
                              title={opt.value}
                            >
                              {opt.value}
                            </span>
                            <span className="shrink-0 text-[var(--dd-text-muted)]">
                              {formatCount(opt.count)}
                            </span>
                          </div>
                          <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--dd-surface-elevated)]">
                            <div
                              className="h-full bg-[var(--dd-accent-cyan)]/70"
                              style={{ width: `${Math.max(4, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Related Findings */}
              <div className="space-y-1.5">
                <div className="font-mono text-[0.64rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                  Related Findings ({formatCount(colRelatedInsights.length)})
                </div>
                {colRelatedInsights.length === 0 ? (
                  <p className="font-mono text-[0.72rem] text-[var(--dd-text-muted)]">
                    No deterministic anomalies or quality warnings recorded for this column.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {colRelatedInsights.map((ins) => {
                      const sev = SEVERITY_META[ins.severity];
                      return (
                        <div
                          key={ins.id}
                          className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'rounded-[2px] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-1.5 py-0.5 font-mono text-[0.6rem] font-semibold uppercase',
                                sev.textClass,
                              )}
                            >
                              {sev.label}
                            </span>
                            <Link
                              to="/investigation"
                              className="inline-flex items-center gap-0.5 font-mono text-[0.65rem] text-[var(--dd-accent-cyan)] hover:underline"
                            >
                              <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                              Inspect
                            </Link>
                          </div>
                          <div className="mt-1 text-[0.76rem] font-medium text-[var(--dd-text-primary)]">
                            {ins.title}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
