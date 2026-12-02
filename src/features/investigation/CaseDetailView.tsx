import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Check,
  Edit3,
  FileText,
  RotateCcw,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import type {
  CreateEvidenceRelationshipInput,
  UpdateEvidenceRelationshipInput,
} from '@/engine/cases';
import type {
  AiBriefGenerationData,
  CaseAiAnalysisRecord,
  CaseEvidenceItem,
  CaseEvidenceType,
  CaseNoteType,
  DatasetInsight,
  DatasetInvestigationSummary,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  EvidenceRelationship,
  EvidenceWallPosition,
  EvidenceWallViewport,
  InvestigationCase,
  InvestigationCasePriority,
  InvestigationCaseStatus,
} from '@/types';
import { cn, formatCount } from '@/utils';
import { CaseAiAnalysisPanel } from './CaseAiAnalysisPanel';
import { CaseEvidenceBoard } from './CaseEvidenceBoard';
import { CaseEvidenceInspector } from './CaseEvidenceInspector';
import { CaseJournalPanel } from './CaseJournalPanel';
import { CaseTimelinePanel } from './CaseTimelinePanel';
import {
  CASE_PRIORITY_META,
  CASE_PRIORITY_ORDER,
  CASE_STATUS_META,
  CASE_STATUS_ORDER,
  EVIDENCE_TYPE_META,
  NOTE_TYPE_META,
  formatCaseTimestamp,
} from './caseLabels';
import {
  ConnectEvidenceModal,
  type ConnectableWallOption,
} from './ConnectEvidenceModal';
import { useEvidenceWallPreferences } from './wallPreferences';

interface CaseDetailViewProps {
  readonly caseItem: InvestigationCase;
  readonly activeDatasetId: string | null;
  readonly activeDatasetFileName: string | null;
  readonly profile: DatasetProfileSummary | null;
  readonly stats: DatasetStatisticalSummary | null;
  readonly investigation: DatasetInvestigationSummary | null;
  readonly existingBrief: {
    readonly datasetId: string;
    readonly profiledAt: number;
    readonly data: AiBriefGenerationData;
  } | null;
  readonly onBackToOverview: () => void;
  readonly onUpdateDetails: (updates: {
    readonly title?: string;
    readonly description?: string;
    readonly conclusion?: string;
  }) => void;
  readonly onChangeStatus: (status: InvestigationCaseStatus) => void;
  readonly onChangePriority: (priority: InvestigationCasePriority) => void;
  readonly onArchive: () => void;
  readonly onReopen: () => void;
  readonly onAddEvidence: (item: CaseEvidenceItem) => boolean;
  readonly onUpdateEvidence: (
    evidenceId: string,
    updates: { readonly title?: string; readonly description?: string },
  ) => void;
  readonly onRemoveEvidence: (evidenceId: string) => void;
  readonly onAddRelationship: (
    input: CreateEvidenceRelationshipInput,
  ) => EvidenceRelationship | null;
  readonly onUpdateRelationship: (
    relationshipId: string,
    updates: UpdateEvidenceRelationshipInput,
  ) => void;
  readonly onRemoveRelationship: (relationshipId: string) => void;
  readonly onSaveWallPositions: (
    positions: Readonly<Record<string, EvidenceWallPosition>>,
  ) => void;
  readonly onSaveWallViewport: (viewport: EvidenceWallViewport) => void;
  readonly onAddNote: (input: {
    readonly type: CaseNoteType;
    readonly text: string;
    readonly supportingEvidenceIds?: readonly string[];
  }) => void;
  readonly onEditNote: (
    noteId: string,
    updates: {
      readonly type?: CaseNoteType;
      readonly text?: string;
      readonly supportingEvidenceIds?: readonly string[];
    },
  ) => void;
  readonly onDeleteNote: (noteId: string) => void;
  readonly onRecordAiAnalysis: (record: CaseAiAnalysisRecord) => boolean;
}

/**
 * Module 09 — Single Investigation Case Dossier Workspace.
 */
export function CaseDetailView({
  caseItem,
  activeDatasetId,
  activeDatasetFileName,
  profile,
  stats,
  investigation,
  existingBrief,
  onBackToOverview,
  onUpdateDetails,
  onChangeStatus,
  onChangePriority,
  onArchive,
  onReopen,
  onAddEvidence,
  onUpdateEvidence,
  onRemoveEvidence,
  onAddRelationship,
  onUpdateRelationship,
  onRemoveRelationship,
  onSaveWallPositions,
  onSaveWallViewport,
  onAddNote,
  onEditNote,
  onDeleteNote,
  onRecordAiAnalysis,
}: CaseDetailViewProps) {
  const { prefs, updatePrefs } = useEvidenceWallPreferences();
  const journalRef = useRef<HTMLDivElement | null>(null);

  const [editingMeta, setEditingMeta] = useState(false);
  const [titleDraft, setTitleDraft] = useState(caseItem.title);
  const [descriptionDraft, setDescriptionDraft] = useState(caseItem.description);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    () => caseItem.evidence[0]?.id ?? null,
  );
  const [selectedRelationshipId, setSelectedRelationshipId] = useState<string | null>(
    null,
  );
  const [noteEvidencePrefillId, setNoteEvidencePrefillId] = useState<string | null>(
    null,
  );
  const [connectModalState, setConnectModalState] = useState<{
    readonly open: boolean;
    readonly sourceId: string | null;
    readonly targetId: string | null;
    readonly editing: EvidenceRelationship | null;
  }>({
    open: false,
    sourceId: null,
    targetId: null,
    editing: null,
  });

  useEffect(() => {
    setTitleDraft(caseItem.title);
    setDescriptionDraft(caseItem.description);
    setEditingMeta(false);
  }, [caseItem.id, caseItem.title, caseItem.description]);

  useEffect(() => {
    if (selectedNodeId) {
      if (selectedNodeId.startsWith('note:')) {
        const nid = selectedNodeId.slice(5);
        if (caseItem.notes.some((n) => n.id === nid)) return;
      } else if (selectedNodeId.startsWith('ai:')) {
        const aid = selectedNodeId.slice(3);
        if (caseItem.aiAnalyses.some((a) => a.id === aid)) return;
      } else if (caseItem.evidence.some((e) => e.id === selectedNodeId)) {
        return;
      }
    }
    setSelectedNodeId(caseItem.evidence[0]?.id ?? null);
  }, [caseItem.aiAnalyses, caseItem.evidence, caseItem.notes, selectedNodeId]);

  const isDatasetMatched =
    activeDatasetId !== null && caseItem.datasetId === activeDatasetId;
  const statusMeta = CASE_STATUS_META[caseItem.status];
  const priorityMeta = CASE_PRIORITY_META[caseItem.priority];
  const insights: readonly DatasetInsight[] = isDatasetMatched
    ? (investigation?.insights ?? [])
    : [];

  const connectableOptions = useMemo<readonly ConnectableWallOption[]>(() => {
    const opts: ConnectableWallOption[] = [];
    for (const ev of caseItem.evidence) {
      const label =
        EVIDENCE_TYPE_META[ev.type as CaseEvidenceType]?.label ?? 'Evidence';
      opts.push({
        id: ev.id,
        kindLabel: label,
        title: ev.title,
        subtitle: ev.sourceRef,
      });
    }
    for (const note of caseItem.notes) {
      opts.push({
        id: `note:${note.id}`,
        kindLabel: NOTE_TYPE_META[note.type].label,
        title: note.text.slice(0, 65),
        subtitle: `Note · ${formatCaseTimestamp(note.updatedAt)}`,
      });
    }
    for (const ai of caseItem.aiAnalyses.slice(0, 4)) {
      opts.push({
        id: `ai:${ai.id}`,
        kindLabel: 'AI Interpretation',
        title: ai.data.evidenceAssessment.slice(0, 65),
        subtitle: `${ai.model} · unverified`,
      });
    }
    return opts;
  }, [caseItem.aiAnalyses, caseItem.evidence, caseItem.notes]);

  const handleSaveMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleDraft.trim()) return;
    onUpdateDetails({
      title: titleDraft.trim(),
      description: descriptionDraft.trim(),
    });
    setEditingMeta(false);
  };

  return (
    <div
      data-testid="investigation-case-detail"
      data-case-id={caseItem.id}
      className="dd-anim-file-enter space-y-6"
    >
      {/* Breadcrumb & Case Action Header */}
      <section className="dd-surface-primary relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_65%)]"
          aria-hidden="true"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            data-testid="back-to-overview-button"
            onClick={onBackToOverview}
            className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[0.75rem] font-medium text-[var(--dd-accent-cyan)] transition-colors hover:text-[var(--dd-accent-cyan-hover)] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Investigation Overview</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <DossierLabel
              code={caseItem.id}
              label={caseItem.archived ? 'Archived Case' : 'Active Case Dossier'}
            />
            <StatusIndicator
              tone={
                caseItem.archived
                  ? 'neutral'
                  : caseItem.status === 'resolved'
                    ? 'verified'
                    : caseItem.priority === 'critical' ||
                        caseItem.priority === 'high'
                      ? 'warning'
                      : 'analytical'
              }
              label={
                caseItem.archived
                  ? 'Archived'
                  : `${statusMeta.label} · ${priorityMeta.label}`
              }
            />
          </div>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          {/* Previous Dataset Mismatch Warning */}
          {!isDatasetMatched && (
            <div
              role="alert"
              data-testid="case-dataset-mismatch-banner"
              className="flex items-start gap-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-warning-border)] bg-[var(--dd-bg-canvas)]/70 px-4 py-3 text-[0.8125rem] text-[var(--dd-text-secondary)]"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--dd-status-warning)]"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <div className="font-mono text-[0.67rem] font-medium uppercase tracking-[0.07em] text-[var(--dd-status-warning)]">
                  Previous Dataset Case · Identity Mismatch
                </div>
                <p>
                  This case originated from{' '}
                  <strong className="text-[var(--dd-text-primary)]">
                    {caseItem.datasetFileName}
                  </strong>
                  {activeDatasetFileName
                    ? ` (active dataset is ${activeDatasetFileName})`
                    : ' (no active dataset is loaded)'}
                  . Evidence references are preserved unchanged and new
                  findings/AI analysis are locked to prevent cross-dataset mixing.
                </p>
              </div>
            </div>
          )}

          {/* Title & Description (View or Edit Mode) */}
          {editingMeta ? (
            <form onSubmit={handleSaveMeta} className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="edit-case-title"
                  className="font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]"
                >
                  Case Title
                </label>
                <input
                  id="edit-case-title"
                  type="text"
                  required
                  maxLength={140}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 text-[0.9375rem] font-medium text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="edit-case-description"
                  className="font-mono text-[0.67rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]"
                >
                  Case Description
                </label>
                <textarea
                  id="edit-case-description"
                  rows={2}
                  maxLength={500}
                  value={descriptionDraft}
                  onChange={(e) => setDescriptionDraft(e.target.value)}
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 text-[0.84375rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3.5 py-1.5 font-mono text-[0.75rem] font-semibold text-[var(--dd-text-inverse)] transition-colors hover:bg-[var(--dd-accent-cyan-hover)]"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Changes</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(caseItem.title);
                    setDescriptionDraft(caseItem.description);
                    setEditingMeta(false);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-3 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-secondary)] hover:text-[var(--dd-text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 space-y-1.5">
                <h2 className="text-[1.25rem] font-semibold tracking-[-0.02em] text-[var(--dd-text-primary)]">
                  {caseItem.title}
                </h2>
                <p className="max-w-3xl text-[0.875rem] leading-relaxed text-[var(--dd-text-secondary)]">
                  {caseItem.description ||
                    'No short description recorded yet. Edit case details to define the investigation scope.'}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
                  <span>Dataset: {caseItem.datasetFileName}</span>
                  <span aria-hidden="true">·</span>
                  <span>Created {formatCaseTimestamp(caseItem.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {formatCaseTimestamp(caseItem.updatedAt)}</span>
                </div>
              </div>

              {/* Case Lifecycle Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {isDatasetMatched && (
                  <Link
                    to={`/reports?source=case&caseId=${encodeURIComponent(caseItem.id)}`}
                    data-testid="case-create-report-link"
                    className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3 py-1.5 font-mono text-[0.75rem] font-semibold text-[var(--dd-text-inverse)] transition-colors hover:bg-[var(--dd-accent-cyan-hover)] whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Create Report</span>
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => setEditingMeta(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-3 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] whitespace-nowrap"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Details</span>
                </button>

                <select
                  aria-label="Case status"
                  value={caseItem.status}
                  onChange={(e) =>
                    onChangeStatus(e.target.value as InvestigationCaseStatus)
                  }
                  className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                >
                  {CASE_STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>
                      Status: {CASE_STATUS_META[s].label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Case priority"
                  value={caseItem.priority}
                  onChange={(e) =>
                    onChangePriority(e.target.value as InvestigationCasePriority)
                  }
                  className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] outline-none transition-colors focus:border-[var(--dd-accent-cyan-border)]"
                >
                  {CASE_PRIORITY_ORDER.map((p) => (
                    <option key={p} value={p}>
                      Priority: {CASE_PRIORITY_META[p].label}
                    </option>
                  ))}
                </select>

                {caseItem.archived ? (
                  <button
                    type="button"
                    onClick={onReopen}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-3 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] transition-colors hover:bg-[var(--dd-accent-cyan)]/20 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reopen Case</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onArchive}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] px-3 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-status-warning-border)] hover:text-[var(--dd-text-primary)] whitespace-nowrap"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Archive Case</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main 2-Column Case Dossier Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <CaseEvidenceBoard
            caseItem={caseItem}
            isDatasetMatched={isDatasetMatched}
            profile={isDatasetMatched ? profile : null}
            stats={isDatasetMatched ? stats : null}
            insights={insights}
            prefs={prefs}
            onUpdatePrefs={updatePrefs}
            selectedNodeId={selectedNodeId}
            selectedRelationshipId={selectedRelationshipId}
            onSelectNode={setSelectedNodeId}
            onSelectRelationship={setSelectedRelationshipId}
            onAddEvidence={onAddEvidence}
            onRemoveEvidence={onRemoveEvidence}
            onSavePositions={onSaveWallPositions}
            onSaveViewport={onSaveWallViewport}
            onOpenConnectModal={(src, tgt) =>
              setConnectModalState({
                open: true,
                sourceId: src ?? null,
                targetId: tgt ?? null,
                editing: null,
              })
            }
          />

          <div ref={journalRef}>
            <CaseJournalPanel
              caseItem={caseItem}
              preselectedEvidenceId={noteEvidencePrefillId}
              onFocusNoteOnWall={(noteWallId) => {
                setSelectedRelationshipId(null);
                setSelectedNodeId(noteWallId);
              }}
              onAddNote={onAddNote}
              onEditNote={onEditNote}
              onDeleteNote={onDeleteNote}
              onUpdateConclusion={(conclusion) => onUpdateDetails({ conclusion })}
            />
          </div>

          <CaseAiAnalysisPanel
            caseItem={caseItem}
            isDatasetMatched={isDatasetMatched}
            profile={isDatasetMatched ? profile : null}
            stats={isDatasetMatched ? stats : null}
            investigation={isDatasetMatched ? investigation : null}
            existingBrief={isDatasetMatched ? existingBrief : null}
            onRecordAnalysis={onRecordAiAnalysis}
            onSaveHypothesisDraft={(text) =>
              onAddNote({ type: 'hypothesis', text })
            }
          />
        </div>

        <aside className="space-y-6 lg:col-span-4">
          {/* Contextual Evidence & Relationship Inspector */}
          <CaseEvidenceInspector
            caseItem={caseItem}
            isDatasetMatched={isDatasetMatched}
            insights={insights}
            selectedNodeId={selectedNodeId}
            selectedRelationshipId={selectedRelationshipId}
            onSelectNode={setSelectedNodeId}
            onSelectRelationship={setSelectedRelationshipId}
            onUpdateEvidence={onUpdateEvidence}
            onRemoveEvidence={onRemoveEvidence}
            onOpenConnectForNode={(nodeId) =>
              setConnectModalState({
                open: true,
                sourceId: nodeId,
                targetId: null,
                editing: null,
              })
            }
            onEditRelationship={(rel) =>
              setConnectModalState({
                open: true,
                sourceId: rel.sourceId,
                targetId: rel.targetId,
                editing: rel,
              })
            }
            onRemoveRelationship={onRemoveRelationship}
            onAddNoteForEvidence={(evId) => {
              setNoteEvidencePrefillId(evId);
              journalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />

          {/* Case Telemetry Summary */}
          <section className="dd-surface-primary overflow-hidden">
            <div className="border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-5 py-3">
              <h3 className="font-mono text-[0.67rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
                Case Summary
              </h3>
            </div>
            <dl className="grid grid-cols-2 divide-x divide-y divide-[var(--dd-border-subtle)] font-mono text-[0.75rem] dd-tabular">
              <div className="px-4 py-3">
                <dt className="text-[0.625rem] uppercase text-[var(--dd-text-muted)]">
                  Status
                </dt>
                <dd className={cn('mt-0.5 font-semibold', statusMeta.textClass)}>
                  {statusMeta.label}
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-[0.625rem] uppercase text-[var(--dd-text-muted)]">
                  Priority
                </dt>
                <dd className={cn('mt-0.5 font-semibold', priorityMeta.textClass)}>
                  {priorityMeta.label}
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-[0.625rem] uppercase text-[var(--dd-text-muted)]">
                  Findings Linked
                </dt>
                <dd className="mt-0.5 text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                  {formatCount(caseItem.findingIds.length)}
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-[0.625rem] uppercase text-[var(--dd-text-muted)]">
                  Evidence Items
                </dt>
                <dd className="mt-0.5 text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                  {formatCount(caseItem.evidence.length)}
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-[0.625rem] uppercase text-[var(--dd-text-muted)]">
                  Strings Linked
                </dt>
                <dd className="mt-0.5 text-[0.9375rem] font-semibold text-[var(--dd-accent-cyan)]">
                  {formatCount((caseItem.relationships ?? []).length)}
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-[0.625rem] uppercase text-[var(--dd-text-muted)]">
                  Journal Notes
                </dt>
                <dd className="mt-0.5 text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                  {formatCount(caseItem.notes.length)}
                </dd>
              </div>
            </dl>
          </section>

          <CaseTimelinePanel timeline={caseItem.timeline} />
        </aside>
      </div>

      {/* 4-Stage Forensic Relationship Builder Modal */}
      <ConnectEvidenceModal
        open={connectModalState.open}
        caseId={caseItem.id}
        options={connectableOptions}
        initialSourceId={connectModalState.sourceId}
        initialTargetId={connectModalState.targetId}
        editingRelationship={connectModalState.editing}
        onClose={() =>
          setConnectModalState({
            open: false,
            sourceId: null,
            targetId: null,
            editing: null,
          })
        }
        onEstablish={(input) => {
          const created = onAddRelationship(input);
          if (created) {
            setSelectedNodeId(null);
            setSelectedRelationshipId(created.id);
          }
        }}
        onUpdate={(relId, updates) => {
          onUpdateRelationship(relId, updates);
        }}
      />
    </div>
  );
}
