import { CheckCircle2, Cpu, Eye, Sparkles } from 'lucide-react';
import { cn } from '@/utils';

export type EpistemicTier =
  | 'observed_fact'
  | 'computed_stat'
  | 'ai_hypothesis'
  | 'investigator_conclusion';

interface EpistemicConfig {
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly badgeClassName: string;
  readonly icon: typeof Eye;
}

export const EPISTEMIC_TIER_CONFIG: Readonly<
  Record<EpistemicTier, EpistemicConfig>
> = {
  observed_fact: {
    label: 'Observed Fact',
    shortLabel: 'Observed Fact',
    description:
      'Direct schema, completeness, or metadata measurements observed in the uploaded dataset.',
    badgeClassName:
      'border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] text-[var(--dd-text-secondary)]',
    icon: Eye,
  },
  computed_stat: {
    label: 'Computed Statistical Finding',
    shortLabel: 'Computed Stat',
    description:
      'Deterministic statistical calculations, outlier tests, and distribution bounds.',
    badgeClassName:
      'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-subtle)] text-[var(--dd-accent-cyan)]',
    icon: Cpu,
  },
  ai_hypothesis: {
    label: 'AI-Generated Hypothesis',
    shortLabel: 'AI Hypothesis',
    description:
      'Probabilistic AI interpretation synthesized from aggregate summaries. Requires human verification.',
    badgeClassName:
      'border-[var(--dd-status-warning-border)] bg-[var(--dd-status-warning-subtle)] text-[var(--dd-status-warning)]',
    icon: Sparkles,
  },
  investigator_conclusion: {
    label: 'Investigator-Verified Conclusion',
    shortLabel: 'Verified Conclusion',
    description:
      'Accepted by investigator after corroborating source records and competing explanations.',
    badgeClassName:
      'border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-subtle)] text-[var(--dd-status-verified)]',
    icon: CheckCircle2,
  },
};

export function EpistemicBadge({
  tier,
  compact = false,
  className,
}: {
  readonly tier: EpistemicTier;
  readonly compact?: boolean;
  readonly className?: string;
}) {
  const cfg = EPISTEMIC_TIER_CONFIG[tier];
  const Icon = cfg.icon;

  return (
    <span
      title={cfg.description}
      data-epistemic-tier={tier}
      className={cn(
        'inline-flex items-center gap-1 rounded-[var(--dd-radius-xs)] border px-2 py-0.5 font-mono text-[0.625rem] font-medium uppercase tracking-[0.06em] whitespace-nowrap',
        cfg.badgeClassName,
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{compact ? cfg.shortLabel : cfg.label}</span>
    </span>
  );
}

/**
 * Epistemological Boundary Legend explaining the four distinct truth tiers
 * across Data Detective's AI Investigation Workspace.
 */
export function EpistemicLegendBar() {
  const orderedTiers: readonly EpistemicTier[] = [
    'observed_fact',
    'computed_stat',
    'ai_hypothesis',
    'investigator_conclusion',
  ];

  return (
    <section
      data-testid="ai-epistemic-legend"
      aria-label="Epistemological Classification Legend"
      className="dd-surface-primary overflow-hidden"
    >
      <div className="border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/50 px-4 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-[var(--dd-text-secondary)]">
            Epistemological Separation Standards
          </span>
          <span className="font-mono text-[0.625rem] text-[var(--dd-text-muted)]">
            AI interpretations never overwrite deterministic evidence or investigator conclusions
          </span>
        </div>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4 sm:px-5">
        {orderedTiers.map((tier) => {
          const cfg = EPISTEMIC_TIER_CONFIG[tier];
          return (
            <div
              key={tier}
              className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-elevated)]/40 p-2.5"
            >
              <div className="mb-1.5">
                <EpistemicBadge tier={tier} compact />
              </div>
              <p className="text-[0.75rem] leading-snug text-[var(--dd-text-muted)]">
                {cfg.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
