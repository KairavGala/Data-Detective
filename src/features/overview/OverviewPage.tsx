import { useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Crosshair,
  FileText,
  ShieldCheck,
  Table2,
  TerminalSquare,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PageContainer } from '@/components/layout/PageContainer';
import { DossierLabel } from '@/components/ui/DossierLabel';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { APP_CONFIG } from '@/config/app.config';
import { useDataset } from '@/context/DatasetContext';
import { useOptionalInvestigation } from '@/context/InvestigationContext';
import { useOptionalReports } from '@/context/ReportContext';
import {
  ActiveDatasetBanner,
  EvidenceIntakePanel,
} from '@/features/intake';
import { DatasetProfilingSection } from '@/features/profiling';
import { useReducedMotion } from '@/hooks';
import { formatCount } from '@/utils';
import { OverviewActivityTimeline } from './OverviewActivityTimeline';
import { OverviewChartPanel } from './OverviewChartPanel';
import { OverviewCommandHeader } from './OverviewCommandHeader';
import { OverviewEvidenceInspector } from './OverviewEvidenceInspector';
import { OverviewFeaturedInvestigation } from './OverviewFeaturedInvestigation';
import { OverviewKpiStrip } from './OverviewKpiStrip';

const MAX_MB = Math.round(APP_CONFIG.intake.maxFileSizeBytes / (1024 * 1024));

const ONBOARDING_WORKFLOW_STEPS = [
  {
    code: '01',
    title: 'Explore',
    description:
      'Search, filter, sort, and inspect tabular records with missing values highlighted.',
    icon: Table2,
  },
  {
    code: '02',
    title: 'Statistics',
    description:
      'Compute numeric distributions, quartiles, and categorical frequency tables locally.',
    icon: Activity,
  },
  {
    code: '03',
    title: 'Visualize',
    description:
      'Build schema-validated bar charts, histograms, line charts, scatter plots, and box plots.',
    icon: BarChart3,
  },
  {
    code: '04',
    title: 'Investigate',
    description:
      'Surface deterministic anomalies, log hypotheses, and compile exportable dossiers.',
    icon: Crosshair,
  },
] as const;

/**
 * State-aware Overview Investigation Command Center:
 * - Unloaded: structured forensic intake workstation awaiting a local dataset.
 * - Loaded: full command center combining active dataset controls, real 5-metric
 *   KPI strip, interactive primary visualization canvas, live Evidence Inspector,
 *   analytical module cards, and schema/quality profiling dossier.
 */
export function OverviewPage() {
  const {
    activeDataset,
    clearDataset,
    datasetProfile,
    profilingStatus,
    statisticalSummary,
    statisticsStatus,
    statisticsError,
    recomputeStatistics,
  } = useDataset();
  const investigationCtx = useOptionalInvestigation();
  const reportsCtx = useOptionalReports();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const [showIntakeWhileLoaded, setShowIntakeWhileLoaded] = useState(false);

  const handleClear = () => {
    clearDataset();
    setShowIntakeWhileLoaded(false);
  };

  if (!activeDataset) {
    return (
      <PageContainer width="wide">
        <div className="dd-anim-file-enter space-y-6">
          {/* Unloaded Forensic Intake Workstation */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
            {/* Left 7 columns: Command Briefing + Primary Intake Bay */}
            <div className="space-y-6 lg:col-span-7">
              <section
                data-testid="overview-onboarding-hero"
                className="dd-surface-elevated relative overflow-hidden p-6 sm:p-7"
              >
                {!prefersReducedMotion && (
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-[1px] overflow-hidden"
                    aria-hidden="true"
                  >
                    <div className="dd-anim-scan-x h-full w-1/2 bg-[linear-gradient(90deg,transparent,var(--dd-accent-cyan),transparent)]" />
                  </div>
                )}

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <DossierLabel
                      code="CASE WORKSPACE"
                      label="Awaiting Evidence File"
                    />
                    <StatusIndicator tone="analytical" label="Ready for Intake" />
                  </div>

                  <h2 className="max-w-2xl text-balance text-[clamp(1.6rem,2.5vw,2.15rem)] font-semibold leading-[1.16] tracking-[-0.025em] text-[var(--dd-text-primary)]">
                    Transform raw spreadsheets into evidence-backed discoveries.
                  </h2>

                  <p className="max-w-2xl text-[0.9375rem] leading-relaxed text-[var(--dd-text-secondary)]">
                    Upload a CSV or Excel (.xlsx) dataset to profile its schema,
                    compute descriptive statistics, explore interactive charts,
                    and investigate deterministic anomalies locally in your
                    browser.
                  </p>

                  {/* Clean unboxed technical intake specifications */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--dd-border-subtle)] pt-4 font-mono text-[0.72rem] text-[var(--dd-text-muted)] dd-tabular">
                    <span>
                      Formats:{' '}
                      <span className="text-[var(--dd-text-secondary)]">
                        {APP_CONFIG.intake.supportedExtensions.join(' · ')}
                      </span>
                    </span>
                    <span aria-hidden="true">/</span>
                    <span>
                      Limits:{' '}
                      <span className="text-[var(--dd-text-secondary)]">
                        {MAX_MB} MB · {formatCount(APP_CONFIG.intake.maxRows)}{' '}
                        rows · {formatCount(APP_CONFIG.intake.maxColumns)} cols
                      </span>
                    </span>
                    <span aria-hidden="true">/</span>
                    <span>
                      Privacy:{' '}
                      <span className="text-[var(--dd-text-secondary)]">
                        Local browser processing only
                      </span>
                    </span>
                  </div>
                </div>
              </section>

              <EvidenceIntakePanel
                onImportComplete={() => setShowIntakeWhileLoaded(false)}
              />
            </div>

            {/* Right 5 columns: Investigation Protocol & Local Boundary Summary */}
            <aside
              aria-labelledby="onboarding-workflow-heading"
              className="dd-surface-primary flex flex-col justify-between p-6 lg:col-span-5"
            >
              <div className="space-y-5">
                <div className="space-y-1.5 border-b border-[var(--dd-border-subtle)] pb-4">
                  <DossierLabel
                    code="INVESTIGATION PIPELINE"
                    label="Deterministic Workflow"
                  />
                  <h3
                    id="onboarding-workflow-heading"
                    className="text-[1.0625rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)]"
                  >
                    Analytical workflow once loaded
                  </h3>
                </div>

                <ol className="divide-y divide-[var(--dd-border-subtle)]">
                  {ONBOARDING_WORKFLOW_STEPS.map((step) => {
                    const Icon = step.icon;
                    return (
                      <li
                        key={step.code}
                        className="flex items-start gap-3.5 py-3.5 first:pt-0 last:pb-0"
                      >
                        <div
                          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] text-[var(--dd-accent-cyan)]"
                          aria-hidden="true"
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[0.7rem] text-[var(--dd-accent-cyan)] dd-tabular">
                              {step.code}
                            </span>
                            <h4 className="text-[0.875rem] font-semibold text-[var(--dd-text-primary)]">
                              {step.title}
                            </h4>
                          </div>
                          <p className="text-[0.8125rem] leading-relaxed text-[var(--dd-text-secondary)]">
                            {step.description}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="mt-6 flex items-start gap-2.5 border-t border-[var(--dd-border-subtle)] pt-4">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--dd-status-verified)]"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div className="font-mono text-[0.7rem] font-medium tracking-[0.05em] text-[var(--dd-text-primary)] uppercase">
                    Zero Raw-Row Transmission
                  </div>
                  <p className="text-[0.78rem] leading-relaxed text-[var(--dd-text-secondary)]">
                    Parsing, profiling, statistics, and chart generation execute
                    strictly inside browser memory. Optional AI briefs inspect
                    aggregate summaries only.
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </PageContainer>
    );
  }

  // Real live signals from existing contexts (never fabricated)
  const investigationSummary = reportsCtx?.activeSources?.investigation ?? null;
  const recommendedCharts = reportsCtx?.recommendedCharts ?? [];
  const activeCases = investigationCtx
    ? [...investigationCtx.currentDatasetCases]
        .filter((c) => !c.archived)
        .sort((a, b) => b.updatedAt - a.updatedAt)
    : [];
  const archivedCases = investigationCtx
    ? investigationCtx.currentDatasetCases.filter((c) => c.archived)
    : [];
  const activeCasesCount = activeCases.length;
  const hasVerifiedAiBrief = Boolean(investigationCtx?.verifiedAiBrief);
  const aiBriefGeneratedAt =
    investigationCtx?.verifiedAiBrief?.meta?.generatedAt ?? null;
  const currentDatasetReports = reportsCtx?.currentDatasetReports ?? [];
  const sessionReportsCount = reportsCtx ? reportsCtx.allReports.length : 0;

  // Strictly factual metadata for recent workspace launch cards
  const explorerMeta = `${formatCount(activeDataset.rowCount)} rows · ${formatCount(activeDataset.columnCount)} columns`;

  const statisticsMeta = statisticalSummary
    ? `${formatCount(statisticalSummary.numericColumns.length)} numeric · ${formatCount(statisticalSummary.categoricalColumns.length)} categorical`
    : statisticsStatus === 'analyzing' || profilingStatus === 'profiling'
      ? 'Computing statistical baselines…'
      : statisticsStatus === 'error' || profilingStatus === 'error'
        ? 'Analysis unavailable — retry below'
        : `${formatCount(activeDataset.columnCount)} columns queued`;

  const chartableColumnsCount = datasetProfile
    ? datasetProfile.typeDistribution.numeric +
      datasetProfile.typeDistribution.categorical +
      datasetProfile.typeDistribution.date
    : null;

  const visualizationsMeta =
    datasetProfile && chartableColumnsCount !== null
      ? `${formatCount(chartableColumnsCount)} of ${formatCount(datasetProfile.columnCount)} columns chartable`
      : profilingStatus === 'profiling'
        ? 'Detecting column schemas…'
        : profilingStatus === 'error'
          ? 'Schema profile required'
          : `${formatCount(activeDataset.columnCount)} columns loaded`;

  const investigationMeta = datasetProfile
    ? `${formatCount(datasetProfile.warnings.length)} quality notice${datasetProfile.warnings.length === 1 ? '' : 's'} · Quality ${datasetProfile.quality.overallScore}/100`
    : profilingStatus === 'profiling'
      ? 'Profiling dataset quality…'
      : profilingStatus === 'error'
        ? 'Profiling failed — retry below'
        : 'Ready for anomaly inspection';

  const assistantMeta = hasVerifiedAiBrief
    ? 'Verified AI brief ready for session'
    : investigationSummary
      ? `${formatCount(investigationSummary.overview.totalFindings)} findings available for aggregate brief`
      : 'Aggregate-only Q&A & brief engine';

  const reportsMeta =
    sessionReportsCount > 0
      ? `${formatCount(sessionReportsCount)} session dossier${sessionReportsCount === 1 ? '' : 's'} compiled`
      : `${formatCount(recommendedCharts.length)} chart${recommendedCharts.length === 1 ? '' : 's'} ready for A4 dossier`;

  const workspaceCards = [
    {
      id: 'explorer',
      title: 'Data Explorer',
      subtitle: 'Row & Column Inspection',
      path: '/explorer',
      icon: Table2,
      metadata: explorerMeta,
      description:
        'Filter, search, sort, and inspect records across all columns.',
    },
    {
      id: 'analysis',
      title: 'Statistics',
      subtitle: 'Statistical Analysis',
      path: '/analysis',
      icon: Activity,
      metadata: statisticsMeta,
      description:
        'Review descriptive statistics, quartiles, spread, and category frequencies.',
    },
    {
      id: 'visualizations',
      title: 'Visualizations',
      subtitle: 'Visualization Studio',
      path: '/visualizations',
      icon: BarChart3,
      metadata: visualizationsMeta,
      description:
        'Create schema-validated bar charts, histograms, line, scatter, and box plots.',
    },
    {
      id: 'investigation',
      title: 'Investigation',
      subtitle: 'Investigation Room',
      path: '/investigation',
      icon: Crosshair,
      metadata: investigationMeta,
      description:
        'Review deterministic findings, anomalies, evidence boards, and cases.',
    },
    {
      id: 'assistant',
      title: 'AI Sentry',
      subtitle: 'AI Assistant',
      path: '/assistant',
      icon: TerminalSquare,
      metadata: assistantMeta,
      description:
        'Generate evidence-grounded briefs and ask bounded aggregate dataset questions.',
    },
    {
      id: 'reports',
      title: 'Report Studio',
      subtitle: 'Reports & Export',
      path: '/reports',
      icon: FileText,
      metadata: reportsMeta,
      description:
        'Compile structured case dossiers with real charts and export multi-page A4 PDFs.',
    },
  ] as const;

  const anomalyCount = investigationSummary
    ? investigationSummary.overview.statisticalOutlierCount +
      investigationSummary.overview.dataQualityIssueCount
    : null;

  return (
    <PageContainer width="wide">
      <div
        data-testid="overview-loaded-workspace"
        className="dd-anim-file-enter space-y-5"
      >
        {/* 1. Central Command Header */}
        <OverviewCommandHeader
          dataset={activeDataset}
          profile={datasetProfile}
          profilingStatus={profilingStatus}
          statisticsStatus={statisticsStatus}
          investigation={investigationSummary}
          activeCases={activeCases}
          onRequestIngest={() => setShowIntakeWhileLoaded(true)}
          onCreateCase={investigationCtx?.createCase}
          onRerunAnalysis={recomputeStatistics}
        />

        {/* Dataset Provenance & Lifecycle Controls */}
        <ActiveDatasetBanner
          dataset={activeDataset}
          profile={datasetProfile}
          profilingStatus={profilingStatus}
          anomalyCount={anomalyCount}
          onClearDataset={handleClear}
          onRequestReplace={() => setShowIntakeWhileLoaded(true)}
          isReplaceOpen={showIntakeWhileLoaded}
        />

        {/* Optional Inline Replace-File Intake Panel (dismissible without losing active dataset) */}
        {showIntakeWhileLoaded && (
          <EvidenceIntakePanel
            onImportComplete={() => setShowIntakeWhileLoaded(false)}
            onCancel={() => setShowIntakeWhileLoaded(false)}
          />
        )}

        {/* 2. Intelligence Snapshot Telemetry Strip */}
        <OverviewKpiStrip
          dataset={activeDataset}
          profile={datasetProfile}
          profilingStatus={profilingStatus}
          investigation={investigationSummary}
          statisticsStatus={statisticsStatus}
          activeCasesCount={activeCasesCount}
          hasVerifiedAiBrief={hasVerifiedAiBrief}
          onRetryAnalysis={recomputeStatistics}
        />

        {/* 3. Master Asymmetrical Command Grid: Featured Case + Viz Deck | Alerts + Activity */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 xl:items-start">
          <div className="space-y-5 xl:col-span-8">
            <OverviewFeaturedInvestigation
              dataset={activeDataset}
              profile={datasetProfile}
              stats={statisticalSummary}
              investigation={investigationSummary}
              activeCases={activeCases}
              archivedCases={archivedCases}
              onStartCaseClick={() => navigate('/investigation')}
            />

            <OverviewChartPanel
              dataset={activeDataset}
              profile={datasetProfile}
              stats={statisticalSummary}
              recommendedCharts={recommendedCharts}
              profilingStatus={profilingStatus}
              statisticsStatus={statisticsStatus}
              statisticsError={statisticsError}
              onRetryStatistics={recomputeStatistics}
            />
          </div>

          <div className="space-y-5 xl:col-span-4">
            <OverviewEvidenceInspector
              investigation={investigationSummary}
              profilingStatus={profilingStatus}
              statisticsStatus={statisticsStatus}
              statisticsError={statisticsError}
              hasVerifiedAiBrief={hasVerifiedAiBrief}
              activeCases={activeCases}
              onRetryAnalysis={recomputeStatistics}
            />

            <OverviewActivityTimeline
              dataset={activeDataset}
              profile={datasetProfile}
              stats={statisticalSummary}
              investigation={investigationSummary}
              activeCases={activeCases}
              sessionReports={currentDatasetReports}
              aiBriefGeneratedAt={aiBriefGeneratedAt}
            />
          </div>
        </div>

        {/* 4. Recent Workspaces & Analytical Module Launcher (All 6 Workspaces) */}
        <section
          aria-labelledby="workspace-modules-heading"
          data-testid="overview-workspace-cards"
          className="dd-surface-primary overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/75 px-5 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <DossierLabel code="RECENT WORKSPACES" label="Analytical Modules" />
              <h3
                id="workspace-modules-heading"
                className="text-[0.9375rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)]"
              >
                Analytical Workspace
              </h3>
            </div>
            <span className="font-mono text-[0.65rem] text-[var(--dd-text-muted)] dd-tabular">
              6 Workspaces Bound to {activeDataset.fileName}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-px bg-[var(--dd-border-subtle)] sm:grid-cols-2 lg:grid-cols-3">
            {workspaceCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.id}
                  to={card.path}
                  className="group flex flex-col justify-between gap-2.5 bg-[var(--dd-surface-primary)] p-4 transition-colors duration-150 hover:bg-[var(--dd-surface-elevated)]"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon
                          className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <h4 className="truncate text-[0.875rem] font-semibold text-[var(--dd-text-primary)]">
                            {card.title}
                          </h4>
                          <span className="block font-mono text-[0.6rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
                            {card.subtitle}
                          </span>
                        </div>
                      </div>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-[var(--dd-text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--dd-accent-cyan)]"
                        aria-hidden="true"
                      />
                    </div>

                    <p className="text-[0.78rem] leading-relaxed text-[var(--dd-text-secondary)]">
                      {card.description}
                    </p>
                  </div>

                  <p className="font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
                    {card.metadata}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 5. Dataset Schema & Quality Profiling Dossier */}
        <DatasetProfilingSection />
      </div>
    </PageContainer>
  );
}
