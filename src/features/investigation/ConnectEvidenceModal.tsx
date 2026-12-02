import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  GitBranch,
  Link2,
  Plus,
  X,
} from 'lucide-react';
import type {
  CreateEvidenceRelationshipInput,
  UpdateEvidenceRelationshipInput,
} from '@/engine/cases';
import type {
  EvidenceRelationship,
  EvidenceRelationshipColor,
  EvidenceRelationshipType,
  RelationshipEvidenceStrength,
} from '@/types';
import { cn } from '@/utils';
import {
  RELATIONSHIP_COLOR_META,
  RELATIONSHIP_COLOR_ORDER,
  RELATIONSHIP_TYPE_META,
  RELATIONSHIP_TYPE_ORDER,
  STRENGTH_META,
} from './wallPreferences';

export interface ConnectableWallOption {
  readonly id: string;
  readonly kindLabel: string;
  readonly title: string;
  readonly subtitle: string;
}

interface ConnectEvidenceModalProps {
  readonly open: boolean;
  readonly caseId: string;
  readonly options: readonly ConnectableWallOption[];
  readonly initialSourceId?: string | null;
  readonly initialTargetId?: string | null;
  readonly editingRelationship?: EvidenceRelationship | null;
  readonly onClose: () => void;
  readonly onEstablish: (input: CreateEvidenceRelationshipInput) => void;
  readonly onUpdate?: (
    relationshipId: string,
    updates: UpdateEvidenceRelationshipInput,
  ) => void;
}

type BuilderStage = 1 | 2 | 3 | 4;

/**
 * 4-Stage Forensic Relationship Builder (Stitch `05_connect_evidence` workflow):
 * Stage 1: Select relationship type & visual color category
 * Stage 2: Document reasoning, supporting observations, strength, optional confidence
 * Stage 3: Review endpoints, reasoning, color & provenance
 * Stage 4: Establish connection cleanly inside InvestigationCase
 */
export function ConnectEvidenceModal({
  open,
  caseId,
  options,
  initialSourceId = null,
  initialTargetId = null,
  editingRelationship = null,
  onClose,
  onEstablish,
  onUpdate,
}: ConnectEvidenceModalProps) {
  const isEditing = Boolean(editingRelationship);
  const [stage, setStage] = useState<BuilderStage>(1);

  const [sourceId, setSourceId] = useState<string>('');
  const [targetId, setTargetId] = useState<string>('');
  const [relType, setRelType] = useState<EvidenceRelationshipType>('correlates_with');
  const [customLabel, setCustomLabel] = useState('');
  const [color, setColor] = useState<EvidenceRelationshipColor>('cyan');
  const [title, setTitle] = useState('');
  const [explanation, setExplanation] = useState('');
  const [observations, setObservations] = useState<string[]>([]);
  const [obsDraft, setObsDraft] = useState('');
  const [strength, setStrength] = useState<RelationshipEvidenceStrength>('moderate');
  const [confidenceRated, setConfidenceRated] = useState(false);
  const [confidenceVal, setConfidenceVal] = useState<number>(70);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingRelationship) {
      setStage(1);
      setSourceId(editingRelationship.sourceId);
      setTargetId(editingRelationship.targetId);
      setRelType(editingRelationship.type);
      setCustomLabel(editingRelationship.customTypeLabel ?? '');
      setColor(editingRelationship.color);
      setTitle(editingRelationship.title);
      setExplanation(editingRelationship.explanation);
      setObservations([...editingRelationship.supportingObservations]);
      setStrength(editingRelationship.strength);
      setConfidenceRated(editingRelationship.investigatorConfidence !== null);
      setConfidenceVal(editingRelationship.investigatorConfidence ?? 70);
      setObsDraft('');
      return;
    }

    const fallbackSource =
      initialSourceId && options.some((o) => o.id === initialSourceId)
        ? initialSourceId
        : (options[0]?.id ?? '');
    const fallbackTarget =
      initialTargetId &&
      initialTargetId !== fallbackSource &&
      options.some((o) => o.id === initialTargetId)
        ? initialTargetId
        : (options.find((o) => o.id !== fallbackSource)?.id ?? '');

    setStage(1);
    setSourceId(fallbackSource);
    setTargetId(fallbackTarget);
    setRelType('correlates_with');
    setCustomLabel('');
    setColor(RELATIONSHIP_TYPE_META.correlates_with.defaultColor);
    setTitle('');
    setExplanation('');
    setObservations([]);
    setObsDraft('');
    setStrength('moderate');
    setConfidenceRated(false);
    setConfidenceVal(70);
  }, [open, editingRelationship, initialSourceId, initialTargetId, options]);

  if (!open) return null;

  const sourceOption = options.find((o) => o.id === sourceId) ?? null;
  const targetOption = options.find((o) => o.id === targetId) ?? null;
  const typeMeta = RELATIONSHIP_TYPE_META[relType];
  const colorMeta = RELATIONSHIP_COLOR_META[color];
  const displayTypeLabel =
    relType === 'custom' && customLabel.trim()
      ? customLabel.trim()
      : typeMeta.label;

  const handleSelectType = (nextType: EvidenceRelationshipType) => {
    setRelType(nextType);
    if (!isEditing) {
      setColor(RELATIONSHIP_TYPE_META[nextType].defaultColor);
    }
  };

  const handleAddObservation = () => {
    const clean = obsDraft.trim();
    if (!clean) return;
    if (!observations.includes(clean) && observations.length < 12) {
      setObservations((prev) => [...prev, clean]);
    }
    setObsDraft('');
  };

  const handleNextStage = () => {
    setErrorMsg(null);
    if (stage === 1) {
      if (!sourceOption || !targetOption) {
        setErrorMsg('Select two valid evidence objects from this case.');
        return;
      }
      if (sourceId === targetId) {
        setErrorMsg('Source and target must be two distinct evidence objects.');
        return;
      }
      if (relType === 'custom' && !customLabel.trim()) {
        setErrorMsg('Enter a custom relationship label.');
        return;
      }
      if (!title.trim()) {
        setTitle(`${displayTypeLabel}: ${sourceOption.title.slice(0, 45)}`);
      }
      setStage(2);
      return;
    }

    if (stage === 2) {
      if (!title.trim()) {
        setErrorMsg('Provide a relationship title.');
        return;
      }
      if (!explanation.trim()) {
        setErrorMsg('Document an investigator explanation for this link.');
        return;
      }
      setStage(3);
      return;
    }

    if (stage === 3) {
      try {
        if (isEditing && editingRelationship && onUpdate) {
          onUpdate(editingRelationship.id, {
            type: relType,
            customTypeLabel: relType === 'custom' ? customLabel.trim() : undefined,
            title: title.trim(),
            explanation: explanation.trim(),
            supportingObservations: observations,
            strength,
            investigatorConfidence: confidenceRated ? confidenceVal : null,
            color,
          });
        } else {
          onEstablish({
            sourceId,
            targetId,
            type: relType,
            customTypeLabel: relType === 'custom' ? customLabel.trim() : undefined,
            title: title.trim(),
            explanation: explanation.trim(),
            supportingObservations: observations,
            strength,
            investigatorConfidence: confidenceRated ? confidenceVal : null,
            color,
          });
        }
        setStage(4);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to establish relationship.',
        );
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-evidence-modal-title"
      data-testid="connect-evidence-modal"
      className="fixed inset-0 z-[var(--dd-z-modal)] flex items-center justify-center bg-[var(--dd-surface-overlay)] p-4 backdrop-blur-[2px]"
    >
      <div className="dd-surface-elevated flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden border-[var(--dd-border-strong)] bg-[var(--dd-surface-primary)]">
        {/* Top Modal Header + 4-Stage Stepper */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]">
              <GitBranch className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[0.625rem] uppercase tracking-[0.09em] text-[var(--dd-text-muted)]">
                {caseId} // FORENSIC RELATIONSHIP BUILDER
              </div>
              <h3
                id="connect-evidence-modal-title"
                className="truncate text-[1rem] font-semibold text-[var(--dd-text-primary)]"
              >
                {isEditing
                  ? 'Edit Evidence Relationship'
                  : 'Connect Evidence Objects'}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[0.65rem]">
            {(
              [
                [1, '1. Type'],
                [2, '2. Reasoning'],
                [3, '3. Review'],
                [4, '4. Established'],
              ] as const
            ).map(([stepNum, label]) => {
              const active = stage === stepNum;
              const done = stage > stepNum || stage === 4;
              return (
                <button
                  key={stepNum}
                  type="button"
                  disabled={stepNum === 4 || (stepNum > stage && stage !== 4)}
                  onClick={() => {
                    if (stepNum < stage && stage !== 4) {
                      setStage(stepNum as BuilderStage);
                    }
                  }}
                  className={cn(
                    'rounded-[var(--dd-radius-sm)] border px-2 py-1 transition-colors whitespace-nowrap',
                    active
                      ? 'border-[var(--dd-accent-cyan)] bg-[var(--dd-accent-cyan)] font-semibold text-[var(--dd-text-inverse)]'
                      : done
                        ? 'border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] text-[var(--dd-status-verified)]'
                        : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-muted)]',
                  )}
                >
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close relationship builder"
              className="ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-elevated)] hover:text-[var(--dd-text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Endpoint Pair Visual Preview Bridge */}
          <div className="grid grid-cols-1 items-center gap-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] p-4 md:grid-cols-11">
            <div className="space-y-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)] p-3 md:col-span-4">
              <div className="flex items-center justify-between gap-2 font-mono text-[0.6rem] uppercase tracking-[0.07em] text-[var(--dd-accent-cyan)]">
                <span>Source Artifact</span>
                {sourceOption && <span>{sourceOption.kindLabel}</span>}
              </div>
              {isEditing ? (
                <div className="truncate text-[0.8125rem] font-semibold text-[var(--dd-text-primary)]">
                  {sourceOption?.title ?? sourceId}
                </div>
              ) : (
                <select
                  aria-label="Source evidence object"
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  className="w-full rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2 py-1 text-[0.78rem] text-[var(--dd-text-primary)]"
                >
                  {options.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      [{opt.kindLabel}] {opt.title}
                    </option>
                  ))}
                </select>
              )}
              {sourceOption && (
                <p className="truncate font-mono text-[0.65rem] text-[var(--dd-text-muted)]">
                  {sourceOption.subtitle}
                </p>
              )}
            </div>

            <div className="flex flex-col items-center justify-center gap-1 md:col-span-3">
              <div className="flex w-full items-center justify-center gap-2">
                <span
                  className="h-0.5 flex-1 border-t-2 border-dashed"
                  style={{ borderColor: colorMeta.strokeHex }}
                />
                <span
                  className={cn(
                    'rounded-[var(--dd-radius-xs)] border px-2 py-0.5 font-mono text-[0.625rem] font-semibold uppercase tracking-[0.05em]',
                    colorMeta.badgeClass,
                  )}
                >
                  {displayTypeLabel}
                </span>
                <span
                  className="h-0.5 flex-1 border-t-2 border-dashed"
                  style={{ borderColor: colorMeta.strokeHex }}
                />
              </div>
              <span className="font-mono text-[0.58rem] text-[var(--dd-text-muted)]">
                Visual category only
              </span>
            </div>

            <div className="space-y-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)] p-3 md:col-span-4">
              <div className="flex items-center justify-between gap-2 font-mono text-[0.6rem] uppercase tracking-[0.07em] text-[var(--dd-accent-manila)]">
                <span>Target Artifact</span>
                {targetOption && <span>{targetOption.kindLabel}</span>}
              </div>
              {isEditing ? (
                <div className="truncate text-[0.8125rem] font-semibold text-[var(--dd-text-primary)]">
                  {targetOption?.title ?? targetId}
                </div>
              ) : (
                <select
                  aria-label="Target evidence object"
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="w-full rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2 py-1 text-[0.78rem] text-[var(--dd-text-primary)]"
                >
                  {options.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      [{opt.kindLabel}] {opt.title}
                    </option>
                  ))}
                </select>
              )}
              {targetOption && (
                <p className="truncate font-mono text-[0.65rem] text-[var(--dd-text-muted)]">
                  {targetOption.subtitle}
                </p>
              )}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-critical-border)] bg-[var(--dd-status-critical-dim)] px-3.5 py-2 text-[0.8rem] text-[var(--dd-status-critical)]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* STAGE 1: RELATIONSHIP TYPE & CORD COLOR */}
          {stage === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[0.68rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
                    Stage 1 · Select Relationship Type
                  </span>
                  <span className="font-mono text-[0.65rem] text-[var(--dd-text-muted)]">
                    8 standardized investigative categories
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Relationship type"
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
                >
                  {RELATIONSHIP_TYPE_ORDER.map((typeKey) => {
                    const meta = RELATIONSHIP_TYPE_META[typeKey];
                    const selected = relType === typeKey;
                    return (
                      <button
                        key={typeKey}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => handleSelectType(typeKey)}
                        className={cn(
                          'cursor-pointer rounded-[var(--dd-radius-sm)] border p-3 text-left transition-colors',
                          selected
                            ? 'border-[var(--dd-accent-cyan)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)]'
                            : 'border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)]',
                        )}
                      >
                        <div className="text-[0.8125rem] font-semibold">
                          {meta.label}
                        </div>
                        <div className="mt-1 text-[0.7rem] text-[var(--dd-text-muted)]">
                          {meta.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {relType === 'custom' && (
                  <div className="pt-1">
                    <label className="block font-mono text-[0.65rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                      Custom Relationship Label
                      <input
                        type="text"
                        maxLength={48}
                        value={customLabel}
                        onChange={(e) => setCustomLabel(e.target.value)}
                        placeholder="e.g., Shares Account Prefix"
                        className="mt-1 w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)]"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-[var(--dd-border-subtle)] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[0.68rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
                    String Visual Category
                  </span>
                  <span className="font-mono text-[0.65rem] text-[var(--dd-accent-amber)]">
                    Colour categorizes visually only — never implies proof
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {RELATIONSHIP_COLOR_ORDER.map((cKey) => {
                    const cMeta = RELATIONSHIP_COLOR_META[cKey];
                    const selected = color === cKey;
                    return (
                      <button
                        key={cKey}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setColor(cKey)}
                        className={cn(
                          'flex cursor-pointer items-center gap-2.5 rounded-[var(--dd-radius-sm)] border p-2.5 text-left transition-colors',
                          selected
                            ? 'border-[var(--dd-accent-cyan)] bg-[var(--dd-surface-elevated)]'
                            : 'border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)] hover:border-[var(--dd-border-strong)]',
                        )}
                      >
                        <span
                          className={cn(
                            'h-3 w-3 shrink-0 rounded-full',
                            cMeta.dotClass,
                          )}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="font-mono text-[0.75rem] font-semibold text-[var(--dd-text-primary)]">
                            {cMeta.label}
                          </div>
                          <div className="truncate text-[0.68rem] text-[var(--dd-text-muted)]">
                            {cMeta.meaning}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STAGE 2: DOCUMENT REASONING & TELEMETRY */}
          {stage === 2 && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-3.5 lg:col-span-7">
                <div>
                  <label
                    htmlFor="rel-title-input"
                    className="block font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]"
                  >
                    Relationship Title
                  </label>
                  <input
                    id="rel-title-input"
                    type="text"
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Concise statement of how these two items relate"
                    className="mt-1 w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 text-[0.84rem] text-[var(--dd-text-primary)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rel-explanation-input"
                    className="block font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]"
                  >
                    Investigator Explanation &amp; Reasoning
                  </label>
                  <textarea
                    id="rel-explanation-input"
                    rows={4}
                    maxLength={1200}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Explain the analytical or factual reasoning connecting source and target…"
                    className="mt-1 w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 text-[0.84rem] text-[var(--dd-text-primary)]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
                    Supporting Observations
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={200}
                      aria-label="Add supporting observation"
                      value={obsDraft}
                      onChange={(e) => setObsDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddObservation();
                        }
                      }}
                      placeholder="Add short observed fact (optional)"
                      className="flex-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-1.5 text-[0.8rem] text-[var(--dd-text-primary)]"
                    />
                    <button
                      type="button"
                      onClick={handleAddObservation}
                      className="dd-btn-secondary cursor-pointer px-3 py-1.5 text-[0.75rem]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add</span>
                    </button>
                  </div>
                  {observations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {observations.map((obs) => (
                        <span
                          key={obs}
                          className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2 py-1 text-[0.72rem] text-[var(--dd-text-secondary)]"
                        >
                          <span>{obs}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setObservations((prev) =>
                                prev.filter((item) => item !== obs),
                              )
                            }
                            aria-label={`Remove observation ${obs}`}
                            className="cursor-pointer text-[var(--dd-text-muted)] hover:text-[var(--dd-status-critical)]"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)] p-4 lg:col-span-5">
                <div className="space-y-2">
                  <div className="font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
                    Evidence Strength
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['weak', 'moderate', 'strong'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        aria-pressed={strength === level}
                        onClick={() => setStrength(level)}
                        className={cn(
                          'cursor-pointer rounded-[var(--dd-radius-sm)] border py-1.5 font-mono text-[0.72rem] font-medium transition-colors',
                          strength === level
                            ? 'border-[var(--dd-accent-cyan)] bg-[var(--dd-accent-cyan)] font-semibold text-[var(--dd-text-inverse)]'
                            : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)]',
                        )}
                      >
                        {STRENGTH_META[level].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-[var(--dd-border-subtle)] pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
                      Investigator Confidence
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[0.68rem] text-[var(--dd-text-secondary)]">
                      <input
                        type="checkbox"
                        checked={confidenceRated}
                        onChange={(e) => setConfidenceRated(e.target.checked)}
                      />
                      <span>Rate manually</span>
                    </label>
                  </div>

                  {confidenceRated ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between font-mono text-[0.78rem] text-[var(--dd-status-verified)] dd-tabular">
                        <span>Self-assessed certainty</span>
                        <span>{confidenceVal}%</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        step={5}
                        aria-label="Investigator confidence percentage"
                        value={confidenceVal}
                        onChange={(e) =>
                          setConfidenceVal(Number(e.target.value))
                        }
                        className="w-full accent-[var(--dd-accent-cyan)]"
                      />
                    </div>
                  ) : (
                    <p className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] px-2.5 py-2 font-mono text-[0.68rem] text-[var(--dd-text-muted)]">
                      Unassessed — leave unrated or enable manual rating. Never
                      auto-generated.
                    </p>
                  )}

                  <p className="text-[0.7rem] leading-relaxed text-[var(--dd-text-muted)]">
                    Epistemic boundary: Manual investigator assessment is
                    recorded separately from deterministic statistics and AI
                    interpretations.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 3: REVIEW BEFORE COMMITTING */}
          {stage === 3 && (
            <div
              data-testid="relationship-review-stage"
              className="space-y-4 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dd-border-subtle)] pb-2.5">
                <span className="font-mono text-[0.68rem] uppercase tracking-[0.08em] text-[var(--dd-accent-cyan)]">
                  Stage 3 · Review Relationship Dossier Entry
                </span>
                <span
                  className={cn(
                    'rounded-[var(--dd-radius-xs)] border px-2 py-0.5 font-mono text-[0.65rem] font-semibold uppercase',
                    colorMeta.badgeClass,
                  )}
                >
                  {displayTypeLabel} ({colorMeta.label})
                </span>
              </div>

              <div className="space-y-2">
                <h4 className="text-[1rem] font-semibold text-[var(--dd-text-primary)]">
                  {title}
                </h4>
                <p className="text-[0.84rem] leading-relaxed text-[var(--dd-text-secondary)]">
                  {explanation}
                </p>
              </div>

              {observations.length > 0 && (
                <div className="space-y-1">
                  <div className="font-mono text-[0.625rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                    Supporting Observations ({observations.length})
                  </div>
                  <ul className="list-disc space-y-1 pl-5 text-[0.78rem] text-[var(--dd-text-secondary)]">
                    {observations.map((obs) => (
                      <li key={obs}>{obs}</li>
                    ))}
                  </ul>
                </div>
              )}

              <dl className="grid grid-cols-1 gap-3 border-t border-[var(--dd-border-subtle)] pt-3 font-mono text-[0.72rem] sm:grid-cols-3 dd-tabular">
                <div>
                  <dt className="text-[var(--dd-text-muted)] uppercase text-[0.625rem]">
                    Strength
                  </dt>
                  <dd className="text-[var(--dd-text-primary)] font-semibold">
                    {STRENGTH_META[strength].label}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--dd-text-muted)] uppercase text-[0.625rem]">
                    Investigator Confidence
                  </dt>
                  <dd className="text-[var(--dd-text-primary)] font-semibold">
                    {confidenceRated ? `${confidenceVal}% (Manual)` : 'Unassessed'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--dd-text-muted)] uppercase text-[0.625rem]">
                    Provenance
                  </dt>
                  <dd className="text-[var(--dd-accent-manila)]">
                    Manual human link (visual colour only)
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* STAGE 4: ESTABLISHED CONFIRMATION */}
          {stage === 4 && (
            <div
              data-testid="relationship-established-stage"
              className="flex flex-col items-center justify-center gap-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] p-6 text-center"
            >
              <CheckCircle2
                className="h-8 w-8 text-[var(--dd-status-verified)]"
                aria-hidden="true"
              />
              <h4 className="text-[1rem] font-semibold text-[var(--dd-text-primary)]">
                {isEditing
                  ? 'Relationship Metadata Updated'
                  : 'Forensic Relationship Established'}
              </h4>
              <p className="max-w-lg text-[0.8125rem] text-[var(--dd-text-secondary)]">
                Recorded <strong>{title}</strong> ({displayTypeLabel}) inside{' '}
                {caseId}. You can inspect, edit, or remove this connection anytime
                from the Evidence Wall.
              </p>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-5 py-3.5">
          <span className="font-mono text-[0.68rem] text-[var(--dd-text-muted)]">
            {stage === 4
              ? 'Saved in session case dossier'
              : `Stage ${stage} of 4 · Stored locally in session memory`}
          </span>

          <div className="flex items-center gap-2">
            {stage > 1 && stage < 4 && (
              <button
                type="button"
                onClick={() => setStage((s) => (s - 1) as BuilderStage)}
                className="dd-btn-secondary cursor-pointer px-3 py-1.5 text-[0.75rem]"
              >
                Back
              </button>
            )}
            {stage < 4 ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="dd-btn-secondary cursor-pointer px-3 py-1.5 text-[0.75rem]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="relationship-builder-next"
                  onClick={handleNextStage}
                  className="dd-btn-primary cursor-pointer px-4 py-1.5 text-[0.75rem]"
                >
                  {stage === 3 ? (
                    <>
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isEditing ? 'Save Changes' : 'Establish Connection'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>Continue</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="dd-btn-primary cursor-pointer px-4 py-1.5 text-[0.75rem]"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Done</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
