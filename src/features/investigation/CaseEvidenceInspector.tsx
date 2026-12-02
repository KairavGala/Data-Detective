import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Cpu,
  Edit3,
  GitBranch,
  Info,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { isSafeCaseDestinationUrl } from '@/engine/cases';
import type {
  CaseEvidenceItem,
  CaseEvidenceType,
  DatasetInsight,
  EvidenceRelationship,
  InvestigationCase,
} from '@/types';
import { cn, formatCount } from '@/utils';
import {
  EVIDENCE_TYPE_META,
  NOTE_TYPE_META,
  formatCaseTimestamp,
} from './caseLabels';
import {
  RELATIONSHIP_COLOR_META,
  RELATIONSHIP_TYPE_META,
  STRENGTH_META,
} from './wallPreferences';

interface CaseEvidenceInspectorProps {
  readonly caseItem: InvestigationCase;
  readonly isDatasetMatched: boolean;
  readonly insights: readonly DatasetInsight[];
  readonly selectedNodeId: string | null;
  readonly selectedRelationshipId: string | null;
  readonly onSelectNode: (nodeId: string | null) => void;
  readonly onSelectRelationship: (relationshipId: string | null) => void;
  readonly onUpdateEvidence: (
    evidenceId: string,
    updates: { readonly title?: string; readonly description?: string },
  ) => void;
  readonly onRemoveEvidence: (evidenceId: string) => void;
  readonly onOpenConnectForNode: (nodeId: string) => void;
  readonly onEditRelationship: (relationship: EvidenceRelationship) => void;
  readonly onRemoveRelationship: (relationshipId: string) => void;
  readonly onAddNoteForEvidence?: (evidenceId: string) => void;
}

/**
 * Contextual Inspector panel on the right side of the Investigation Room.
 * Handles selected Evidence objects, Investigator Notes, AI Cards, and
 * Relationship Strings cleanly while maintaining strict epistemic separation.
 */
export function CaseEvidenceInspector({
  caseItem,
  isDatasetMatched,
  insights,
  selectedNodeId,
  selectedRelationshipId,
  onSelectNode,
  onSelectRelationship,
  onUpdateEvidence,
  onRemoveEvidence,
  onOpenConnectForNode,
  onEditRelationship,
  onRemoveRelationship,
  onAddNoteForEvidence,
}: CaseEvidenceInspectorProps) {
  const [editingEvidence, setEditingEvidence] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [confirmRemoveEvidence, setConfirmRemoveEvidence] = useState(false);
  const [confirmRemoveRel, setConfirmRemoveRel] = useState(false);

  const selectedRelationship =
    selectedRelationshipId
      ? (caseItem.relationships ?? []).find(
          (r) => r.id === selectedRelationshipId,
        ) ?? null
      : null;

  const selectedEvidence: CaseEvidenceItem | null =
    !selectedRelationship && selectedNodeId
      ? caseItem.evidence.find((e) => e.id === selectedNodeId) ?? null
      : !selectedRelationship && !selectedNodeId
        ? (caseItem.evidence[0] ?? null)
        : null;

  const selectedNote =
    !selectedRelationship && selectedNodeId?.startsWith('note:')
      ? caseItem.notes.find((n) => `note:${n.id}` === selectedNodeId) ?? null
      : null;

  const selectedAi =
    !selectedRelationship && selectedNodeId?.startsWith('ai:')
      ? caseItem.aiAnalyses.find((a) => `ai:${a.id}` === selectedNodeId) ?? null
      : null;

  useEffect(() => {
    setEditingEvidence(false);
    setConfirmRemoveEvidence(false);
    setConfirmRemoveRel(false);
    if (selectedEvidence) {
      setTitleDraft(selectedEvidence.title);
      setDescDraft(selectedEvidence.description);
    }
  }, [selectedEvidence?.id, selectedRelationship?.id, selectedNodeId]);

  const selectedInsight = selectedEvidence?.findingId
    ? insights.find((f) => f.id === selectedEvidence.findingId) ?? null
    : null;

  const selectedEvidenceNotes = selectedEvidence
    ? caseItem.notes.filter((note) =>
        note.supportingEvidenceIds.includes(selectedEvidence.id),
      )
    : [];

  const connectedRelationships = selectedNodeId || selectedEvidence
    ? (caseItem.relationships ?? []).filter((rel) => {
        const targetId = selectedNodeId ?? selectedEvidence?.id;
        return rel.sourceId === targetId || rel.targetId === targetId;
      })
    : [];

  const sharedItemsCount = selectedEvidence
    ? caseItem.evidence.filter((other) => {
        if (other.id === selectedEvidence.id) return false;
        const targetCols = new Set([
          ...(selectedEvidence.columnIds ?? []),
          ...(selectedEvidence.chartLink?.xColumnId
            ? [selectedEvidence.chartLink.xColumnId]
            : []),
        ]);
        const otherCols = [
          ...(other.columnIds ?? []),
          ...(other.chartLink?.xColumnId ? [other.chartLink.xColumnId] : []),
        ];
        return otherCols.some((c) => targetCols.has(c));
      }).length
    : 0;

  return (
    <section
      data-testid="case-evidence-inspector"
      aria-label="Selected evidence inspector"
      className="dd-surface-primary relative overflow-hidden"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,var(--dd-accent-cyan),transparent_70%)]"
        aria-hidden="true"
      />
      <div className="flex min-w-0 items-center justify-between gap-2 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/70 px-5 py-3">
        <h3 className="shrink-0 whitespace-nowrap font-mono text-[0.67rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-accent-cyan)]">
          {selectedRelationship ? 'Relationship Inspector' : 'Evidence Inspector'}
        </h3>
        {selectedRelationship ? (
          <span className="truncate font-mono text-[0.65rem] text-[var(--dd-text-muted)]">
            {selectedRelationship.id}
          </span>
        ) : selectedEvidence ? (
          <span
            title={selectedEvidence.sourceRef}
            className="min-w-0 truncate font-mono text-[0.65rem] text-[var(--dd-text-muted)]"
          >
            {selectedEvidence.sourceRef}
          </span>
        ) : null}
      </div>

      {/* 1. SELECTED RELATIONSHIP STRING */}
      {selectedRelationship ? (
        <div
          data-testid="selected-relationship-inspector"
          className="space-y-3.5 p-5"
        >
          {(() => {
            const cMeta = RELATIONSHIP_COLOR_META[selectedRelationship.color];
            const typeLabel =
              selectedRelationship.type === 'custom' &&
              selectedRelationship.customTypeLabel
                ? selectedRelationship.customTypeLabel
                : RELATIONSHIP_TYPE_META[selectedRelationship.type].label;

            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      'rounded-[var(--dd-radius-xs)] border px-2 py-0.5 font-mono text-[0.625rem] font-semibold uppercase',
                      cMeta.badgeClass,
                    )}
                  >
                    {typeLabel} · {cMeta.label}
                  </span>
                  <span className="font-mono text-[0.65rem] text-[var(--dd-text-muted)]">
                    {formatCaseTimestamp(selectedRelationship.updatedAt)}
                  </span>
                </div>

                <h4 className="text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                  {selectedRelationship.title}
                </h4>

                <p className="text-[0.8rem] leading-relaxed text-[var(--dd-text-secondary)]">
                  {selectedRelationship.explanation}
                </p>

                {selectedRelationship.supportingObservations.length > 0 && (
                  <div className="space-y-1 border-t border-[var(--dd-border-subtle)] pt-2">
                    <div className="font-mono text-[0.625rem] uppercase text-[var(--dd-text-muted)]">
                      Supporting Observations
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-[0.76rem] text-[var(--dd-text-secondary)]">
                      {selectedRelationship.supportingObservations.map((obs) => (
                        <li key={obs}>{obs}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <dl className="divide-y divide-[var(--dd-border-subtle)] border-t border-[var(--dd-border-subtle)] font-mono text-[0.72rem] dd-tabular">
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[var(--dd-text-muted)]">Strength</dt>
                    <dd className="text-[var(--dd-text-primary)] font-medium">
                      {STRENGTH_META[selectedRelationship.strength].label}
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[var(--dd-text-muted)]">Confidence</dt>
                    <dd className="text-[var(--dd-text-primary)] font-medium">
                      {selectedRelationship.investigatorConfidence !== null
                        ? `${selectedRelationship.investigatorConfidence}% (Manual)`
                        : 'Unassessed'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="text-[var(--dd-text-muted)]">Provenance</dt>
                    <dd className="text-right text-[var(--dd-accent-manila)]">
                      {selectedRelationship.provenance}
                    </dd>
                  </div>
                </dl>

                <p className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.65rem] text-[var(--dd-text-muted)]">
                  Visual cord categorization only — does not imply automated verification.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onEditRelationship(selectedRelationship)}
                    className="dd-btn-secondary flex-1 cursor-pointer px-3 py-1.5 text-[0.75rem]"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Relationship</span>
                  </button>

                  {!confirmRemoveRel ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveRel(true)}
                      className="dd-btn-critical cursor-pointer px-3 py-1.5 text-[0.75rem]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveRelationship(selectedRelationship.id);
                          onSelectRelationship(null);
                        }}
                        className="cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-critical)] bg-[var(--dd-status-critical)] px-2.5 py-1.5 font-mono text-[0.7rem] font-semibold text-white"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveRel(false)}
                        className="dd-btn-secondary cursor-pointer px-2 py-1.5 text-[0.7rem]"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      ) : selectedNote ? (
        /* 2. SELECTED STICKY NOTE NODE */
        <div className="space-y-3.5 p-5">
          <div className="flex items-center justify-between gap-2 font-mono text-[0.65rem] uppercase">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 font-semibold',
                NOTE_TYPE_META[selectedNote.type].textClass,
              )}
            >
              <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
              {NOTE_TYPE_META[selectedNote.type].epistemicLabel}
            </span>
            <span className="text-[var(--dd-text-muted)]">
              {formatCaseTimestamp(selectedNote.updatedAt)}
            </span>
          </div>
          <p className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-sticky-border)] bg-[var(--dd-sticky-surface)] p-3 text-[0.8125rem] leading-relaxed text-[var(--dd-text-primary)]">
            {selectedNote.text}
          </p>
          <div className="font-mono text-[0.68rem] text-[var(--dd-text-muted)]">
            Connected relationships: {formatCount(connectedRelationships.length)} · Linked evidence:{' '}
            {formatCount(selectedNote.supportingEvidenceIds.length)}
          </div>
          <button
            type="button"
            onClick={() => onOpenConnectForNode(`note:${selectedNote.id}`)}
            className="dd-btn-secondary w-full cursor-pointer px-3 py-1.5 text-[0.75rem]"
          >
            <GitBranch className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
            <span>Create Relationship</span>
          </button>
        </div>
      ) : selectedAi ? (
        /* 3. SELECTED AI HYPOTHESIS ARTIFACT NODE */
        <div className="space-y-3.5 p-5">
          <div className="flex items-center justify-between gap-2 font-mono text-[0.65rem] uppercase text-[var(--dd-accent-cyan)]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              AI Interpretation (Unverified)
            </span>
            <span className="text-[var(--dd-text-muted)]">{selectedAi.model}</span>
          </div>
          <p className="text-[0.8rem] leading-relaxed text-[var(--dd-text-secondary)]">
            {selectedAi.data.evidenceAssessment}
          </p>
          <button
            type="button"
            onClick={() => onOpenConnectForNode(`ai:${selectedAi.id}`)}
            className="dd-btn-secondary w-full cursor-pointer px-3 py-1.5 text-[0.75rem]"
          >
            <GitBranch className="h-3.5 w-3.5 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
            <span>Create Relationship</span>
          </button>
        </div>
      ) : !selectedEvidence ? (
        /* 4. EMPTY INSPECTOR */
        <div className="flex items-start gap-2.5 p-5 text-[0.8125rem] text-[var(--dd-text-secondary)]">
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--dd-text-muted)]"
            aria-hidden="true"
          />
          <span>
            Attach or select an item or relationship cord on the Evidence Wall to
            inspect its metrics, provenance, shared-column links, and connected items.
          </span>
        </div>
      ) : (
        /* 5. SELECTED EVIDENCE OBJECT */
        <div className="space-y-3.5 p-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[0.65rem] uppercase tracking-[0.07em]">
              <span className="text-[var(--dd-status-verified)]">
                {(
                  EVIDENCE_TYPE_META[
                    selectedEvidence.type as CaseEvidenceType
                  ] ?? EVIDENCE_TYPE_META.finding
                ).label}
              </span>
              <span className="text-[var(--dd-text-muted)]">
                ID: {selectedEvidence.id}
              </span>
            </div>

            {selectedInsight && (
              <div className="font-mono text-[0.65rem] uppercase text-[var(--dd-accent-amber)]">
                Severity: {selectedInsight.severity} · {selectedInsight.confidence} evidence
              </div>
            )}

            {editingEvidence ? (
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  aria-label="Edit evidence title"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1 text-[0.8125rem] text-[var(--dd-text-primary)]"
                />
                <textarea
                  rows={3}
                  aria-label="Edit evidence description"
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  className="w-full rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[0.78rem] text-[var(--dd-text-primary)]"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateEvidence(selectedEvidence.id, {
                        title: titleDraft,
                        description: descDraft,
                      });
                      setEditingEvidence(false);
                    }}
                    className="dd-btn-primary cursor-pointer px-2.5 py-1 text-[0.72rem]"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingEvidence(false)}
                    className="dd-btn-secondary cursor-pointer px-2.5 py-1 text-[0.72rem]"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h4 className="text-[0.9375rem] font-semibold leading-snug text-[var(--dd-text-primary)]">
                  {selectedEvidence.title}
                </h4>
                <p className="text-[0.8rem] leading-relaxed text-[var(--dd-text-secondary)]">
                  {selectedEvidence.description}
                </p>
              </>
            )}
          </div>

          {selectedInsight && selectedInsight.evidence.length > 0 && (
            <dl className="divide-y divide-[var(--dd-border-subtle)] border-t border-[var(--dd-border-subtle)] pt-1">
              {selectedInsight.evidence.slice(0, 4).map((metric) => (
                <div
                  key={`${selectedEvidence.id}-${metric.label}`}
                  className="flex items-baseline justify-between gap-2 py-1.5 text-[0.75rem]"
                >
                  <dt className="truncate text-[var(--dd-text-muted)]">
                    {metric.label}
                  </dt>
                  <dd className="shrink-0 font-mono font-medium text-[var(--dd-text-primary)] dd-tabular">
                    {metric.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {selectedInsight?.recordAnomalies &&
            selectedInsight.recordAnomalies.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--dd-border-subtle)] pt-2">
                <span className="font-mono text-[0.64rem] uppercase text-[var(--dd-text-muted)]">
                  Associated Records:
                </span>
                {selectedInsight.recordAnomalies.slice(0, 3).map((rec) => (
                  <Link
                    key={`${selectedEvidence.id}-rec-${rec.rowNumber}`}
                    to={`/explorer?row=${rec.rowNumber}`}
                    className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-amber-border)] bg-[var(--dd-accent-amber-dim)] px-1.5 py-0.5 font-mono text-[0.65rem] text-[var(--dd-accent-amber)] hover:text-[var(--dd-text-primary)] dd-tabular"
                  >
                    Row #{formatCount(rec.rowNumber)}
                  </Link>
                ))}
              </div>
            )}

          <div className="space-y-1.5 border-t border-[var(--dd-border-subtle)] pt-2.5 font-mono text-[0.6875rem] dd-tabular">
            <div className="flex items-center justify-between text-[var(--dd-text-muted)]">
              <span>Provenance</span>
              <span className="text-[var(--dd-text-secondary)]">
                {caseItem.datasetFileName} · {formatCaseTimestamp(selectedEvidence.addedAt)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[var(--dd-text-muted)]">
              <span>Shared-column links</span>
              <span className="text-[var(--dd-text-primary)]">
                {formatCount(sharedItemsCount)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[var(--dd-text-muted)]">
              <span>Investigator relationships</span>
              <span className="text-[var(--dd-accent-cyan)]">
                {formatCount(connectedRelationships.length)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[var(--dd-text-muted)]">
              <span>Citing journal notes</span>
              <span className="text-[var(--dd-text-primary)]">
                {formatCount(selectedEvidenceNotes.length)}
              </span>
            </div>
          </div>

          {connectedRelationships.length > 0 && (
            <div className="space-y-1.5 border-t border-[var(--dd-border-subtle)] pt-2">
              <div className="font-mono text-[0.625rem] uppercase text-[var(--dd-text-muted)]">
                Connected Evidence Strings
              </div>
              {connectedRelationships.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => {
                    onSelectNode(null);
                    onSelectRelationship(rel.id);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-left text-[0.72rem] text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
                >
                  <span className="truncate">{rel.title}</span>
                  <span className="ml-2 shrink-0 font-mono text-[0.6rem] uppercase text-[var(--dd-accent-cyan)]">
                    {RELATIONSHIP_TYPE_META[rel.type].label}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Contextual Action Buttons */}
          <div className="space-y-2 border-t border-[var(--dd-border-subtle)] pt-2.5">
            {isDatasetMatched &&
              isSafeCaseDestinationUrl(selectedEvidence.destinationUrl) && (
                <Link
                  to={selectedEvidence.destinationUrl}
                  className="dd-btn-primary w-full justify-between px-3 py-1.5 font-mono text-[0.75rem]"
                >
                  <span>
                    {(
                      EVIDENCE_TYPE_META[
                        selectedEvidence.type as CaseEvidenceType
                      ] ?? EVIDENCE_TYPE_META.finding
                    ).actionLabel}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onOpenConnectForNode(selectedEvidence.id)}
                className="dd-btn-secondary cursor-pointer px-2.5 py-1.5 text-[0.72rem]"
              >
                <GitBranch className="h-3 w-3 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
                <span>Create Link</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingEvidence(true)}
                className="dd-btn-secondary cursor-pointer px-2.5 py-1.5 text-[0.72rem]"
              >
                <Edit3 className="h-3 w-3" aria-hidden="true" />
                <span>Edit Evidence</span>
              </button>
              {onAddNoteForEvidence && (
                <button
                  type="button"
                  onClick={() => onAddNoteForEvidence(selectedEvidence.id)}
                  className="dd-btn-secondary cursor-pointer px-2.5 py-1.5 text-[0.72rem]"
                >
                  <StickyNote className="h-3 w-3 text-[var(--dd-accent-manila)]" aria-hidden="true" />
                  <span>Add Note</span>
                </button>
              )}
              {!confirmRemoveEvidence ? (
                <button
                  type="button"
                  onClick={() => setConfirmRemoveEvidence(true)}
                  className="dd-btn-critical cursor-pointer px-2.5 py-1.5 text-[0.72rem]"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Remove Item</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveEvidence(selectedEvidence.id);
                    onSelectNode(null);
                  }}
                  className="cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-critical)] bg-[var(--dd-status-critical)] px-2.5 py-1.5 font-mono text-[0.7rem] font-semibold text-white"
                >
                  Confirm Remove
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
