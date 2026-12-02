import { useMemo, useState, type ChangeEvent } from 'react';
import {
  ArrowUpRight,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  buildColumnEvidenceItem,
  buildFindingEvidenceItem,
  buildLocalMediaEvidenceItem,
  buildRecordExcerptEvidenceItem,
  buildStatisticEvidenceItem,
  buildVisualizationEvidenceItem,
  isSafeCaseDestinationUrl,
} from '@/engine/cases';
import { generateChartRecommendations } from '@/engine/visualization';
import type {
  CaseEvidenceItem,
  CaseEvidenceType,
  DatasetInsight,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  EvidenceWallPosition,
  EvidenceWallPreferences,
  EvidenceWallViewport,
  InvestigationCase,
} from '@/types';
import { cn, formatCount } from '@/utils';
import { EVIDENCE_TYPE_META, formatCaseTimestamp } from './caseLabels';
import { InvestigationEvidenceWall } from './InvestigationEvidenceWall';

interface CaseEvidenceBoardProps {
  readonly caseItem: InvestigationCase;
  readonly isDatasetMatched: boolean;
  readonly profile: DatasetProfileSummary | null;
  readonly stats: DatasetStatisticalSummary | null;
  readonly insights: readonly DatasetInsight[];
  readonly prefs: EvidenceWallPreferences;
  readonly onUpdatePrefs: (updates: Partial<EvidenceWallPreferences>) => void;
  readonly selectedNodeId?: string | null;
  readonly selectedRelationshipId?: string | null;
  readonly onSelectNode?: (nodeId: string | null) => void;
  readonly onSelectRelationship?: (relationshipId: string | null) => void;
  readonly onAddEvidence: (item: CaseEvidenceItem) => boolean;
  readonly onRemoveEvidence: (evidenceId: string) => void;
  readonly onSavePositions: (
    positions: Readonly<Record<string, EvidenceWallPosition>>,
  ) => void;
  readonly onSaveViewport: (viewport: EvidenceWallViewport) => void;
  readonly onOpenConnectModal: (
    sourceId?: string | null,
    targetId?: string | null,
  ) => void;
}

type PickerTab =
  | 'finding'
  | 'column'
  | 'statistic'
  | 'visualization'
  | 'record'
  | 'media';

/**
 * Module 09 — Verified Evidence Board.
 * Stores aggregate-only references and validated deep links into existing modules
 * without ever copying raw spreadsheet rows or mutating source findings.
 */
export function CaseEvidenceBoard({
  caseItem,
  isDatasetMatched,
  profile,
  stats,
  insights,
  prefs,
  onUpdatePrefs,
  selectedNodeId = null,
  selectedRelationshipId = null,
  onSelectNode,
  onSelectRelationship,
  onAddEvidence,
  onRemoveEvidence,
  onSavePositions,
  onSaveViewport,
  onOpenConnectModal,
}: CaseEvidenceBoardProps) {
  const [showPicker, setShowPicker] = useState(false);
  const [pickerTab, setPickerTab] = useState<PickerTab>('finding');
  const [mediaKind, setMediaKind] = useState<'photo' | 'document'>('document');
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaDesc, setMediaDesc] = useState('');
  const [mediaError, setMediaError] = useState<string | null>(null);

  const selectedEvidenceId =
    selectedNodeId && caseItem.evidence.some((e) => e.id === selectedNodeId)
      ? selectedNodeId
      : null;

  const existingKeys = useMemo(
    () => new Set(caseItem.evidence.map((e) => `${e.type}:${e.sourceRef}`)),
    [caseItem.evidence],
  );

  const attachedFindingIds = useMemo(
    () => new Set(caseItem.findingIds),
    [caseItem.findingIds],
  );

  const recordCandidates = useMemo(() => {
    if (!profile || !isDatasetMatched) return [];
    const list: {
      readonly key: string;
      readonly rowNumber: number;
      readonly columnId: string;
      readonly columnName: string;
      readonly summary: string;
    }[] = [];
    const seen = new Set<string>();
    for (const insight of insights) {
      if (!insight.recordAnomalies || insight.affectedColumnIds.length === 0) {
        continue;
      }
      const colId = insight.affectedColumnIds[0]!;
      const colName = insight.affectedColumnNames[0] ?? colId;
      for (const rec of insight.recordAnomalies.slice(0, 4)) {
        const refKey = `row:${rec.rowNumber}:${colId}`;
        if (seen.has(refKey)) continue;
        seen.add(refKey);
        list.push({
          key: refKey,
          rowNumber: rec.rowNumber,
          columnId: colId,
          columnName: colName,
          summary: `${insight.title} (Row #${rec.rowNumber}: ${rec.reason})`,
        });
      }
    }
    return list;
  }, [insights, isDatasetMatched, profile]);

  const chartCandidates = useMemo(() => {
    if (!profile || !stats || !isDatasetMatched) return [];
    const recs = generateChartRecommendations(profile, stats);
    return recs.slice(0, 12).map((rec) => ({
      chartLink: {
        chartType: rec.type,
        xColumnId: rec.xColumnId,
        ...(rec.yColumnId ? { yColumnId: rec.yColumnId } : {}),
        title: rec.title,
      },
      rationale: rec.reason,
      sourceRef: rec.yColumnId
        ? `chart:${rec.type}:${rec.xColumnId}:${rec.yColumnId}`
        : `chart:${rec.type}:${rec.xColumnId}`,
    }));
  }, [profile, stats, isDatasetMatched]);

  const handleAttachFinding = (
    finding: DatasetInsight,
    asRelated: boolean,
  ) => {
    const item = buildFindingEvidenceItem(finding, Date.now(), asRelated);
    onAddEvidence(item);
  };

  const handleAttachColumn = (columnId: string) => {
    if (!profile) return;
    const col = profile.columns.find((c) => c.columnId === columnId);
    if (!col) return;
    onAddEvidence(buildColumnEvidenceItem(col, Date.now()));
  };

  const handleAttachStatistic = (columnId: string) => {
    if (!profile || !stats) return;
    const col = profile.columns.find((c) => c.columnId === columnId);
    if (!col) return;
    onAddEvidence(buildStatisticEvidenceItem(col, stats, Date.now()));
  };

  const handleAttachVisualization = (candidate: (typeof chartCandidates)[number]) => {
    onAddEvidence(
      buildVisualizationEvidenceItem(
        candidate.chartLink,
        candidate.rationale,
        Date.now(),
      ),
    );
  };

  const handleAttachRecordExcerpt = (cand: (typeof recordCandidates)[number]) => {
    if (!profile) return;
    const col = profile.columns.find((c) => c.columnId === cand.columnId);
    if (!col) return;
    onAddEvidence(
      buildRecordExcerptEvidenceItem(
        cand.rowNumber,
        col,
        cand.summary,
        Date.now(),
      ),
    );
  };

  const handleLocalMediaUpload = (e: ChangeEvent<HTMLInputElement>) => {
    setMediaError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMediaError('Select an image file (PNG, JPG, WebP) stored strictly in memory.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setMediaError('Image size exceeds 4 MB in-memory limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setMediaError('Could not read local image file.');
        return;
      }
      onAddEvidence(
        buildLocalMediaEvidenceItem(
          {
            kind: mediaKind,
            fileName: file.name,
            title: mediaTitle.trim() || file.name,
            description: mediaDesc.trim(),
            dataUrl: result,
            meta: `${Math.max(1, Math.round(file.size / 1024))} KB · local memory`,
          },
          Date.now(),
        ),
      );
      setMediaTitle('');
      setMediaDesc('');
      e.target.value = '';
    };
    reader.readAsDataURL(file);
  };

  return (
    <section
      data-testid="case-evidence-board"
      aria-label="Verified evidence board"
      className="dd-surface-primary overflow-hidden"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-5 py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[0.67rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-status-verified)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Verified Evidence Board · {formatCount(caseItem.evidence.length)}{' '}
              {caseItem.evidence.length === 1 ? 'Reference' : 'References'}
            </span>
          </div>
          <p className="text-[0.8125rem] text-[var(--dd-text-secondary)]">
            Deterministic findings, columns, statistical baselines, and charts
            attached by reference only (0 raw rows copied).
          </p>
        </div>

        <button
          type="button"
          data-testid="toggle-add-evidence-button"
          disabled={!isDatasetMatched || !profile}
          onClick={() => setShowPicker((prev) => !prev)}
          className={cn(
            'inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border px-3 py-1.5 font-mono text-[0.75rem] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap',
            showPicker
              ? 'border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] text-[var(--dd-text-primary)]'
              : 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)] hover:bg-[var(--dd-accent-cyan)]/20',
          )}
        >
          {showPicker ? (
            <>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Close Evidence Picker</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Evidence</span>
            </>
          )}
        </button>
      </header>

      <div className="space-y-4 p-5">
        {/* Interactive Evidence Picker */}
        {showPicker && isDatasetMatched && profile && (
          <div
            data-testid="case-evidence-picker"
            className="space-y-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)]/60 bg-[var(--dd-bg-canvas)]/75 p-4"
          >
            <div
              role="tablist"
              aria-label="Evidence source type"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  ['finding', `Findings (${insights.length})`],
                  ['column', `Columns (${profile.columns.length})`],
                  ['statistic', `Statistics (${profile.columns.length})`],
                  ['visualization', `Charts (${chartCandidates.length})`],
                  ['record', `Records (${recordCandidates.length})`],
                  ['media', 'Local Media'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={pickerTab === tab}
                  onClick={() => setPickerTab(tab)}
                  className={cn(
                    'cursor-pointer rounded-[var(--dd-radius-sm)] border px-2.5 py-1 font-mono text-[0.75rem] transition-colors whitespace-nowrap',
                    pickerTab === tab
                      ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)]'
                      : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)] hover:text-[var(--dd-text-primary)]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="max-h-60 divide-y divide-[var(--dd-border-subtle)] overflow-y-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)]">
              {pickerTab === 'finding' &&
                (insights.length === 0 ? (
                  <p className="p-3 text-[0.8125rem] text-[var(--dd-text-muted)]">
                    No deterministic findings available for this dataset.
                  </p>
                ) : (
                  insights.map((finding) => {
                    const isAttached = attachedFindingIds.has(finding.id);
                    const hasPrimary = caseItem.findingIds.length > 0;
                    return (
                      <div
                        key={finding.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="truncate text-[0.8125rem] font-medium text-[var(--dd-text-primary)]">
                            {finding.title}
                          </div>
                          <div className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                            {finding.id} · {finding.severity} ·{' '}
                            {finding.affectedColumnNames.join(', ') || 'Dataset'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isAttached}
                          onClick={() =>
                            handleAttachFinding(finding, hasPrimary)
                          }
                          className="shrink-0 cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.75rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] disabled:cursor-default disabled:opacity-45 whitespace-nowrap"
                        >
                          {isAttached
                            ? 'Attached'
                            : hasPrimary
                              ? 'Attach Related'
                              : 'Attach Finding'}
                        </button>
                      </div>
                    );
                  })
                ))}

              {pickerTab === 'column' &&
                profile.columns.map((col) => {
                  const isAttached = existingKeys.has(`column:${col.columnId}`);
                  return (
                    <div
                      key={col.columnId}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="truncate text-[0.8125rem] font-medium text-[var(--dd-text-primary)]">
                          {col.name}
                        </div>
                        <div className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
                          {col.detectedType} · {col.missingPercentage.toFixed(1)}%
                          missing · {formatCount(col.uniqueCount)} unique
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isAttached}
                        onClick={() => handleAttachColumn(col.columnId)}
                        className="shrink-0 cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.75rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] disabled:cursor-default disabled:opacity-45 whitespace-nowrap"
                      >
                        {isAttached ? 'Attached' : 'Attach Column'}
                      </button>
                    </div>
                  );
                })}

              {pickerTab === 'statistic' &&
                profile.columns.map((col) => {
                  const isAttached = existingKeys.has(
                    `statistic:stat:${col.columnId}`,
                  );
                  return (
                    <div
                      key={col.columnId}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="truncate text-[0.8125rem] font-medium text-[var(--dd-text-primary)]">
                          Statistical Summary: {col.name}
                        </div>
                        <div className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                          Statistical baseline · {col.detectedType}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isAttached || !stats}
                        onClick={() => handleAttachStatistic(col.columnId)}
                        className="shrink-0 cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.75rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] disabled:cursor-default disabled:opacity-45 whitespace-nowrap"
                      >
                        {isAttached ? 'Attached' : 'Attach Summary'}
                      </button>
                    </div>
                  );
                })}

              {pickerTab === 'visualization' &&
                (chartCandidates.length === 0 ? (
                  <p className="p-3 text-[0.8125rem] text-[var(--dd-text-muted)]">
                    No schema-validated chart recommendations available.
                  </p>
                ) : (
                  chartCandidates.map((cand) => {
                    const isAttached = existingKeys.has(
                      `visualization:${cand.sourceRef}`,
                    );
                    return (
                      <div
                        key={cand.sourceRef}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="truncate text-[0.8125rem] font-medium text-[var(--dd-text-primary)]">
                            {cand.chartLink.title}
                          </div>
                          <div className="truncate font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                            {cand.chartLink.chartType} · {cand.rationale}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isAttached}
                          onClick={() => handleAttachVisualization(cand)}
                          className="shrink-0 cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.75rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] disabled:cursor-default disabled:opacity-45 whitespace-nowrap"
                        >
                          {isAttached ? 'Attached' : 'Attach Chart'}
                        </button>
                      </div>
                    );
                  })
                ))}

              {pickerTab === 'record' &&
                (recordCandidates.length === 0 ? (
                  <p className="p-3 text-[0.8125rem] text-[var(--dd-text-muted)]">
                    No flagged row-level anomaly excerpts are currently surfaced for this dataset.
                  </p>
                ) : (
                  recordCandidates.map((cand) => {
                    const isAttached = existingKeys.has(`column:${cand.key}`);
                    return (
                      <div
                        key={cand.key}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="truncate text-[0.8125rem] font-medium text-[var(--dd-text-primary)]">
                            Row #{cand.rowNumber} · {cand.columnName}
                          </div>
                          <div className="truncate font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                            {cand.summary}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isAttached}
                          onClick={() => handleAttachRecordExcerpt(cand)}
                          className="shrink-0 cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1 font-mono text-[0.75rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] disabled:cursor-default disabled:opacity-45 whitespace-nowrap"
                        >
                          {isAttached ? 'Attached' : 'Attach Excerpt'}
                        </button>
                      </div>
                    );
                  })
                ))}

              {pickerTab === 'media' && (
                <div className="space-y-3 p-3.5">
                  <p className="text-[0.78rem] text-[var(--dd-text-secondary)]">
                    No sample photographs or scanned ledgers are fabricated. Attach
                    a genuine local image or document scan from your device strictly
                    in browser memory.
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      aria-label="Media type"
                      value={mediaKind}
                      onChange={(e) =>
                        setMediaKind(e.target.value as 'photo' | 'document')
                      }
                      className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)]"
                    >
                      <option value="document">Scanned Document</option>
                      <option value="photo">Photographic Evidence</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Optional exhibit title"
                      value={mediaTitle}
                      onChange={(e) => setMediaTitle(e.target.value)}
                      className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[0.78rem] text-[var(--dd-text-primary)]"
                    />
                    <input
                      type="text"
                      placeholder="Optional note / source context"
                      value={mediaDesc}
                      onChange={(e) => setMediaDesc(e.target.value)}
                      className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[0.78rem] text-[var(--dd-text-primary)]"
                    />
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-3 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] hover:bg-[var(--dd-accent-cyan)]/20">
                    <Upload className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
                    <span>Choose Local Image (PNG / JPG / WebP)</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLocalMediaUpload}
                      className="sr-only"
                    />
                  </label>
                  {mediaError && (
                    <p className="font-mono text-[0.7rem] text-[var(--dd-status-critical)]">
                      {mediaError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Spatial Interactive Evidence Wall */}
        <InvestigationEvidenceWall
          caseItem={caseItem}
          isDatasetMatched={isDatasetMatched}
          profile={profile}
          stats={stats}
          insights={insights}
          prefs={prefs}
          onUpdatePrefs={onUpdatePrefs}
          selectedNodeId={selectedNodeId}
          selectedRelationshipId={selectedRelationshipId}
          onSelectNode={(id) => onSelectNode?.(id)}
          onSelectRelationship={(id) => onSelectRelationship?.(id)}
          onSavePositions={onSavePositions}
          onSaveViewport={onSaveViewport}
          onOpenConnectModal={onOpenConnectModal}
        />

        {/* Attached Evidence List */}
        {caseItem.evidence.length === 0 ? (
          <div
            data-testid="case-evidence-empty"
            className="rounded-[var(--dd-radius-sm)] border border-dashed border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)]/60 p-5 text-center text-[0.8125rem] text-[var(--dd-text-secondary)]"
          >
            No evidence items attached yet. Use{' '}
            <span className="font-medium text-[var(--dd-text-primary)]">
              Add Evidence
            </span>{' '}
            to reference deterministic findings, columns, statistical summaries,
            or visualization charts.
          </div>
        ) : (
          <div className="divide-y divide-[var(--dd-border-subtle)] rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)]/70">
            {caseItem.evidence.map((item) => {
              const typeMeta =
                EVIDENCE_TYPE_META[item.type as CaseEvidenceType] ??
                EVIDENCE_TYPE_META.finding;
              const canNavigate =
                isDatasetMatched && isSafeCaseDestinationUrl(item.destinationUrl);
              const isSelected = selectedEvidenceId === item.id;

              return (
                <article
                  key={item.id}
                  data-testid={`evidence-item-${item.id}`}
                  data-evidence-type={item.type}
                  onClick={() => {
                    onSelectRelationship?.(null);
                    onSelectNode?.(item.id);
                  }}
                  className={cn(
                    'flex cursor-pointer flex-col gap-2.5 px-4 py-3.5 transition-colors sm:flex-row sm:items-start sm:justify-between',
                    isSelected
                      ? 'bg-[var(--dd-accent-cyan-dim)]/50'
                      : 'hover:bg-[var(--dd-surface-primary)]/40',
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)] dd-tabular">
                      <span className="font-semibold text-[var(--dd-status-verified)]">
                        VERIFIED · {typeMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Ref: {item.sourceRef}</span>
                      <span aria-hidden="true">·</span>
                      <span>Added {formatCaseTimestamp(item.addedAt)}</span>
                    </div>

                    <h4 className="text-[0.875rem] font-semibold text-[var(--dd-text-primary)]">
                      {item.title}
                    </h4>

                    <p className="text-[0.8125rem] leading-relaxed text-[var(--dd-text-secondary)]">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {canNavigate ? (
                      <Link
                        to={item.destinationUrl}
                        className="inline-flex items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-accent-cyan)] transition-colors hover:border-[var(--dd-accent-cyan-border)] whitespace-nowrap"
                      >
                        <span>{typeMeta.actionLabel}</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    ) : (
                      <span className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)]">
                        Previous dataset ref
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveEvidence(item.id);
                      }}
                      aria-label={`Remove evidence ${item.title}`}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] px-2 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-muted)] transition-colors hover:border-[var(--dd-status-anomaly-border)] hover:text-[var(--dd-status-anomaly)] whitespace-nowrap"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
