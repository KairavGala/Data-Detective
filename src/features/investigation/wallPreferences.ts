import { useCallback, useState } from 'react';
import type {
  EvidenceRelationshipColor,
  EvidenceRelationshipType,
  EvidenceWallPreferences,
  RelationshipEvidenceStrength,
} from '@/types';

const WALL_PREFS_STORAGE_KEY = 'dd_evidence_wall_prefs';

export const DEFAULT_WALL_PREFS: EvidenceWallPreferences = {
  viewMode: 'canvas',
  showStrings: true,
  showMinimap: true,
  snapToGrid: false,
};

function readWallPreferences(): EvidenceWallPreferences {
  if (typeof window === 'undefined') return DEFAULT_WALL_PREFS;
  try {
    const raw = window.localStorage.getItem(WALL_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_WALL_PREFS;
    const parsed = JSON.parse(raw) as Partial<EvidenceWallPreferences>;
    const viewMode =
      parsed.viewMode === 'board' ||
      parsed.viewMode === 'timeline' ||
      parsed.viewMode === 'canvas'
        ? parsed.viewMode
        : DEFAULT_WALL_PREFS.viewMode;
    return {
      viewMode,
      showStrings:
        typeof parsed.showStrings === 'boolean'
          ? parsed.showStrings
          : DEFAULT_WALL_PREFS.showStrings,
      showMinimap:
        typeof parsed.showMinimap === 'boolean'
          ? parsed.showMinimap
          : DEFAULT_WALL_PREFS.showMinimap,
      snapToGrid:
        typeof parsed.snapToGrid === 'boolean'
          ? parsed.snapToGrid
          : DEFAULT_WALL_PREFS.snapToGrid,
    };
  } catch {
    return DEFAULT_WALL_PREFS;
  }
}

/**
 * Persists strictly row-free, non-dataset wall UI layout preferences using
 * the application's existing localStorage pattern.
 */
export function useEvidenceWallPreferences() {
  const [prefs, setPrefs] = useState<EvidenceWallPreferences>(() =>
    readWallPreferences(),
  );

  const updatePrefs = useCallback(
    (updater: Partial<EvidenceWallPreferences>) => {
      setPrefs((prev) => {
        const next: EvidenceWallPreferences = { ...prev, ...updater };
        try {
          window.localStorage.setItem(
            WALL_PREFS_STORAGE_KEY,
            JSON.stringify(next),
          );
        } catch {
          // Ignore storage quota or privacy restrictions
        }
        return next;
      });
    },
    [],
  );

  return { prefs, updatePrefs };
}

export const RELATIONSHIP_TYPE_ORDER: readonly EvidenceRelationshipType[] = [
  'supports',
  'contradicts',
  'correlates_with',
  'derived_from',
  'same_entity',
  'temporal',
  'investigative_lead',
  'custom',
];

export const RELATIONSHIP_TYPE_META: Readonly<
  Record<
    EvidenceRelationshipType,
    {
      readonly label: string;
      readonly subtitle: string;
      readonly defaultColor: EvidenceRelationshipColor;
    }
  >
> = {
  supports: {
    label: 'Supports',
    subtitle: 'Evidence provides corroborating support',
    defaultColor: 'green',
  },
  contradicts: {
    label: 'Contradicts',
    subtitle: 'Inconsistent or opposing facts',
    defaultColor: 'crimson',
  },
  correlates_with: {
    label: 'Correlates With',
    subtitle: 'Statistical or pattern alignment',
    defaultColor: 'cyan',
  },
  derived_from: {
    label: 'Derived From',
    subtitle: 'Causal or analytical derivation',
    defaultColor: 'cyan',
  },
  same_entity: {
    label: 'Same Entity',
    subtitle: 'Shared identifier, key, or entity',
    defaultColor: 'green',
  },
  temporal: {
    label: 'Temporal Relationship',
    subtitle: 'Synchronized or sequential window',
    defaultColor: 'amber',
  },
  investigative_lead: {
    label: 'Investigative Lead',
    subtitle: 'Unverified lead requiring follow-up',
    defaultColor: 'amber',
  },
  custom: {
    label: 'Custom',
    subtitle: 'Investigator-defined relationship type',
    defaultColor: 'cyan',
  },
};

export const RELATIONSHIP_COLOR_ORDER: readonly EvidenceRelationshipColor[] = [
  'crimson',
  'cyan',
  'amber',
  'green',
];

export const RELATIONSHIP_COLOR_META: Readonly<
  Record<
    EvidenceRelationshipColor,
    {
      readonly label: string;
      readonly meaning: string;
      readonly strokeHex: string;
      readonly dotClass: string;
      readonly badgeClass: string;
    }
  >
> = {
  crimson: {
    label: 'Crimson',
    meaning: 'Suspicious or critical relationship',
    strokeHex: '#e05252',
    dotClass: 'bg-[var(--dd-pin-critical)]',
    badgeClass:
      'border-[var(--dd-status-critical-border)] bg-[var(--dd-status-critical-dim)] text-[var(--dd-status-critical)]',
  },
  cyan: {
    label: 'Cyan',
    meaning: 'Statistical or data relationship',
    strokeHex: '#38bdf8',
    dotClass: 'bg-[var(--dd-pin-cyan)]',
    badgeClass:
      'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-accent-cyan)]',
  },
  amber: {
    label: 'Amber',
    meaning: 'Temporal relationship or lead',
    strokeHex: '#e59b38',
    dotClass: 'bg-[var(--dd-pin-warning)]',
    badgeClass:
      'border-[var(--dd-accent-amber-border)] bg-[var(--dd-accent-amber-dim)] text-[var(--dd-accent-amber)]',
  },
  green: {
    label: 'Green',
    meaning: 'Corroborating categorization (not auto-verified)',
    strokeHex: '#34d399',
    dotClass: 'bg-[var(--dd-pin-verified)]',
    badgeClass:
      'border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] text-[var(--dd-status-verified)]',
  },
};

export const STRENGTH_META: Readonly<
  Record<RelationshipEvidenceStrength, { readonly label: string }>
> = {
  weak: { label: 'Weak' },
  moderate: { label: 'Moderate' },
  strong: { label: 'Strong' },
};
