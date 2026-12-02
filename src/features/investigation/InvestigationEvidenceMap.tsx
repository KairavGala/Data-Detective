import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Crosshair,
  FolderOpen,
  Info,
  Layers,
  ShieldCheck,
  Table2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import type {
  DatasetColumnProfile,
  DatasetInsight,
  DatasetProfileSummary,
  InvestigationCase,
} from '@/types';
import { cn, formatCount } from '@/utils';
import { CATEGORY_META, SEVERITY_META } from './investigationLabels';

interface InvestigationEvidenceMapProps {
  readonly profile: DatasetProfileSummary;
  readonly insights: readonly DatasetInsight[];
  readonly activeCases: readonly InvestigationCase[];
  readonly onFocusFinding: (findingId: string) => void;
  readonly onOpenCase: (caseId: string) => void;
  readonly onCreateCaseFromFinding: (finding: DatasetInsight) => void;
}

type SelectedNode =
  | { readonly kind: 'column'; readonly id: string }
  | { readonly kind: 'finding'; readonly id: string }
  | { readonly kind: 'case'; readonly id: string };

const MAX_NODES_PER_TIER = 5;

/**
 * Central Forensic Evidence & Relationship Map for `/investigation`.
 * Visualizes ONLY verified structural relationships present in the data model:
 * - Column <-> Finding (via `insight.affectedColumnIds`)
 * - Finding <-> Investigation Case (via `caseItem.findingIds`)
 * Never fabricates entity links or synthetic transaction graphs.
 */
export function InvestigationEvidenceMap({
  profile,
  insights,
  activeCases,
  onFocusFinding,
  onOpenCase,
  onCreateCaseFromFinding,
}: InvestigationEvidenceMapProps) {
  const topFindings = useMemo(
    () =>
      [...insights]
        .sort(
          (a, b) =>
            SEVERITY_META[a.severity].rank - SEVERITY_META[b.severity].rank,
        )
        .slice(0, MAX_NODES_PER_TIER),
    [insights],
  );

  const findingCountByColumn = useMemo(() => {
    const counts = new Map<string, number>();
    for (const insight of insights) {
      for (const colId of insight.affectedColumnIds) {
        counts.set(colId, (counts.get(colId) ?? 0) + 1);
      }
    }
    return counts;
  }, [insights]);

  const flaggedColumns = useMemo<readonly DatasetColumnProfile[]>(() => {
    const priorityIds = new Set<string>();
    for (const finding of topFindings) {
      for (const colId of finding.affectedColumnIds) {
        priorityIds.add(colId);
      }
    }
    const ranked = [...profile.columns].sort((a, b) => {
      const aPri = priorityIds.has(a.columnId) ? 1 : 0;
      const bPri = priorityIds.has(b.columnId) ? 1 : 0;
      if (aPri !== bPri) return bPri - aPri;
      return (
        (findingCountByColumn.get(b.columnId) ?? 0) -
        (findingCountByColumn.get(a.columnId) ?? 0)
      );
    });
    return ranked.slice(0, MAX_NODES_PER_TIER);
  }, [profile.columns, topFindings, findingCountByColumn]);

  const displayedCases = useMemo(
    () => activeCases.filter((c) => !c.archived).slice(0, MAX_NODES_PER_TIER),
    [activeCases],
  );

  const [selected, setSelected] = useState<SelectedNode | null>(() =>
    topFindings[0]
      ? { kind: 'finding', id: topFindings[0].id }
      : flaggedColumns[0]
        ? { kind: 'column', id: flaggedColumns[0].columnId }
        : null,
  );

  const colIndexById = useMemo(
    () => new Map(flaggedColumns.map((c, idx) => [c.columnId, idx])),
    [flaggedColumns],
  );
  const findingIndexById = useMemo(
    () => new Map(topFindings.map((f, idx) => [f.id, idx])),
    [topFindings],
  );
  const caseIndexById = useMemo(
    () => new Map(displayedCases.map((c, idx) => [c.id, idx])),
    [displayedCases],
  );

  // Real Column <-> Finding edges
  const colToFindingEdges = useMemo(() => {
    const edges: {
      readonly key: string;
      readonly colId: string;
      readonly findingId: string;
      readonly colIdx: number;
      readonly findingIdx: number;
      readonly isAnomaly: boolean;
    }[] = [];

    for (const finding of topFindings) {
      const fIdx = findingIndexById.get(finding.id);
      if (fIdx === undefined) continue;
      const isAnomaly =
        finding.classification === 'data_quality_issue' ||
        finding.classification === 'statistical_outlier' ||
        finding.severity === 'critical' ||
        finding.severity === 'high';
      for (const colId of finding.affectedColumnIds) {
        const cIdx = colIndexById.get(colId);
        if (cIdx === undefined) continue;
        edges.push({
          key: `${colId}->${finding.id}`,
          colId,
          findingId: finding.id,
          colIdx: cIdx,
          findingIdx: fIdx,
          isAnomaly,
        });
      }
    }
    return edges;
  }, [topFindings, colIndexById, findingIndexById]);

  // Real Finding <-> Case edges
  const findingToCaseEdges = useMemo(() => {
    const edges: {
      readonly key: string;
      readonly findingId: string;
      readonly caseId: string;
      readonly findingIdx: number;
      readonly caseIdx: number;
    }[] = [];

    for (const c of displayedCases) {
      const cIdx = caseIndexById.get(c.id);
      if (cIdx === undefined) continue;
      for (const fid of c.findingIds) {
        const fIdx = findingIndexById.get(fid);
        if (fIdx === undefined) continue;
        edges.push({
          key: `${fid}->${c.id}`,
          findingId: fid,
          caseId: c.id,
          findingIdx: fIdx,
          caseIdx: cIdx,
        });
      }
    }
    return edges;
  }, [displayedCases, caseIndexById, findingIndexById]);

  const selectedFinding =
    selected?.kind === 'finding'
      ? (topFindings.find((f) => f.id === selected.id) ?? null)
      : null;
  const selectedColumn =
    selected?.kind === 'column'
      ? (flaggedColumns.find((c) => c.columnId === selected.id) ?? null)
      : null;
  const selectedCase =
    selected?.kind === 'case'
      ? (displayedCases.find((c) => c.id === selected.id) ?? null)
      : null;

  const isEdgeHighlighted = (
    colId: string | null,
    findingId: string | null,
    caseId: string | null,
  ): boolean => {
    if (!selected) return false;
    if (selected.kind === 'column') return colId === selected.id;
    if (selected.kind === 'finding') return findingId === selected.id;
    return caseId === selected.id;
  };

  if (insights.length === 0 && displayedCases.length === 0) {
    return (
      <section
        data-testid="investigation-evidence-map"
        aria-label="Evidence relationship board"
        className="dd-surface-primary relative overflow-hidden p-4 sm:px-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[var(--dd-status-verified)]"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <DossierLabel
                code="EVIDENCE TOPOLOGY"
                label="Baseline Verified"
              />
              <p className="text-[0.8125rem] text-[var(--dd-text-secondary)]">
                0 anomaly links or active cases exist for{' '}
                <strong className="text-[var(--dd-text-primary)]">
                  {profile.fileName}
                </strong>{' '}
                under current detection thresholds.
              </p>
            </div>
          </div>
          <Link
            to="/explorer"
            className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-3 py-1.5 font-mono text-[0.75rem] text-[var(--dd-accent-cyan)] transition-colors hover:border-[var(--dd-accent-cyan-border)] whitespace-nowrap"
          >
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Inspect Columns in Explorer</span>
          </Link>
        </div>
      </section>
    );
  }

  const rowCount = Math.max(
    flaggedColumns.length,
    topFindings.length,
    displayedCases.length,
    1,
  );
  const headerOffset = 24;
  const bodyHeight = Math.max(180, rowCount * 54);
  const svgHeight = headerOffset + bodyHeight;
  const yForIndex = (idx: number, count: number): number => {
    if (count <= 1) return headerOffset + 26;
    const step = bodyHeight / count;
    return headerOffset + step * idx + step / 2;
  };

  return (
    <section
      data-testid="investigation-evidence-map"
      aria-label="Evidence relationship board"
      className="dd-surface-primary relative overflow-hidden"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(90deg,var(--dd-accent-cyan),transparent_65%)]"
        aria-hidden="true"
      />

      {/* Board Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/80 px-5 py-3">
        <div className="space-y-0.5">
          <DossierLabel
            code="EVIDENCE BOARD"
            label="Verified Column · Signal · Case Links"
          />
          <h3 className="text-[0.95rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)]">
            Dataset Signal Topology
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
          <span>{formatCount(flaggedColumns.length)} cols shown</span>
          <span aria-hidden="true">·</span>
          <span>{formatCount(colToFindingEdges.length)} signal links</span>
          <span aria-hidden="true">·</span>
          <span>{formatCount(findingToCaseEdges.length)} case links</span>
        </div>
      </div>

      {/* 3-Tier Deterministic Relationship Grid + SVG Edge Overlay */}
      <div className="relative bg-[var(--dd-bg-canvas)]/55 p-4 sm:p-5">
        {/* SVG Edges Layer (desktop lg+) */}
        <svg
          aria-hidden="true"
          viewBox={`0 0 1000 ${svgHeight}`}
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-4 hidden h-[calc(100%-2rem)] w-[calc(100%-2rem)] lg:block"
        >
          {colToFindingEdges.map((edge) => {
            const y1 = yForIndex(edge.colIdx, flaggedColumns.length);
            const y2 = yForIndex(edge.findingIdx, topFindings.length);
            const active = isEdgeHighlighted(edge.colId, edge.findingId, null);
            return (
              <path
                key={edge.key}
                d={`M 305 ${y1} C 335 ${y1}, 340 ${y2}, 365 ${y2}`}
                fill="none"
                stroke={
                  edge.isAnomaly ? 'var(--dd-accent-amber)' : 'var(--dd-accent-cyan)'
                }
                strokeWidth={active ? 2 : 1.25}
                strokeOpacity={active ? 0.9 : 0.32}
              />
            );
          })}
          {findingToCaseEdges.map((edge) => {
            const y1 = yForIndex(edge.findingIdx, topFindings.length);
            const y2 = yForIndex(edge.caseIdx, displayedCases.length);
            const active = isEdgeHighlighted(null, edge.findingId, edge.caseId);
            return (
              <path
                key={edge.key}
                d={`M 635 ${y1} C 665 ${y1}, 670 ${y2}, 695 ${y2}`}
                fill="none"
                stroke="var(--dd-accent-cyan)"
                strokeWidth={active ? 2 : 1.25}
                strokeOpacity={active ? 0.9 : 0.4}
              />
            );
          })}
        </svg>

        <div className="relative grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-10">
          {/* Tier 1: Affected Columns */}
          <div className="space-y-2">
            <div className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.09em] text-[var(--dd-text-muted)]">
              01 · Dataset Columns
            </div>
            <div className="space-y-2">
              {flaggedColumns.map((col) => {
                const count = findingCountByColumn.get(col.columnId) ?? 0;
                const isSelected =
                  selected?.kind === 'column' && selected.id === col.columnId;
                return (
                  <button
                    key={col.columnId}
                    type="button"
                    onClick={() =>
                      setSelected({ kind: 'column', id: col.columnId })
                    }
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--dd-radius-sm)] border px-3 py-2 text-left transition-colors',
                      isSelected
                        ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)]'
                        : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] hover:border-[var(--dd-border-default)]',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[0.78125rem] font-medium text-[var(--dd-text-primary)]">
                        {col.name}
                      </div>
                      <div className="font-mono text-[0.65rem] text-[var(--dd-text-muted)] dd-tabular">
                        {col.detectedType} · {col.missingPercentage.toFixed(1)}%
                        missing
                      </div>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 font-mono text-[0.65rem] dd-tabular',
                        count > 0
                          ? 'text-[var(--dd-accent-amber)]'
                          : 'text-[var(--dd-text-muted)]',
                      )}
                    >
                      {formatCount(count)} sig
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tier 2: Priority Findings */}
          <div className="space-y-2">
            <div className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.09em] text-[var(--dd-text-muted)]">
              02 · Detected Signals
            </div>
            {topFindings.length === 0 ? (
              <div className="rounded-[var(--dd-radius-sm)] border border-dashed border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)]/60 p-4 text-[0.78125rem] text-[var(--dd-text-muted)]">
                No deterministic signals triggered.
              </div>
            ) : (
              <div className="space-y-2">
                {topFindings.map((finding) => {
                  const isSelected =
                    selected?.kind === 'finding' && selected.id === finding.id;
                  const isAnomaly =
                    finding.classification === 'data_quality_issue' ||
                    finding.classification === 'statistical_outlier' ||
                    finding.severity === 'critical' ||
                    finding.severity === 'high';
                  return (
                    <button
                      key={finding.id}
                      type="button"
                      onClick={() =>
                        setSelected({ kind: 'finding', id: finding.id })
                      }
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--dd-radius-sm)] border border-l-2 px-3 py-2 text-left transition-colors',
                        isAnomaly
                          ? 'border-l-[var(--dd-accent-amber)]'
                          : 'border-l-[var(--dd-accent-cyan)]',
                        isSelected
                          ? isAnomaly
                            ? 'border-[var(--dd-accent-amber-border)] bg-[var(--dd-accent-amber-dim)]'
                            : 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)]'
                          : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] hover:border-[var(--dd-border-default)]',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {isAnomaly ? (
                          <AlertTriangle
                            className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-amber)]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Info
                            className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="truncate font-mono text-[0.75rem] font-semibold text-[var(--dd-text-primary)]">
                            {CATEGORY_META[finding.category].code} ·{' '}
                            {finding.affectedColumnNames.join(' ↔ ') || 'Dataset'}
                          </div>
                          <div className="truncate font-mono text-[0.65rem] text-[var(--dd-text-muted)] dd-tabular">
                            {finding.id}
                            {finding.totalAnomalyCount
                              ? ` · ${formatCount(finding.totalAnomalyCount)} rows`
                              : finding.evidence[0]
                                ? ` · ${finding.evidence[0].label}: ${finding.evidence[0].value}`
                                : ''}
                          </div>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 font-mono text-[0.64rem] uppercase',
                          isAnomaly
                            ? 'text-[var(--dd-accent-amber)]'
                            : 'text-[var(--dd-accent-cyan)]',
                        )}
                      >
                        {SEVERITY_META[finding.severity].label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tier 3: Linked Investigation Cases */}
          <div className="space-y-2">
            <div className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.09em] text-[var(--dd-text-muted)]">
              03 · Investigation Cases
            </div>
            {displayedCases.length === 0 ? (
              <div className="rounded-[var(--dd-radius-sm)] border border-dashed border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)]/60 p-4 text-[0.78125rem] text-[var(--dd-text-muted)]">
                No active cases yet. Select a signal to open a case dossier.
              </div>
            ) : (
              <div className="space-y-2">
                {displayedCases.map((c) => {
                  const isSelected =
                    selected?.kind === 'case' && selected.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelected({ kind: 'case', id: c.id })}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--dd-radius-sm)] border px-3 py-2 text-left transition-colors',
                        isSelected
                          ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)]'
                          : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] hover:border-[var(--dd-border-default)]',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FolderOpen
                          className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[0.78125rem] font-medium text-[var(--dd-text-primary)]">
                            {c.title}
                          </div>
                          <div className="font-mono text-[0.65rem] text-[var(--dd-text-muted)] dd-tabular">
                            {c.id} · {formatCount(c.findingIds.length)} findings ·{' '}
                            {formatCount(c.evidence.length)} evidence
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Selected Node Action Bar & Data-Model Boundary */}
      <div className="flex flex-col gap-2.5 border-t border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/75 px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 text-[0.78125rem] text-[var(--dd-text-secondary)]">
          {selectedFinding ? (
            <div className="flex flex-wrap items-center gap-2">
              <Layers
                className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                aria-hidden="true"
              />
              <span className="font-mono text-[0.75rem] font-semibold text-[var(--dd-text-primary)]">
                {selectedFinding.id}
              </span>
              <span className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                · {CATEGORY_META[selectedFinding.category].label} ·{' '}
                {selectedFinding.affectedColumnNames.join(', ') || 'Dataset'}
                {selectedFinding.evidence[0]
                  ? ` · ${selectedFinding.evidence[0].label}: ${selectedFinding.evidence[0].value}`
                  : ''}
              </span>
            </div>
          ) : selectedColumn ? (
            <div className="flex flex-wrap items-center gap-2">
              <Table2
                className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                aria-hidden="true"
              />
              <span className="font-medium text-[var(--dd-text-primary)]">
                {selectedColumn.name}
              </span>
              <span className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
                · {selectedColumn.detectedType} ·{' '}
                {formatCount(selectedColumn.uniqueCount)} unique ·{' '}
                {selectedColumn.missingPercentage.toFixed(1)}% missing
              </span>
            </div>
          ) : selectedCase ? (
            <div className="flex flex-wrap items-center gap-2">
              <FolderOpen
                className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                aria-hidden="true"
              />
              <span className="font-medium text-[var(--dd-text-primary)]">
                {selectedCase.id}: {selectedCase.title}
              </span>
              <span className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                · {formatCount(selectedCase.evidence.length)} verified evidence
                items
              </span>
            </div>
          ) : (
            <span className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
              Edges reflect verified column ↔ finding ↔ case references only.
            </span>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {selectedFinding && (
            <>
              <button
                type="button"
                onClick={() => onFocusFinding(selectedFinding.id)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1 font-mono text-[0.72rem] text-[var(--dd-text-primary)] hover:border-[var(--dd-accent-cyan-border)]"
              >
                <Crosshair className="h-3 w-3" aria-hidden="true" />
                <span>Locate in Registry</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateCaseFromFinding(selectedFinding)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-2.5 py-1 font-mono text-[0.72rem] text-[var(--dd-accent-cyan)] hover:bg-[var(--dd-accent-cyan)] hover:text-[var(--dd-text-inverse)]"
              >
                <span>Open Case</span>
              </button>
            </>
          )}
          {selectedColumn && (
            <Link
              to={`/explorer?column=${encodeURIComponent(selectedColumn.columnId)}`}
              className="inline-flex items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1 font-mono text-[0.72rem] text-[var(--dd-accent-cyan)] hover:border-[var(--dd-accent-cyan-border)]"
            >
              <span>Inspect Column</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
          {selectedCase && (
            <button
              type="button"
              onClick={() => onOpenCase(selectedCase.id)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-2.5 py-1 font-mono text-[0.72rem] text-[var(--dd-accent-cyan)] hover:bg-[var(--dd-accent-cyan)] hover:text-[var(--dd-text-inverse)]"
            >
              <span>Open Case Dossier</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          <span className="font-mono text-[0.625rem] text-[var(--dd-text-muted)]">
            Column/finding/case links only
          </span>
        </div>
      </div>
    </section>
  );
}
