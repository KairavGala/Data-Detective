import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Crosshair,
  Database,
  FileText,
  FolderOpen,
  Layers,
  StickyNote,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import type {
  DatasetInsight,
  DatasetInvestigationSummary,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  ImportedDataset,
  InvestigationCase,
  InvestigationCasePriority,
  InvestigationCaseStatus,
} from '@/types';
import { cn, formatCount, formatStatNumber, formatTimestamp } from '@/utils';

interface OverviewFeaturedInvestigationProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary | null;
  readonly stats: DatasetStatisticalSummary | null;
  readonly investigation: DatasetInvestigationSummary | null;
  readonly activeCases: readonly InvestigationCase[];
  readonly archivedCases: readonly InvestigationCase[];
  readonly onStartCaseClick?: () => void;
}

const PRIORITY_STYLE: Readonly<
  Record<InvestigationCasePriority, { label: string; className: string }>
> = {
  critical: {
    label: 'CRITICAL',
    className:
      'border-[var(--dd-status-critical-border)] bg-[var(--dd-status-critical-dim)] text-[var(--dd-status-critical)]',
  },
  high: {
    label: 'HIGH',
    className:
      'border-[var(--dd-status-warning-border)] bg-[var(--dd-status-warning-dim)] text-[var(--dd-status-warning)]',
  },
  medium: {
    label: 'MEDIUM',
    className:
      'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]',
  },
  low: {
    label: 'LOW',
    className:
      'border-[var(--dd-status-neutral-border)] bg-[var(--dd-status-neutral-dim)] text-[var(--dd-status-neutral)]',
  },
};

const STATUS_LABEL: Readonly<Record<InvestigationCaseStatus, string>> = {
  open: 'Open',
  in_progress: 'In Progress',
  under_review: 'Under Review',
  resolved: 'Resolved',
};

interface MiniWallNode {
  readonly id: string;
  readonly kind: 'finding' | 'statistic' | 'column' | 'note';
  readonly badge: string;
  readonly title: string;
  readonly detail: string;
  readonly columnIds: readonly string[];
  readonly to: string;
  readonly tone: 'critical' | 'warning' | 'cyan' | 'verified' | 'manila';
}

function buildCaseWallNodes(
  caseItem: InvestigationCase,
  insightsById: ReadonlyMap<string, DatasetInsight>,
  profile: DatasetProfileSummary | null,
  stats: DatasetStatisticalSummary | null,
): readonly MiniWallNode[] {
  const nodes: MiniWallNode[] = [];
  const caseUrl = `/investigation?case=${encodeURIComponent(caseItem.id)}`;

  // 1. Real attached CaseEvidenceItems (findings, stats, columns, visualizations)
  for (const item of caseItem.evidence.slice(0, 3)) {
    const colIds = new Set<string>(item.columnIds ?? []);
    if (item.chartLink?.xColumnId) colIds.add(item.chartLink.xColumnId);
    if (item.chartLink?.yColumnId) colIds.add(item.chartLink.yColumnId);

    nodes.push({
      id: item.id,
      kind:
        item.type === 'finding'
          ? 'finding'
          : item.type === 'statistic'
            ? 'statistic'
            : 'column',
      badge: item.type.toUpperCase(),
      title: item.title,
      detail: item.description,
      columnIds: [...colIds],
      to: item.destinationUrl || caseUrl,
      tone:
        item.type === 'finding'
          ? 'warning'
          : item.type === 'statistic'
            ? 'verified'
            : 'cyan',
    });
  }

  // 2. Supplement with attached finding references if evidence items are few
  if (nodes.length < 3) {
    for (const fid of caseItem.findingIds) {
      if (nodes.length >= 3) break;
      const insight = insightsById.get(fid);
      if (!insight) continue;
      if (nodes.some((n) => n.title === insight.title)) continue;
      nodes.push({
        id: `finding-${insight.id}`,
        kind: 'finding',
        badge: insight.severity.toUpperCase(),
        title: insight.title,
        detail: insight.explanation,
        columnIds: insight.affectedColumnIds,
        to: `/investigation?finding=${encodeURIComponent(insight.id)}`,
        tone:
          insight.severity === 'critical'
            ? 'critical'
            : insight.severity === 'high' || insight.severity === 'medium'
              ? 'warning'
              : 'cyan',
      });
    }
  }

  // 3. Include latest investigator note (manila sticky note card) if available
  const latestNote = caseItem.notes[0] ?? null;
  if (latestNote) {
    nodes.push({
      id: `note-${latestNote.id}`,
      kind: 'note',
      badge: latestNote.type.toUpperCase(),
      title: `Investigator ${latestNote.type}`,
      detail: latestNote.text,
      columnIds: [],
      to: caseUrl,
      tone: 'manila',
    });
  } else if (nodes.length < 4 && stats && stats.numericColumns[0]) {
    const col = stats.numericColumns[0];
    nodes.push({
      id: `stat-${col.columnId}`,
      kind: 'statistic',
      badge: 'STAT BASELINE',
      title: col.name,
      detail: `Mean ${formatStatNumber(col.mean)} · Median ${formatStatNumber(col.median)}`,
      columnIds: [col.columnId],
      to: '/analysis',
      tone: 'verified',
    });
  } else if (nodes.length < 4 && profile && profile.columns[0]) {
    const col = profile.columns[0];
    nodes.push({
      id: `col-${col.columnId}`,
      kind: 'column',
      badge: col.detectedType.toUpperCase(),
      title: col.name,
      detail: `${formatCount(col.validCount)} valid · ${col.missingPercentage.toFixed(1)}% missing`,
      columnIds: [col.columnId],
      to: `/explorer?column=${encodeURIComponent(col.columnId)}`,
      tone: 'cyan',
    });
  }

  return nodes.slice(0, 4);
}

function buildDatasetPreviewNodes(
  investigation: DatasetInvestigationSummary | null,
  profile: DatasetProfileSummary | null,
  stats: DatasetStatisticalSummary | null,
): readonly MiniWallNode[] {
  const nodes: MiniWallNode[] = [];

  if (investigation) {
    for (const insight of investigation.insights.slice(0, 2)) {
      nodes.push({
        id: `preview-finding-${insight.id}`,
        kind: 'finding',
        badge: insight.severity.toUpperCase(),
        title: insight.title,
        detail: insight.explanation,
        columnIds: insight.affectedColumnIds,
        to: `/investigation?finding=${encodeURIComponent(insight.id)}`,
        tone:
          insight.severity === 'critical'
            ? 'critical'
            : insight.severity === 'high' || insight.severity === 'medium'
              ? 'warning'
              : 'cyan',
      });
    }
  }

  if (stats?.numericColumns[0]) {
    const col = stats.numericColumns[0];
    nodes.push({
      id: `preview-stat-${col.columnId}`,
      kind: 'statistic',
      badge: 'STATISTICS',
      title: `${col.name} Summary`,
      detail: `Mean ${formatStatNumber(col.mean)} · Range ${formatStatNumber(col.min)}–${formatStatNumber(col.max)}`,
      columnIds: [col.columnId],
      to: '/analysis',
      tone: 'verified',
    });
  }

  if (profile?.columns[0]) {
    const targetCol =
      profile.columns.find((c) =>
        nodes.some((n) => n.columnIds.includes(c.columnId)),
      ) ?? profile.columns[0];
    nodes.push({
      id: `preview-col-${targetCol.columnId}`,
      kind: 'column',
      badge: targetCol.detectedType.toUpperCase(),
      title: targetCol.name,
      detail: `${formatCount(targetCol.uniqueCount)} unique · ${targetCol.missingPercentage.toFixed(1)}% missing`,
      columnIds: [targetCol.columnId],
      to: `/explorer?column=${encodeURIComponent(targetCol.columnId)}`,
      tone: 'cyan',
    });
  }

  return nodes.slice(0, 4);
}

/**
 * Centerpiece Featured Investigation dossier + Miniature Interactive Evidence Wall.
 * Strictly renders real InvestigationContext cases, attached evidence, findings,
 * statistical baselines, column references, and investigator notes.
 */
export function OverviewFeaturedInvestigation({
  dataset,
  profile,
  stats,
  investigation,
  activeCases,
  archivedCases,
  onStartCaseClick,
}: OverviewFeaturedInvestigationProps) {
  const navigate = useNavigate();
  const [filterTab, setFilterTab] = useState<'active' | 'priority' | 'archived'>(
    'active',
  );
  const [selectedCaseId, setSelectedCaseId] = useState<string>('');

  const priorityCases = useMemo(
    () =>
      activeCases.filter(
        (c) => c.priority === 'critical' || c.priority === 'high',
      ),
    [activeCases],
  );

  const tabCases = useMemo(() => {
    if (filterTab === 'priority') return priorityCases;
    if (filterTab === 'archived') return archivedCases;
    return activeCases;
  }, [activeCases, archivedCases, filterTab, priorityCases]);

  const featuredCase =
    tabCases.find((c) => c.id === selectedCaseId) ??
    tabCases[0] ??
    activeCases[0] ??
    null;

  const secondaryCases = useMemo(
    () =>
      tabCases.filter((c) => c.id !== featuredCase?.id).slice(0, 2),
    [featuredCase?.id, tabCases],
  );

  const insightsById = useMemo(() => {
    const map = new Map<string, DatasetInsight>();
    if (investigation) {
      for (const f of investigation.insights) {
        map.set(f.id, f);
      }
    }
    return map;
  }, [investigation]);

  const wallNodes = useMemo(
    () =>
      featuredCase
        ? buildCaseWallNodes(featuredCase, insightsById, profile, stats)
        : buildDatasetPreviewNodes(investigation, profile, stats),
    [featuredCase, insightsById, investigation, profile, stats],
  );

  // Compute genuine shared-column relationship links between preview nodes
  const sharedLinks = useMemo(() => {
    const links: {
      readonly fromIdx: number;
      readonly toIdx: number;
      readonly label: string;
    }[] = [];
    for (let i = 0; i < wallNodes.length; i += 1) {
      for (let j = i + 1; j < wallNodes.length; j += 1) {
        const aCols = new Set(wallNodes[i]!.columnIds);
        const shared = wallNodes[j]!.columnIds.filter((c) => aCols.has(c));
        if (shared.length > 0) {
          const colName =
            profile?.columns.find((c) => c.columnId === shared[0])?.name ?? shared[0]!;
          links.push({
            fromIdx: i,
            toIdx: j,
            label: shared.length > 1 ? `${shared.length} shared cols` : colName,
          });
        } else if (
          featuredCase &&
          wallNodes[i]!.kind !== 'note' &&
          wallNodes[j]!.kind === 'note'
        ) {
          links.push({
            fromIdx: i,
            toIdx: j,
            label: 'Case note',
          });
        }
      }
    }
    return links.slice(0, 3);
  }, [featuredCase, profile?.columns, wallNodes]);

  const lastActivityTs = featuredCase
    ? featuredCase.timeline[0]?.timestamp ?? featuredCase.updatedAt
    : profile?.profiledAt ?? dataset.importedAt;

  const priorityMeta = featuredCase
    ? PRIORITY_STYLE[featuredCase.priority]
    : null;

  return (
    <section
      aria-labelledby="featured-investigation-heading"
      data-testid="overview-featured-investigation"
      className="space-y-4"
    >
      {/* Section Header + Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <DossierLabel code="DOSSIER HUB" label="Featured Investigation" />
          <h3
            id="featured-investigation-heading"
            className="text-[1rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)]"
          >
            {featuredCase ? 'Active Case Command' : 'Dataset Triage Canvas'}
          </h3>
        </div>

        <div
          role="tablist"
          aria-label="Filter investigation dossiers"
          className="inline-flex items-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] p-0.5 font-mono text-[0.65rem]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'active'}
            onClick={() => setFilterTab('active')}
            className={cn(
              'cursor-pointer rounded-[var(--dd-radius-xs)] px-2.5 py-1 transition-colors dd-tabular',
              filterTab === 'active'
                ? 'bg-[var(--dd-surface-elevated)] text-[var(--dd-accent-cyan)]'
                : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
            )}
          >
            All Active ({formatCount(activeCases.length)})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'priority'}
            onClick={() => setFilterTab('priority')}
            className={cn(
              'cursor-pointer rounded-[var(--dd-radius-xs)] px-2.5 py-1 transition-colors dd-tabular',
              filterTab === 'priority'
                ? 'bg-[var(--dd-surface-elevated)] text-[var(--dd-accent-amber)]'
                : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
            )}
          >
            High/Crit ({formatCount(priorityCases.length)})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'archived'}
            onClick={() => setFilterTab('archived')}
            className={cn(
              'cursor-pointer rounded-[var(--dd-radius-xs)] px-2.5 py-1 transition-colors dd-tabular',
              filterTab === 'archived'
                ? 'bg-[var(--dd-surface-elevated)] text-[var(--dd-accent-manila)]'
                : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
            )}
          >
            Archived ({formatCount(archivedCases.length)})
          </button>
        </div>
      </div>

      {/* Hero Featured Dossier Card */}
      <div className="dd-surface-evidence relative overflow-hidden p-5 space-y-4">
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 h-[2px]',
            featuredCase?.priority === 'critical'
              ? 'bg-[linear-gradient(90deg,var(--dd-status-critical),var(--dd-accent-cyan)_55%,transparent_88%)]'
              : 'bg-[linear-gradient(90deg,var(--dd-accent-cyan),var(--dd-accent-manila)_55%,transparent_88%)]',
          )}
          aria-hidden="true"
        />

        {featuredCase && priorityMeta ? (
          <>
            {/* Editorial Case Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'rounded-[var(--dd-radius-xs)] border px-2 py-0.5 font-mono text-[0.625rem] font-semibold uppercase tracking-[0.06em]',
                      priorityMeta.className,
                    )}
                  >
                    {priorityMeta.label} · {STATUS_LABEL[featuredCase.status]}
                  </span>
                  <span className="font-mono text-[0.72rem] font-semibold text-[var(--dd-accent-cyan)] dd-tabular">
                    {featuredCase.id}
                  </span>
                  <span className="font-mono text-[0.68rem] text-[var(--dd-text-muted)] dd-tabular">
                    Updated {formatTimestamp(lastActivityTs)}
                  </span>
                </div>

                <h4 className="text-[1.25rem] font-semibold tracking-[-0.02em] text-[var(--dd-text-primary)]">
                  {featuredCase.title}
                </h4>

                <p className="text-[0.8125rem] leading-relaxed text-[var(--dd-text-secondary)]">
                  {featuredCase.description.trim()
                    ? featuredCase.description
                    : 'Active investigation bound to in-memory dataset evidence and deterministic findings.'}
                </p>
              </div>

              {/* Primary Featured Case Actions */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  to={`/investigation?case=${encodeURIComponent(featuredCase.id)}`}
                  className="dd-btn-secondary px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
                >
                  <Layers className="h-3.5 w-3.5 text-[var(--dd-accent-manila)]" aria-hidden="true" />
                  <span>View Evidence</span>
                </Link>
                <Link
                  to={`/reports?source=case&caseId=${encodeURIComponent(featuredCase.id)}`}
                  className="dd-btn-secondary px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
                  <span>Generate Report</span>
                </Link>
                <Link
                  to={`/investigation?case=${encodeURIComponent(featuredCase.id)}`}
                  className="dd-btn-primary px-3.5 py-1.5 text-[0.75rem] whitespace-nowrap"
                >
                  <span>Enter Investigation Room</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* 4-Column Quantitative Case Indicators */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] px-3 py-2">
                <div className="font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
                  Associated Dataset
                </div>
                <div
                  title={featuredCase.datasetFileName}
                  className="mt-1 truncate font-mono text-[0.75rem] font-medium text-[var(--dd-text-primary)]"
                >
                  {featuredCase.datasetFileName}
                </div>
              </div>
              <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] px-3 py-2">
                <div className="font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
                  Pinned Evidence
                </div>
                <div className="mt-1 font-mono text-[0.9375rem] font-semibold text-[var(--dd-accent-cyan)] dd-tabular">
                  {formatCount(featuredCase.evidence.length)}{' '}
                  <span className="text-[0.7rem] font-normal text-[var(--dd-text-muted)]">
                    items
                  </span>
                </div>
              </div>
              <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] px-3 py-2">
                <div className="font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
                  Linked Findings
                </div>
                <div className="mt-1 font-mono text-[0.9375rem] font-semibold text-[var(--dd-accent-amber)] dd-tabular">
                  {formatCount(featuredCase.findingIds.length)}{' '}
                  <span className="text-[0.7rem] font-normal text-[var(--dd-text-muted)]">
                    flagged
                  </span>
                </div>
              </div>
              <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] px-3 py-2">
                <div className="font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
                  Journal Notes
                </div>
                <div className="mt-1 font-mono text-[0.9375rem] font-semibold text-[var(--dd-accent-manila)] dd-tabular">
                  {formatCount(featuredCase.notes.length)}{' '}
                  <span className="text-[0.7rem] font-normal text-[var(--dd-text-muted)]">
                    entries
                  </span>
                </div>
              </div>
            </div>
          </>
        ) : (
          /* Honest Pre-Case State when 0 cases exist yet */
          <div className="flex flex-col gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="dd-manila-tag">Triage Active</span>
                <span className="font-mono text-[0.68rem] text-[var(--dd-text-muted)] dd-tabular">
                  {formatCount(activeCases.length)} active cases ·{' '}
                  {formatCount(investigation?.overview.totalFindings ?? 0)} findings detected
                </span>
              </div>
              <h4 className="text-[1.125rem] font-semibold tracking-[-0.02em] text-[var(--dd-text-primary)]">
                {dataset.fileName} — Automated Evidence Preview
              </h4>
              <p className="text-[0.8125rem] leading-relaxed text-[var(--dd-text-secondary)]">
                No formal investigation case has been opened for this dataset
                yet. Preview detected signals below or open a structured case to
                pin evidence, string relationships, and record notes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onStartCaseClick && (
                <button
                  type="button"
                  onClick={onStartCaseClick}
                  className="dd-btn-secondary cursor-pointer px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
                >
                  <FolderOpen
                    className="h-3.5 w-3.5 text-[var(--dd-accent-manila)]"
                    aria-hidden="true"
                  />
                  <span>Open Case</span>
                </button>
              )}
              <Link
                to="/reports"
                className="dd-btn-secondary px-3 py-1.5 text-[0.75rem] whitespace-nowrap"
              >
                <FileText
                  className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]"
                  aria-hidden="true"
                />
                <span>Generate Report</span>
              </Link>
              <Link
                to="/investigation"
                className="dd-btn-primary px-3.5 py-1.5 text-[0.75rem] whitespace-nowrap"
              >
                <span>Enter Investigation Room</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}

        {/* Miniature Interactive Evidence Wall */}
        <div
          data-testid="overview-mini-evidence-wall"
          className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] p-3.5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[0.625rem] uppercase tracking-[0.09em] text-[var(--dd-text-muted)]">
                MINIATURE EVIDENCE WALL // INTERACTIVE PREVIEW
              </span>
              {sharedLinks.length > 0 && (
                <span className="font-mono text-[0.625rem] text-[var(--dd-accent-cyan)] dd-tabular">
                  · {formatCount(sharedLinks.length)} relational{' '}
                  {sharedLinks.length === 1 ? 'link' : 'links'}
                </span>
              )}
            </div>
            <Link
              to={
                featuredCase
                  ? `/investigation?case=${encodeURIComponent(featuredCase.id)}`
                  : '/investigation'
              }
              className="inline-flex items-center gap-1 font-mono text-[0.65rem] text-[var(--dd-accent-cyan)] transition-colors hover:text-[var(--dd-accent-cyan-hover)]"
            >
              <span>Open Full Board</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {wallNodes.length > 0 ? (
            <div className="relative space-y-3">
              {/* Relationship Connectors Summary Ribbon when genuine links exist */}
              {sharedLinks.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 font-mono text-[0.625rem] text-[var(--dd-text-muted)]">
                  <span className="uppercase tracking-[0.06em]">Strings:</span>
                  {sharedLinks.map((link) => (
                    <span
                      key={`${link.fromIdx}-${link.toIdx}`}
                      className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-1.5 py-0.5 text-[var(--dd-accent-cyan)]"
                    >
                      <span>#{link.fromIdx + 1}</span>
                      <span aria-hidden="true">┄┄</span>
                      <span>#{link.toIdx + 1}</span>
                      <span className="text-[var(--dd-text-secondary)]">
                        ({link.label})
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {/* Pinned Evidence Cards Grid */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {wallNodes.map((node, index) => {
                  const Icon =
                    node.kind === 'finding'
                      ? AlertTriangle
                      : node.kind === 'statistic'
                        ? Activity
                        : node.kind === 'note'
                          ? StickyNote
                          : Database;

                  const pinColor =
                    node.tone === 'critical'
                      ? 'bg-[var(--dd-pin-critical)]'
                      : node.tone === 'warning'
                        ? 'bg-[var(--dd-pin-warning)]'
                        : node.tone === 'verified'
                          ? 'bg-[var(--dd-pin-verified)]'
                          : node.tone === 'manila'
                            ? 'bg-[var(--dd-pin-default)]'
                            : 'bg-[var(--dd-pin-cyan)]';

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => navigate(node.to)}
                      className={cn(
                        'group relative flex cursor-pointer flex-col gap-1.5 rounded-[var(--dd-radius-sm)] border p-3 text-left transition-colors',
                        node.kind === 'note'
                          ? 'dd-sticky-note hover:border-[var(--dd-accent-manila)]'
                          : 'border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)] hover:border-[var(--dd-accent-cyan-border)] hover:bg-[var(--dd-surface-elevated)]',
                      )}
                    >
                      {/* Pushpin anchor + Node index */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              'h-2 w-2 shrink-0 rounded-full ring-2 ring-[var(--dd-bg-canvas)]',
                              pinColor,
                            )}
                            aria-hidden="true"
                          />
                          <span className="font-mono text-[0.6rem] text-[var(--dd-text-muted)] dd-tabular">
                            #{index + 1}
                          </span>
                          <span
                            className={cn(
                              'font-mono text-[0.6rem] uppercase tracking-[0.06em]',
                              node.tone === 'critical'
                                ? 'text-[var(--dd-status-critical)]'
                                : node.tone === 'warning'
                                  ? 'text-[var(--dd-accent-amber)]'
                                  : node.tone === 'verified'
                                    ? 'text-[var(--dd-status-verified)]'
                                    : node.tone === 'manila'
                                      ? 'text-[var(--dd-accent-manila)]'
                                      : 'text-[var(--dd-accent-cyan)]',
                            )}
                          >
                            {node.badge}
                          </span>
                        </div>
                        <Icon
                          className="h-3.5 w-3.5 shrink-0 text-[var(--dd-text-muted)] transition-colors group-hover:text-[var(--dd-accent-cyan)]"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="truncate text-[0.8rem] font-semibold text-[var(--dd-text-primary)]">
                        {node.title}
                      </div>
                      <p className="line-clamp-2 text-[0.72rem] leading-relaxed text-[var(--dd-text-secondary)]">
                        {node.detail}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 py-4 text-[0.78rem] text-[var(--dd-text-muted)]">
              <span className="inline-flex items-center gap-2">
                <Crosshair className="h-4 w-4 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
                <span>Computing profile and findings to populate evidence nodes…</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Secondary Active Dossiers Row (if user has multiple cases in InvestigationContext) */}
      {secondaryCases.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {secondaryCases.map((c) => {
            const pStyle = PRIORITY_STYLE[c.priority];
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCaseId(c.id)}
                className="dd-surface-primary flex cursor-pointer flex-col justify-between gap-2 p-3.5 text-left transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:bg-[var(--dd-surface-elevated)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'rounded-[var(--dd-radius-xs)] border px-1.5 py-0.5 font-mono text-[0.6rem] font-medium uppercase',
                      pStyle.className,
                    )}
                  >
                    {pStyle.label}
                  </span>
                  <span className="font-mono text-[0.65rem] text-[var(--dd-text-muted)] dd-tabular">
                    {formatTimestamp(c.updatedAt)}
                  </span>
                </div>
                <div className="truncate text-[0.875rem] font-semibold text-[var(--dd-text-primary)]">
                  {c.title}
                </div>
                <div className="font-mono text-[0.68rem] text-[var(--dd-text-muted)] dd-tabular">
                  {formatCount(c.evidence.length)} evidence ·{' '}
                  {formatCount(c.findingIds.length)} findings ·{' '}
                  {STATUS_LABEL[c.status]}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
