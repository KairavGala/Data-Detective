import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Cpu,
  Database,
  FileImage,
  GitBranch,
  Grid,
  Hand,
  Layers,
  LayoutGrid,
  Map as MapIcon,
  Maximize2,
  Minus,
  Plus,
  StickyNote,
  Table2,
} from 'lucide-react';
import type {
  CaseAiAnalysisRecord,
  CaseEvidenceItem,
  CaseNote,
  DatasetInsight,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  EvidenceRelationship,
  EvidenceWallPosition,
  EvidenceWallPreferences,
  EvidenceWallViewport,
  InvestigationCase,
} from '@/types';
import { cn, formatCount, formatStatNumber } from '@/utils';
import {
  CASE_STATUS_META,
  EVIDENCE_TYPE_META,
  NOTE_TYPE_META,
  formatCaseTimestamp,
} from './caseLabels';
import {
  RELATIONSHIP_COLOR_META,
  RELATIONSHIP_TYPE_META,
} from './wallPreferences';

const WORLD_WIDTH = 1800;
const WORLD_HEIGHT = 1100;
const CARD_WIDTH = 276;
const CARD_HEIGHT = 156;
const GRID_STEP = 24;

export interface WallObjectDescriptor {
  readonly id: string;
  readonly kind: 'evidence' | 'note' | 'ai';
  readonly x: number;
  readonly y: number;
  readonly evidenceItem?: CaseEvidenceItem;
  readonly noteItem?: CaseNote;
  readonly aiItem?: CaseAiAnalysisRecord;
}

interface InvestigationEvidenceWallProps {
  readonly caseItem: InvestigationCase;
  readonly isDatasetMatched: boolean;
  readonly profile: DatasetProfileSummary | null;
  readonly stats: DatasetStatisticalSummary | null;
  readonly insights: readonly DatasetInsight[];
  readonly prefs: EvidenceWallPreferences;
  readonly onUpdatePrefs: (updates: Partial<EvidenceWallPreferences>) => void;
  readonly selectedNodeId: string | null;
  readonly selectedRelationshipId: string | null;
  readonly onSelectNode: (nodeId: string | null) => void;
  readonly onSelectRelationship: (relationshipId: string | null) => void;
  readonly onSavePositions: (
    positions: Readonly<Record<string, EvidenceWallPosition>>,
  ) => void;
  readonly onSaveViewport: (viewport: EvidenceWallViewport) => void;
  readonly onOpenConnectModal: (sourceId?: string | null, targetId?: string | null) => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function computeDefaultPosition(
  index: number,
  kind: 'evidence' | 'note' | 'ai',
): EvidenceWallPosition {
  if (kind === 'note') {
    const col = index % 3;
    const row = Math.floor(index / 3);
    return {
      x: 90 + col * 320,
      y: 520 + row * 200,
    };
  }
  if (kind === 'ai') {
    const col = index % 2;
    const row = Math.floor(index / 2);
    return {
      x: 1050 + col * 320,
      y: 480 + row * 210,
    };
  }
  const col = index % 3;
  const row = Math.floor(index / 3);
  return {
    x: 80 + col * 320,
    y: 80 + row * 210,
  };
}

/**
 * Interactive spatial corkboard / tactical grid Evidence Wall canvas.
 * Supports smooth local pointer dragging, pan & zoom, Fit-to-View, NAV MATRIX
 * minimap, varied evidence card metaphors, SVG Bezier relationship cords,
 * multi-selection for linking, and full keyboard accessibility.
 */
export function InvestigationEvidenceWall({
  caseItem,
  isDatasetMatched,
  profile,
  stats,
  insights,
  prefs,
  onUpdatePrefs,
  selectedNodeId,
  selectedRelationshipId,
  onSelectNode,
  onSelectRelationship,
  onSavePositions,
  onSaveViewport,
  onOpenConnectModal,
}: InvestigationEvidenceWallProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const [panMode, setPanMode] = useState(false);
  const [filterKind, setFilterKind] = useState<'all' | 'evidence' | 'notes' | 'ai'>('all');
  const [multiSelectedIds, setMultiSelectedIds] = useState<readonly string[]>([]);

  // Local transient drag & pan state avoids churn in InvestigationContext during pointermove
  const [dragDraft, setDragDraft] = useState<{
    readonly id: string;
    readonly x: number;
    readonly y: number;
  } | null>(null);
  const [panDraft, setPanDraft] = useState<EvidenceWallViewport | null>(null);

  const activeDragRef = useRef<{
    readonly mode: 'node' | 'pan';
    readonly nodeId?: string;
    readonly pointerId: number;
    readonly startClientX: number;
    readonly startClientY: number;
    readonly originX: number;
    readonly originY: number;
    moved: boolean;
  } | null>(null);

  const viewport: EvidenceWallViewport = panDraft ??
    caseItem.wallViewport ?? {
      panX: 0,
      panY: 0,
      zoom: 0.92,
    };

  const insightsById = useMemo(
    () => new Map(insights.map((f) => [f.id, f])),
    [insights],
  );

  // Build spatial descriptors combining Evidence, Investigator Notes, and AI Cards
  const wallObjects = useMemo<readonly WallObjectDescriptor[]>(() => {
    const saved = caseItem.wallPositions ?? {};
    const list: WallObjectDescriptor[] = [];

    if (filterKind === 'all' || filterKind === 'evidence') {
      caseItem.evidence.forEach((ev, idx) => {
        const pos = saved[ev.id] ?? computeDefaultPosition(idx, 'evidence');
        const effectivePos =
          dragDraft && dragDraft.id === ev.id
            ? { x: dragDraft.x, y: dragDraft.y }
            : pos;
        list.push({
          id: ev.id,
          kind: 'evidence',
          x: effectivePos.x,
          y: effectivePos.y,
          evidenceItem: ev,
        });
      });
    }

    if (filterKind === 'all' || filterKind === 'notes') {
      caseItem.notes.forEach((note, idx) => {
        const key = `note:${note.id}`;
        const pos = saved[key] ?? computeDefaultPosition(idx, 'note');
        const effectivePos =
          dragDraft && dragDraft.id === key
            ? { x: dragDraft.x, y: dragDraft.y }
            : pos;
        list.push({
          id: key,
          kind: 'note',
          x: effectivePos.x,
          y: effectivePos.y,
          noteItem: note,
        });
      });
    }

    if (filterKind === 'all' || filterKind === 'ai') {
      caseItem.aiAnalyses.slice(0, 4).forEach((ai, idx) => {
        const key = `ai:${ai.id}`;
        const pos = saved[key] ?? computeDefaultPosition(idx, 'ai');
        const effectivePos =
          dragDraft && dragDraft.id === key
            ? { x: dragDraft.x, y: dragDraft.y }
            : pos;
        list.push({
          id: key,
          kind: 'ai',
          x: effectivePos.x,
          y: effectivePos.y,
          aiItem: ai,
        });
      });
    }

    return list;
  }, [
    caseItem.aiAnalyses,
    caseItem.evidence,
    caseItem.notes,
    caseItem.wallPositions,
    dragDraft,
    filterKind,
  ]);

  const objectById = useMemo(
    () => new Map(wallObjects.map((obj) => [obj.id, obj])),
    [wallObjects],
  );

  // Also keep shared-column structural hints subtly rendered when strings are enabled
  const sharedColumnHints = useMemo(() => {
    const hints: {
      readonly id: string;
      readonly sourceId: string;
      readonly targetId: string;
    }[] = [];
    const evNodes = wallObjects.filter((o) => o.kind === 'evidence' && o.evidenceItem);
    for (let i = 0; i < evNodes.length; i += 1) {
      for (let j = i + 1; j < evNodes.length; j += 1) {
        const a = evNodes[i]!.evidenceItem!;
        const b = evNodes[j]!.evidenceItem!;
        const aCols = new Set([
          ...(a.columnIds ?? []),
          ...(a.chartLink?.xColumnId ? [a.chartLink.xColumnId] : []),
        ]);
        const bCols = [
          ...(b.columnIds ?? []),
          ...(b.chartLink?.xColumnId ? [b.chartLink.xColumnId] : []),
        ];
        if (bCols.some((c) => aCols.has(c))) {
          hints.push({
            id: `hint:${a.id}:${b.id}`,
            sourceId: a.id,
            targetId: b.id,
          });
        }
      }
    }
    return hints;
  }, [wallObjects]);

  const relationships: readonly EvidenceRelationship[] =
    caseItem.relationships ?? [];

  const handleZoomChange = useCallback(
    (deltaOrAbsolute: number, absolute = false) => {
      const nextZoom = clamp(
        absolute ? deltaOrAbsolute : viewport.zoom + deltaOrAbsolute,
        0.45,
        1.75,
      );
      onSaveViewport({
        panX: viewport.panX,
        panY: viewport.panY,
        zoom: Number(nextZoom.toFixed(2)),
      });
    },
    [onSaveViewport, viewport.panX, viewport.panY, viewport.zoom],
  );

  const handleFitView = useCallback(() => {
    if (wallObjects.length === 0) {
      onSaveViewport({ panX: 0, panY: 0, zoom: 0.92 });
      return;
    }
    const container = viewportRef.current;
    const cw = container?.clientWidth || 760;
    const ch = container?.clientHeight || 520;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const obj of wallObjects) {
      minX = Math.min(minX, obj.x);
      minY = Math.min(minY, obj.y);
      maxX = Math.max(maxX, obj.x + CARD_WIDTH);
      maxY = Math.max(maxY, obj.y + CARD_HEIGHT);
    }
    const pad = 48;
    const boundsW = Math.max(200, maxX - minX + pad * 2);
    const boundsH = Math.max(200, maxY - minY + pad * 2);
    const fitZoom = clamp(Math.min(cw / boundsW, ch / boundsH), 0.45, 1.15);
    const nextPanX = Math.round((cw - boundsW * fitZoom) / 2 - (minX - pad) * fitZoom);
    const nextPanY = Math.round((ch - boundsH * fitZoom) / 2 - (minY - pad) * fitZoom);
    onSaveViewport({
      panX: nextPanX,
      panY: nextPanY,
      zoom: Number(fitZoom.toFixed(2)),
    });
  }, [onSaveViewport, wallObjects]);

  const handleAutoArrange = useCallback(() => {
    const nextPositions: Record<string, EvidenceWallPosition> = {};
    caseItem.evidence.forEach((ev, idx) => {
      nextPositions[ev.id] = computeDefaultPosition(idx, 'evidence');
    });
    caseItem.notes.forEach((note, idx) => {
      nextPositions[`note:${note.id}`] = computeDefaultPosition(idx, 'note');
    });
    caseItem.aiAnalyses.slice(0, 4).forEach((ai, idx) => {
      nextPositions[`ai:${ai.id}`] = computeDefaultPosition(idx, 'ai');
    });
    onSavePositions(nextPositions);
    onSaveViewport({ panX: 0, panY: 0, zoom: 0.85 });
  }, [caseItem.aiAnalyses, caseItem.evidence, caseItem.notes, onSavePositions, onSaveViewport]);

  const handleCardPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    obj: WallObjectDescriptor,
  ) => {
    if (e.button !== 0 || panMode) return;
    // Allow clicking interactive action buttons inside card without hijacking
    if ((e.target as HTMLElement).closest('button, a')) return;
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // jsdom environments without setPointerCapture
    }

    activeDragRef.current = {
      mode: 'node',
      nodeId: obj.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: obj.x,
      originY: obj.y,
      moved: false,
    };

    if (e.shiftKey) {
      setMultiSelectedIds((prev) =>
        prev.includes(obj.id)
          ? prev.filter((id) => id !== obj.id)
          : [...prev, obj.id].slice(-2),
      );
    }
    onSelectRelationship(null);
    onSelectNode(obj.id);
  };

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-wall-card="true"], [data-wall-control="true"], button, a')) {
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // jsdom safe fallback
    }
    activeDragRef.current = {
      mode: 'pan',
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: viewport.panX,
      originY: viewport.panY,
      moved: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = activeDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      drag.moved = true;
    }

    if (drag.mode === 'node' && drag.nodeId) {
      let nextX = clamp(
        drag.originX + dx / viewport.zoom,
        16,
        WORLD_WIDTH - CARD_WIDTH - 16,
      );
      let nextY = clamp(
        drag.originY + dy / viewport.zoom,
        24,
        WORLD_HEIGHT - CARD_HEIGHT - 16,
      );
      if (prefs.snapToGrid) {
        nextX = Math.round(nextX / GRID_STEP) * GRID_STEP;
        nextY = Math.round(nextY / GRID_STEP) * GRID_STEP;
      }
      setDragDraft({
        id: drag.nodeId,
        x: Math.round(nextX),
        y: Math.round(nextY),
      });
    } else if (drag.mode === 'pan') {
      setPanDraft({
        panX: Math.round(drag.originX + dx),
        panY: Math.round(drag.originY + dy),
        zoom: viewport.zoom,
      });
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = activeDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    activeDragRef.current = null;

    if (drag.mode === 'node' && drag.nodeId && dragDraft && drag.moved) {
      onSavePositions({ [drag.nodeId]: { x: dragDraft.x, y: dragDraft.y } });
    } else if (drag.mode === 'pan' && panDraft && drag.moved) {
      onSaveViewport(panDraft);
    }

    setDragDraft(null);
    setPanDraft(null);
  };

  const handleCardKeyDown = (
    e: ReactKeyboardEvent<HTMLDivElement>,
    obj: WallObjectDescriptor,
  ) => {
    const step = e.shiftKey ? 40 : 12;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSavePositions({
        [obj.id]: {
          x: clamp(obj.x + step, 16, WORLD_WIDTH - CARD_WIDTH - 16),
          y: obj.y,
        },
      });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSavePositions({
        [obj.id]: {
          x: clamp(obj.x - step, 16, WORLD_WIDTH - CARD_WIDTH - 16),
          y: obj.y,
        },
      });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onSavePositions({
        [obj.id]: {
          x: obj.x,
          y: clamp(obj.y + step, 24, WORLD_HEIGHT - CARD_HEIGHT - 16),
        },
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onSavePositions({
        [obj.id]: {
          x: obj.x,
          y: clamp(obj.y - step, 24, WORLD_HEIGHT - CARD_HEIGHT - 16),
        },
      });
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectRelationship(null);
      onSelectNode(obj.id);
    }
  };

  const toggleMultiSelect = (id: string) => {
    setMultiSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id].slice(-2),
    );
  };

  const canConnectPair = multiSelectedIds.length === 2;
  const hasAnyConnectable =
    caseItem.evidence.length + caseItem.notes.length + caseItem.aiAnalyses.length >= 2;

  return (
    <div
      data-testid="case-evidence-topology"
      className="space-y-3"
    >
      {/* Spatial Wall Tactical Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[0.68rem]">
          <button
            type="button"
            aria-pressed={panMode}
            onClick={() => setPanMode((p) => !p)}
            title="Toggle pan mode (or drag empty canvas background)"
            className={cn(
              'inline-flex min-h-[36px] sm:min-h-0 cursor-pointer items-center gap-1 rounded-[var(--dd-radius-xs)] border px-2.5 sm:px-2 py-1.5 sm:py-1 transition-colors',
              panMode
                ? 'border-[var(--dd-accent-cyan)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]'
                : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)] hover:text-[var(--dd-text-primary)]',
            )}
          >
            <Hand className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pan</span>
          </button>

          <button
            type="button"
            aria-pressed={prefs.showStrings}
            onClick={() => onUpdatePrefs({ showStrings: !prefs.showStrings })}
            className={cn(
              'inline-flex min-h-[36px] sm:min-h-0 cursor-pointer items-center gap-1 rounded-[var(--dd-radius-xs)] border px-2.5 sm:px-2 py-1.5 sm:py-1 transition-colors',
              prefs.showStrings
                ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]'
                : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-muted)]',
            )}
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Strings ({formatCount(relationships.length)})</span>
          </button>

          <button
            type="button"
            aria-pressed={prefs.snapToGrid}
            onClick={() => onUpdatePrefs({ snapToGrid: !prefs.snapToGrid })}
            className={cn(
              'inline-flex min-h-[36px] sm:min-h-0 cursor-pointer items-center gap-1 rounded-[var(--dd-radius-xs)] border px-2.5 sm:px-2 py-1.5 sm:py-1 transition-colors',
              prefs.snapToGrid
                ? 'border-[var(--dd-accent-manila-border)] bg-[var(--dd-accent-manila-dim)] text-[var(--dd-accent-manila)]'
                : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-muted)]',
            )}
          >
            <Grid className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Snap Grid</span>
          </button>

          <button
            type="button"
            aria-pressed={prefs.showMinimap}
            onClick={() => onUpdatePrefs({ showMinimap: !prefs.showMinimap })}
            className={cn(
              'hidden sm:inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-xs)] border px-2 py-1 transition-colors',
              prefs.showMinimap
                ? 'border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] text-[var(--dd-text-primary)]'
                : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-muted)]',
            )}
          >
            <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Map</span>
          </button>

          <span className="hidden h-4 w-px bg-[var(--dd-border-subtle)] md:inline-block" aria-hidden="true" />

          {/* Wall Object Category Filter Chips */}
          {(
            [
              ['all', 'All'],
              ['evidence', `Evidence (${caseItem.evidence.length})`],
              ['notes', `Notes (${caseItem.notes.length})`],
              ['ai', `AI (${caseItem.aiAnalyses.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterKind(key)}
              className={cn(
                'min-h-[36px] sm:min-h-0 cursor-pointer rounded-[var(--dd-radius-xs)] border px-2.5 sm:px-2 py-1.5 sm:py-1 transition-colors',
                filterKind === key
                  ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-surface-elevated)] text-[var(--dd-text-primary)]'
                  : 'border-transparent text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Connect Evidence CTA + Auto-Arrange */}
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[0.68rem]">
          <button
            type="button"
            onClick={handleAutoArrange}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] px-2.5 py-1 text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Auto-Layout</span>
          </button>

          <button
            type="button"
            data-testid="open-connect-evidence-button"
            disabled={!hasAnyConnectable}
            onClick={() => {
              if (canConnectPair) {
                onOpenConnectModal(multiSelectedIds[0], multiSelectedIds[1]);
              } else if (selectedNodeId) {
                onOpenConnectModal(selectedNodeId, null);
              } else {
                onOpenConnectModal(null, null);
              }
            }}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-xs)] border px-3 py-1 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45',
              canConnectPair
                ? 'border-[var(--dd-accent-cyan)] bg-[var(--dd-accent-cyan)] text-[var(--dd-text-inverse)]'
                : 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)] hover:bg-[var(--dd-accent-cyan)] hover:text-[var(--dd-text-inverse)]',
            )}
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {canConnectPair
                ? 'Connect Selected (2)'
                : 'Connect Evidence'}
            </span>
          </button>
        </div>
      </div>

      {/* Interactive Spatial Corkboard Canvas */}
      <div
        ref={viewportRef}
        data-testid="evidence-wall-canvas"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.target !== viewportRef.current) return;
          if (e.key === '+' || e.key === '=') {
            e.preventDefault();
            handleZoomChange(0.12);
          } else if (e.key === '-') {
            e.preventDefault();
            handleZoomChange(-0.12);
          } else if (e.key === '0') {
            e.preventDefault();
            handleFitView();
          }
        }}
        tabIndex={0}
        aria-label="Interactive evidence wall spatial canvas"
        className={cn(
          'relative h-[540px] w-full overflow-hidden rounded-[var(--dd-radius-md)] border border-[var(--dd-border-default)] bg-[#0c0e12] shadow-[inset_0_2px_20px_rgba(0,0,0,0.85)] select-none touch-none focus:outline-none focus:ring-1 focus:ring-[var(--dd-accent-cyan)]',
          panMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-default',
        )}
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(212, 185, 150, 0.22) 1px, transparent 0), linear-gradient(to right, rgba(56, 189, 248, 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.035) 1px, transparent 1px)',
          backgroundSize: '24px 24px, 120px 120px, 120px 120px',
        }}
      >
        {/* Top-left coordinate & case docket telemetry overlay */}
        <div
          data-wall-control="true"
          className="pointer-events-none absolute top-2.5 left-3 z-20 flex flex-wrap items-center gap-2 font-mono text-[0.6rem] text-[var(--dd-text-muted)] dd-tabular"
        >
          <span className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[#0c0e12]/85 px-2 py-0.5">
            {caseItem.id} · {CASE_STATUS_META[caseItem.status].label}
          </span>
          <span className="hidden sm:inline rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[#0c0e12]/85 px-2 py-0.5">
            Drag cards · Shift+Click 2 items to string · Arrow keys nudge
          </span>
        </div>

        {/* Transformed Spatial World Layer (Cards + Curved SVG Strings share exact coordinate space) */}
        <div
          className="origin-top-left will-change-transform"
          style={{
            width: WORLD_WIDTH,
            height: WORLD_HEIGHT,
            transform: `translate3d(${viewport.panX}px, ${viewport.panY}px, 0) scale(${viewport.zoom})`,
          }}
        >
          {/* SVG String Vectors Layer */}
          {prefs.showStrings && (
            <svg
              width={WORLD_WIDTH}
              height={WORLD_HEIGHT}
              viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
              className="pointer-events-none absolute inset-0 overflow-visible"
              aria-label="Evidence relationship strings"
            >
              {/* Subtle dotted structural column-sharing lines */}
              {sharedColumnHints.map((hint) => {
                const src = objectById.get(hint.sourceId);
                const tgt = objectById.get(hint.targetId);
                if (!src || !tgt) return null;
                const x1 = src.x + CARD_WIDTH / 2;
                const y1 = src.y + 8;
                const x2 = tgt.x + CARD_WIDTH / 2;
                const y2 = tgt.y + 8;
                const sag = Math.max(26, Math.abs(x2 - x1) * 0.14);
                return (
                  <path
                    key={hint.id}
                    d={`M ${x1} ${y1} Q ${(x1 + x2) / 2} ${Math.max(y1, y2) + sag} ${x2} ${y2}`}
                    fill="none"
                    stroke="rgba(135, 146, 154, 0.24)"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                );
              })}

              {/* Investigator-Created Relationship Strings */}
              {relationships.map((rel) => {
                const src = objectById.get(rel.sourceId);
                const tgt = objectById.get(rel.targetId);
                if (!src || !tgt) return null;
                const x1 = src.x + CARD_WIDTH / 2;
                const y1 = src.y + 8;
                const x2 = tgt.x + CARD_WIDTH / 2;
                const y2 = tgt.y + 8;
                const midX = (x1 + x2) / 2;
                const sag = Math.max(36, Math.abs(x2 - x1) * 0.2);
                const ctrlY = Math.max(y1, y2) + sag;
                const labelX = midX;
                const labelY = 0.25 * y1 + 0.5 * ctrlY + 0.25 * y2;
                const colorMeta = RELATIONSHIP_COLOR_META[rel.color];
                const isSelected = selectedRelationshipId === rel.id;
                const typeLabel =
                  rel.type === 'custom' && rel.customTypeLabel
                    ? rel.customTypeLabel
                    : RELATIONSHIP_TYPE_META[rel.type].label;

                return (
                  <g key={rel.id} className="pointer-events-auto">
                    {/* Invisible wider hit path for comfortable string clicking */}
                    <path
                      d={`M ${x1} ${y1} Q ${midX} ${ctrlY} ${x2} ${y2}`}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="16"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectNode(null);
                        onSelectRelationship(rel.id);
                      }}
                    />
                    <path
                      d={`M ${x1} ${y1} Q ${midX} ${ctrlY} ${x2} ${y2}`}
                      fill="none"
                      stroke={colorMeta.strokeHex}
                      strokeOpacity={isSelected ? 0.95 : 0.65}
                      strokeWidth={isSelected ? 2.6 : 1.75}
                      strokeDasharray={
                        rel.type === 'investigative_lead' || rel.type === 'temporal'
                          ? '6 4'
                          : undefined
                      }
                      className="pointer-events-none"
                    />
                    {/* Interactive Midpoint Tag */}
                    <g
                      data-testid={`wall-string-${rel.id}`}
                      transform={`translate(${labelX}, ${labelY})`}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectNode(null);
                        onSelectRelationship(rel.id);
                      }}
                    >
                      <rect
                        x={-68}
                        y={-11}
                        width={136}
                        height={22}
                        rx={3}
                        fill="#111317"
                        stroke={isSelected ? '#f0f2f5' : colorMeta.strokeHex}
                        strokeWidth={isSelected ? 1.5 : 1}
                      />
                      <text
                        x={0}
                        y={3.5}
                        textAnchor="middle"
                        fill={colorMeta.strokeHex}
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="600"
                      >
                        {typeLabel.slice(0, 18).toUpperCase()}
                      </text>
                    </g>
                  </g>
                );
              })}
            </svg>
          )}

          {/* Wall Cards Layer (Varied Physical & Analytical Appearances) */}
          {wallObjects.length === 0 ? (
            <div className="flex h-[500px] w-[740px] flex-col items-center justify-center gap-2 p-8 text-center">
              <Layers className="h-8 w-8 text-[var(--dd-text-muted)]" aria-hidden="true" />
              <div className="text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                Evidence Wall Awaits Artifacts
              </div>
              <p className="max-w-md text-[0.8125rem] text-[var(--dd-text-secondary)]">
                Use <strong>Add Evidence</strong> above to pin findings, column
                baselines, record excerpts, charts, or local image scans onto the
                spatial wall, or add notes in the Investigation Journal.
              </p>
            </div>
          ) : (
            wallObjects.map((obj) => {
              const isSelected = selectedNodeId === obj.id;
              const isMultiSelected = multiSelectedIds.includes(obj.id);
              const isDragging = dragDraft?.id === obj.id;

              return (
                <div
                  key={obj.id}
                  data-wall-card="true"
                  data-testid={`wall-node-${obj.id}`}
                  role="group"
                  tabIndex={0}
                  onPointerDown={(e) => handleCardPointerDown(e, obj)}
                  onKeyDown={(e) => handleCardKeyDown(e, obj)}
                  style={{
                    width: CARD_WIDTH,
                    transform: `translate3d(${obj.x}px, ${obj.y}px, 0)`,
                  }}
                  className={cn(
                    'absolute top-0 left-0 rounded-[var(--dd-radius-sm)] border p-3 shadow-[0_6px_18px_rgba(0,0,0,0.65)] transition-shadow focus:outline-none',
                    isDragging ? 'z-30 cursor-grabbing' : 'z-10 cursor-grab',
                    obj.kind === 'note'
                      ? 'border-[var(--dd-sticky-border)] bg-[var(--dd-sticky-surface)] text-[var(--dd-sticky-text)]'
                      : obj.kind === 'ai'
                        ? 'border-dashed border-[var(--dd-accent-cyan-border)] bg-[#141923]'
                        : obj.evidenceItem?.visualKind === 'local_photo' ||
                            obj.evidenceItem?.visualKind === 'local_document'
                          ? 'border-[#3e484f] bg-[#16191f]'
                          : 'border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)]',
                    isSelected &&
                      'z-20 ring-1 ring-[var(--dd-accent-cyan)] shadow-[var(--dd-evidence-glow)]',
                    isMultiSelected &&
                      'ring-2 ring-[var(--dd-accent-manila)]',
                  )}
                >
                  {/* Physical Top Pushpin Anchor */}
                  <div
                    className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2"
                    aria-hidden="true"
                  >
                    <span
                      className={cn(
                        'block h-3.5 w-3.5 rounded-full border-2 border-[#0c0e12] shadow-md',
                        obj.kind === 'note'
                          ? 'bg-[var(--dd-pin-default)]'
                          : obj.kind === 'ai'
                            ? 'bg-[var(--dd-pin-cyan)]'
                            : obj.evidenceItem?.type === 'finding' ||
                                obj.evidenceItem?.type === 'related_finding'
                              ? 'bg-[var(--dd-pin-critical)]'
                              : obj.evidenceItem?.type === 'statistic'
                                ? 'bg-[var(--dd-pin-verified)]'
                                : 'bg-[var(--dd-pin-cyan)]',
                      )}
                    />
                  </div>

                  {/* Select-pair Checkbox for Multi-Selection Relationship Linking */}
                  <button
                    type="button"
                    aria-label={`Select ${obj.evidenceItem?.title ?? obj.id} for linking`}
                    aria-pressed={isMultiSelected}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleMultiSelect(obj.id);
                    }}
                    className={cn(
                      'absolute top-2 right-2 flex h-5 w-5 cursor-pointer items-center justify-center rounded-[var(--dd-radius-xs)] border font-mono text-[0.6rem] transition-colors',
                      isMultiSelected
                        ? 'border-[var(--dd-accent-manila)] bg-[var(--dd-accent-manila)] font-bold text-[#0c0e12]'
                        : 'border-[var(--dd-border-subtle)] bg-[#0c0e12]/70 text-[var(--dd-text-muted)] hover:border-[var(--dd-accent-cyan)]',
                    )}
                  >
                    {isMultiSelected ? '✓' : '+'}
                  </button>

                  {/* Card Body Variant by Type */}
                  {obj.kind === 'evidence' && obj.evidenceItem && (
                    <EvidenceWallCardBody
                      item={obj.evidenceItem}
                      finding={
                        obj.evidenceItem.findingId
                          ? insightsById.get(obj.evidenceItem.findingId)
                          : undefined
                      }
                      profile={isDatasetMatched ? profile : null}
                      stats={isDatasetMatched ? stats : null}
                    />
                  )}

                  {obj.kind === 'note' && obj.noteItem && (
                    <div className="space-y-1.5 pr-5">
                      <div className="flex items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.06em]">
                        <StickyNote className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className={NOTE_TYPE_META[obj.noteItem.type].textClass}>
                          {NOTE_TYPE_META[obj.noteItem.type].epistemicLabel}
                        </span>
                      </div>
                      <p className="line-clamp-3 text-[0.76rem] leading-relaxed text-[var(--dd-text-primary)]">
                        {obj.noteItem.text}
                      </p>
                      <div className="flex items-center justify-between pt-0.5 font-mono text-[0.6rem] text-[var(--dd-text-muted)] dd-tabular">
                        <span>{formatCaseTimestamp(obj.noteItem.updatedAt)}</span>
                        <span>
                          {obj.noteItem.supportingEvidenceIds.length} refs
                        </span>
                      </div>
                    </div>
                  )}

                  {obj.kind === 'ai' && obj.aiItem && (
                    <div className="space-y-1.5 pr-5">
                      <div className="flex items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-accent-cyan)]">
                        <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>AI Hypothesis · Unverified</span>
                      </div>
                      <p className="line-clamp-3 text-[0.75rem] leading-relaxed text-[var(--dd-text-secondary)]">
                        {obj.aiItem.data.evidenceAssessment}
                      </p>
                      <div className="font-mono text-[0.6rem] text-[var(--dd-text-muted)] dd-tabular">
                        {obj.aiItem.model} · {formatCaseTimestamp(obj.aiItem.generatedAt)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom-Left NAV MATRIX Minimap */}
        {prefs.showMinimap && (
          <div
            data-wall-control="true"
            data-testid="wall-minimap"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = (e.clientX - rect.left) / rect.width;
              const relY = (e.clientY - rect.top) / rect.height;
              const cw = viewportRef.current?.clientWidth || 720;
              const ch = viewportRef.current?.clientHeight || 540;
              onSaveViewport({
                panX: Math.round(cw / 2 - relX * WORLD_WIDTH * viewport.zoom),
                panY: Math.round(ch / 2 - relY * WORLD_HEIGHT * viewport.zoom),
                zoom: viewport.zoom,
              });
            }}
            title="NAV MATRIX minimap — click to pan"
            className="absolute bottom-3 left-3 z-20 h-[86px] w-[142px] cursor-crosshair overflow-hidden rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[#0c0e12]/92 p-1 shadow-lg"
          >
            <div className="mb-0.5 flex items-center justify-between font-mono text-[0.55rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
              <span>NAV MATRIX</span>
              <span>{Math.round(viewport.zoom * 100)}%</span>
            </div>
            <div className="relative h-[64px] w-full bg-[#111317]">
              {wallObjects.map((obj) => (
                <span
                  key={`mini-${obj.id}`}
                  style={{
                    left: `${(obj.x / WORLD_WIDTH) * 100}%`,
                    top: `${(obj.y / WORLD_HEIGHT) * 100}%`,
                    width: `${Math.max(5, (CARD_WIDTH / WORLD_WIDTH) * 100)}%`,
                    height: `${Math.max(4, (CARD_HEIGHT / WORLD_HEIGHT) * 100)}%`,
                  }}
                  className={cn(
                    'absolute rounded-[1px]',
                    obj.id === selectedNodeId
                      ? 'bg-[var(--dd-accent-cyan)]'
                      : obj.kind === 'note'
                        ? 'bg-[var(--dd-accent-manila)]/75'
                        : obj.kind === 'ai'
                          ? 'bg-[var(--dd-status-verified)]/70'
                          : 'bg-[var(--dd-border-strong)]',
                  )}
                />
              ))}
            </div>
          </div>
        )}

        {/* Bottom-Right Zoom & Fit-View HUD */}
        <div
          data-wall-control="true"
          className="absolute right-3 bottom-3 z-20 flex items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[#111317]/95 p-1 font-mono text-[0.68rem] shadow-lg"
        >
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => handleZoomChange(-0.12)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--dd-radius-xs)] text-[var(--dd-text-secondary)] hover:bg-[var(--dd-surface-elevated)] hover:text-[var(--dd-text-primary)]"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-[44px] text-center text-[var(--dd-text-primary)] dd-tabular">
            {Math.round(viewport.zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => handleZoomChange(0.12)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--dd-radius-xs)] text-[var(--dd-text-secondary)] hover:bg-[var(--dd-surface-elevated)] hover:text-[var(--dd-text-primary)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleFitView}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--dd-radius-xs)] border-l border-[var(--dd-border-subtle)] px-2 py-1 text-[var(--dd-accent-cyan)] hover:bg-[var(--dd-surface-elevated)]"
          >
            <Maximize2 className="h-3 w-3" aria-hidden="true" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      {/* Real Relationship Strings Legend / Summary Bar */}
      {relationships.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] px-3 py-2 font-mono text-[0.65rem]">
          <span className="text-[var(--dd-text-muted)] uppercase">
            Investigator Strings:
          </span>
          {relationships.map((rel) => {
            const cMeta = RELATIONSHIP_COLOR_META[rel.color];
            const selected = selectedRelationshipId === rel.id;
            return (
              <button
                key={rel.id}
                type="button"
                onClick={() => {
                  onSelectNode(null);
                  onSelectRelationship(rel.id);
                }}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-xs)] border px-2 py-0.5 transition-colors',
                  selected
                    ? 'border-[var(--dd-text-primary)] bg-[var(--dd-surface-elevated)] text-[var(--dd-text-primary)]'
                    : cMeta.badgeClass,
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', cMeta.dotClass)} />
                <span className="truncate max-w-[160px]">{rel.title}</span>
              </button>
            );
          })}
          <span className="ml-auto text-[0.6rem] text-[var(--dd-text-muted)]">
            Colour = visual category only (not verification)
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Renders distinct visual treatments per real evidence type inside each wall card.
 */
function EvidenceWallCardBody({
  item,
  finding,
  profile,
  stats,
}: {
  readonly item: CaseEvidenceItem;
  readonly finding?: DatasetInsight;
  readonly profile: DatasetProfileSummary | null;
  readonly stats: DatasetStatisticalSummary | null;
}) {
  const vk = item.visualKind ?? item.type;

  // 1. Genuine Local Photograph / Scanned Document Card
  if ((vk === 'local_photo' || vk === 'local_document') && item.localAssetUrl) {
    return (
      <div className="space-y-2 pr-5">
        <div className="flex items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-accent-manila)]">
          <FileImage className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{vk === 'local_photo' ? 'Photographic Evidence' : 'Scanned Document'}</span>
        </div>
        <div className="overflow-hidden rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[#0c0e12]">
          <img
            src={item.localAssetUrl}
            alt={item.title}
            className="h-16 w-full object-cover"
          />
        </div>
        <div className="truncate text-[0.78rem] font-semibold text-[var(--dd-text-primary)]">
          {item.title}
        </div>
        <div className="truncate font-mono text-[0.6rem] text-[var(--dd-text-muted)]">
          {item.localAssetMeta ?? item.sourceRef}
        </div>
      </div>
    );
  }

  // 2. Dataset Record Excerpt Slip
  if (vk === 'record_excerpt') {
    return (
      <div className="space-y-1.5 pr-5">
        <div className="flex items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-accent-amber)]">
          <Table2 className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Record Excerpt Slip</span>
        </div>
        <div className="truncate text-[0.78rem] font-semibold text-[var(--dd-text-primary)]">
          {item.title}
        </div>
        <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[#0c0e12] px-2 py-1.5 font-mono text-[0.65rem] text-[var(--dd-text-secondary)]">
          {item.excerptRows?.[0]?.summary ?? item.description}
        </div>
        <div className="truncate font-mono text-[0.6rem] text-[var(--dd-text-muted)]">
          {item.sourceRef}
        </div>
      </div>
    );
  }

  // 3. Statistical Baseline Card with mini quartile bar
  if (item.type === 'statistic') {
    const colId = item.columnIds?.[0];
    const numStat = colId
      ? stats?.numericColumns.find((c) => c.columnId === colId)
      : undefined;
    return (
      <div className="space-y-1.5 pr-5">
        <div className="flex items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-status-verified)]">
          <Activity className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Statistical Baseline</span>
        </div>
        <div className="truncate text-[0.78rem] font-semibold text-[var(--dd-text-primary)]">
          {item.title}
        </div>
        {numStat ? (
          <div className="space-y-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[#0c0e12] px-2 py-1.5 font-mono text-[0.625rem] dd-tabular">
            <div className="flex justify-between text-[var(--dd-text-secondary)]">
              <span>Mean {formatStatNumber(numStat.mean)}</span>
              <span>IQR {formatStatNumber(numStat.iqr)}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--dd-surface-elevated)]">
              <div className="h-full w-3/5 bg-[var(--dd-status-verified)]" />
            </div>
          </div>
        ) : (
          <p className="line-clamp-2 text-[0.72rem] text-[var(--dd-text-secondary)]">
            {item.description}
          </p>
        )}
      </div>
    );
  }

  // 4. Visualization Chart Card with mini graphic strip
  if (item.type === 'visualization') {
    return (
      <div className="space-y-1.5 pr-5">
        <div className="flex items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-accent-cyan)]">
          <BarChart3 className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{item.chartLink?.chartType ?? 'Chart'} Exhibit</span>
        </div>
        <div className="truncate text-[0.78rem] font-semibold text-[var(--dd-text-primary)]">
          {item.title}
        </div>
        {/* Crisp mini decorative-free chart glyph bar */}
        <div className="flex h-9 items-end gap-1 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[#0c0e12] px-2 py-1.5">
          {[35, 65, 50, 88, 42, 72].map((h, i) => (
            <div
              key={i}
              style={{ height: `${h}%` }}
              className={cn(
                'flex-1 rounded-t-[1px]',
                i === 3 ? 'bg-[var(--dd-accent-amber)]' : 'bg-[var(--dd-accent-cyan)]/75',
              )}
            />
          ))}
        </div>
      </div>
    );
  }

  // 5. Finding / Related Finding Card (severity accent)
  if (item.type === 'finding' || item.type === 'related_finding') {
    const isCritical = finding?.severity === 'critical';
    return (
      <div className="space-y-1.5 pr-5">
        <div
          className={cn(
            'flex items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.06em]',
            isCritical
              ? 'text-[var(--dd-status-critical)]'
              : 'text-[var(--dd-accent-amber)]',
          )}
        >
          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>
            {finding ? `${finding.severity} finding` : EVIDENCE_TYPE_META[item.type].label}
          </span>
        </div>
        <div className="line-clamp-2 text-[0.78rem] font-semibold leading-snug text-[var(--dd-text-primary)]">
          {item.title}
        </div>
        {finding?.evidence[0] ? (
          <div className="flex items-center justify-between rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[#0c0e12] px-2 py-1 font-mono text-[0.625rem] dd-tabular">
            <span className="truncate text-[var(--dd-text-muted)]">
              {finding.evidence[0].label}
            </span>
            <span className="font-semibold text-[var(--dd-accent-amber)]">
              {finding.evidence[0].value}
            </span>
          </div>
        ) : (
          <p className="line-clamp-2 text-[0.7rem] text-[var(--dd-text-secondary)]">
            {item.description}
          </p>
        )}
      </div>
    );
  }

  // 6. Column Schema Card
  const colProfile = item.columnIds?.[0]
    ? profile?.columns.find((c) => c.columnId === item.columnIds![0])
    : undefined;
  return (
    <div className="space-y-1.5 pr-5">
      <div className="flex items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-accent-cyan)]">
        <Database className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Dataset Column</span>
      </div>
      <div className="truncate text-[0.78rem] font-semibold text-[var(--dd-text-primary)]">
        {item.title}
      </div>
      {colProfile ? (
        <div className="flex items-center justify-between rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[#0c0e12] px-2 py-1 font-mono text-[0.625rem] text-[var(--dd-text-secondary)] dd-tabular">
          <span>{colProfile.detectedType}</span>
          <span>{colProfile.missingPercentage.toFixed(1)}% missing</span>
        </div>
      ) : (
        <p className="line-clamp-2 text-[0.7rem] text-[var(--dd-text-secondary)]">
          {item.description}
        </p>
      )}
    </div>
  );
}
