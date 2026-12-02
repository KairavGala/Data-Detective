import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookmarkPlus,
  CalendarClock,
  Check,
  Database,
  FileWarning,
  GitCompare,
  Hash,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DossierLabel } from '@/components/ui/DossierLabel';
import { useOptionalInvestigation } from '@/context/InvestigationContext';
import {
  analyzeBenfordFirstDigit,
  analyzeDatasetMissingness,
  analyzeOutliersForColumn,
  analyzeTemporalColumn,
  computeCorrelationMatrix,
  type BenfordAnalysisResult,
  type ColumnOutlierAnalysisResult,
  type CorrelationMatrixResult,
  type DatasetMissingnessAnalysis,
  type TemporalAnalysisResult,
} from '@/engine/statistics';
import { prepareChartData } from '@/engine/visualization';
import { BoxPlotSvg } from '@/features/visualizations/charts/BoxPlotSvg';
import { HistogramSvg } from '@/features/visualizations/charts/HistogramSvg';
import type {
  CaseEvidenceItem,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  ImportedDataset,
  MissingValuePolicy,
} from '@/types';
import { cn, formatCount, formatPercentage, formatStatNumber } from '@/utils';

export type ForensicLabModuleId =
  | 'benford'
  | 'outliers'
  | 'correlation'
  | 'temporal'
  | 'missingness';

interface StatisticsLabWorkbenchProps {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary;
  readonly summary: DatasetStatisticalSummary;
  readonly missingValuePolicy: MissingValuePolicy;
}

const LAB_MODULES: readonly {
  readonly id: ForensicLabModuleId;
  readonly label: string;
  readonly shortCode: string;
  readonly icon: typeof Hash;
}[] = [
  { id: 'benford', label: "Benford's Law", shortCode: 'D1', icon: Hash },
  { id: 'outliers', label: 'Distribution & Outliers', shortCode: 'DIST', icon: Activity },
  { id: 'correlation', label: 'Correlation', shortCode: 'CORR', icon: GitCompare },
  { id: 'temporal', label: 'Temporal', shortCode: 'TIME', icon: CalendarClock },
  { id: 'missingness', label: 'Missingness', shortCode: 'MISS', icon: FileWarning },
];

function formatPValue(p: number | null): string {
  if (p === null || !Number.isFinite(p)) return 'N/A';
  if (p < 0.0001) return '< 0.0001';
  return p.toFixed(4);
}

function buildStatisticalEvidenceSnapshot(
  activeModule: ForensicLabModuleId,
  dataset: ImportedDataset,
  benfordResult: BenfordAnalysisResult | null,
  outlierResult: ColumnOutlierAnalysisResult | null,
  correlationResult: CorrelationMatrixResult,
  temporalResult: TemporalAnalysisResult | null,
  missingResult: DatasetMissingnessAnalysis,
  iqrMult: number,
  zThresh: number,
): {
  readonly title: string;
  readonly method: string;
  readonly paramsSummary: string;
  readonly resultSummary: string;
  readonly sourceRef: string;
  readonly columnIds: readonly string[];
  readonly canPin: boolean;
  readonly provenanceNote: string;
} {
  if (activeModule === 'benford' && benfordResult) {
    const canPin = benfordResult.sampleSize > 0;
    const pText = formatPValue(benfordResult.pValue);
    const chiText =
      benfordResult.chiSquare !== null ? benfordResult.chiSquare.toFixed(2) : 'n/a';
    const flaggedText =
      benfordResult.flaggedDigits.length > 0
        ? ` · Flagged digits: ${benfordResult.flaggedDigits.join(', ')}`
        : '';
    return {
      title: `Benford D1: ${benfordResult.columnName}`,
      method: "First-Digit Benford Goodness-of-Fit (df=8)",
      paramsSummary: `Positive values only · Applicability: ${benfordResult.applicability}`,
      resultSummary: `n=${benfordResult.sampleSize} · χ²=${chiText} · p=${pText} · MAD=${benfordResult.meanAbsoluteDeviation !== null ? benfordResult.meanAbsoluteDeviation.toFixed(4) : 'n/a'}${flaggedText}`,
      sourceRef: `stat:benford:${benfordResult.columnId}`,
      columnIds: [benfordResult.columnId],
      canPin,
      provenanceNote: `${dataset.fileName} · Statistical deviation != proof of fraud`,
    };
  }

  if (activeModule === 'outliers' && outlierResult) {
    return {
      title: `Outliers (${iqrMult}× IQR): ${outlierResult.columnName}`,
      method: 'Tukey IQR Fences & Sample Z-Score Sweep',
      paramsSummary: `IQR=${iqrMult}× · |Z|>${zThresh}σ`,
      resultSummary: `n=${outlierResult.validCount} · ${outlierResult.iqrOutlierCount} IQR outliers · ${outlierResult.zOutlierCount} Z outliers · Fences [${formatStatNumber(outlierResult.lowerFence)}, ${formatStatNumber(outlierResult.upperFence)}]`,
      sourceRef: `stat:outliers:${outlierResult.columnId}:${iqrMult}`,
      columnIds: [outlierResult.columnId],
      canPin: outlierResult.validCount > 0,
      provenanceNote: `${dataset.fileName} · Skewness=${outlierResult.skewness !== null ? outlierResult.skewness.toFixed(2) : 'n/a (n<8)'}`,
    };
  }

  if (activeModule === 'correlation') {
    const strongest = [...correlationResult.pairs]
      .filter((p) => p.pearsonR !== null || p.spearmanRho !== null)
      .sort(
        (a, b) =>
          Math.max(Math.abs(b.pearsonR ?? 0), Math.abs(b.spearmanRho ?? 0)) -
          Math.max(Math.abs(a.pearsonR ?? 0), Math.abs(a.spearmanRho ?? 0)),
      )[0];
    return {
      title: strongest
        ? `Correlation: ${strongest.colAName} vs ${strongest.colBName}`
        : 'Numeric Correlation Matrix',
      method: 'Pairwise Pearson r & Tie-Adjusted Spearman ρ',
      paramsSummary: `Pairwise complete-case deletion across ${correlationResult.columns.length} columns`,
      resultSummary: strongest
        ? `n=${strongest.pairCount} · r=${strongest.pearsonR !== null ? strongest.pearsonR.toFixed(3) : 'n/a'} · ρ=${strongest.spearmanRho !== null ? strongest.spearmanRho.toFixed(3) : 'n/a'} (correlation != causation)`
        : 'Requires at least 2 numeric columns with complete pairs.',
      sourceRef: strongest
        ? `stat:corr:${strongest.colAId}:${strongest.colBId}`
        : 'stat:corr:dataset',
      columnIds: strongest ? [strongest.colAId, strongest.colBId] : [],
      canPin: Boolean(strongest),
      provenanceNote: `${dataset.fileName} · ${correlationResult.pairs.length} evaluated pairs`,
    };
  }

  if (activeModule === 'temporal' && temporalResult) {
    return {
      title: `Temporal Clustering: ${temporalResult.columnName}`,
      method: 'Hourly & Daily Event Concentration Scan',
      paramsSummary: `Window ${temporalResult.minDateIso ?? 'n/a'} to ${temporalResult.maxDateIso ?? 'n/a'}`,
      resultSummary: `n=${temporalResult.filteredCount} parsed · Peak date=${temporalResult.peakDateIso ?? 'n/a'}${temporalResult.peakHour !== null ? ` · Peak hour=${String(temporalResult.peakHour).padStart(2, '0')}:00` : ''}`,
      sourceRef: `stat:temporal:${temporalResult.columnId}`,
      columnIds: [temporalResult.columnId],
      canPin: temporalResult.filteredCount > 0,
      provenanceNote: `${dataset.fileName} · ${temporalResult.unusualRecords.length} spike records sampled`,
    };
  }

  return {
    title: `Missingness Audit (${missingResult.overallCompletenessPercentage.toFixed(1)}% Complete)`,
    method: 'Completeness & Missing Pattern Enumeration',
    paramsSummary: `${missingResult.columns.length} columns · Policy-aware null detection`,
    resultSummary: `${missingResult.completeRowCount}/${missingResult.totalRows} complete rows · ${missingResult.incompleteRowCount} incomplete rows · ${missingResult.patterns.length} distinct gap patterns`,
    sourceRef: `stat:missingness:${dataset.id}`,
    columnIds: missingResult.columns.filter((c) => c.missingCount > 0).slice(0, 4).map((c) => c.columnId),
    canPin: missingResult.totalRows > 0,
    provenanceNote: `${dataset.fileName} · Observed patterns do not classify MCAR/MAR/MNAR`,
  };
}

/**
 * Forensic Statistical Analysis Laboratory Workbench:
 * 1) Benford's Law (First-Digit Chi-square goodness-of-fit & applicability)
 * 2) Distribution & Outliers (Histogram + BoxPlot + Tukey IQR/Z-Score + linked rows)
 * 3) Correlation Matrix (Pearson r & tie-aware Spearman ρ)
 * 4) Temporal Analysis (Hourly & daily distributions + date range filtering)
 * 5) Missingness Patterns (Completeness & gap co-occurrence)
 * + Direct Statistical Evidence Case Pinning Inspector
 */
export function StatisticsLabWorkbench({
  dataset,
  profile,
  summary,
  missingValuePolicy,
}: StatisticsLabWorkbenchProps) {
  const investigationCtx = useOptionalInvestigation();
  const [activeModule, setActiveModule] = useState<ForensicLabModuleId>('benford');

  const numericColumns = summary.numericColumns;
  const dateColumns = useMemo(
    () => profile.columns.filter((c) => c.detectedType === 'date'),
    [profile.columns],
  );

  const [selectedNumColId, setSelectedNumColId] = useState<string>(
    () => numericColumns[0]?.columnId ?? profile.columns[0]?.columnId ?? '',
  );
  const [selectedDateColId, setSelectedDateColId] = useState<string>(
    () => dateColumns[0]?.columnId ?? '',
  );
  const [iqrMult, setIqrMult] = useState<number>(1.5);
  const [zThresh, setZThresh] = useState<number>(3.0);
  const [corrMetric, setCorrMetric] = useState<'pearson' | 'spearman'>('pearson');
  const [startDateIso, setStartDateIso] = useState<string>('');
  const [endDateIso, setEndDateIso] = useState<string>('');
  const [targetCaseId, setTargetCaseId] = useState<string>('__new__');
  const [pinConfirmation, setPinConfirmation] = useState<{
    readonly caseId: string;
    readonly text: string;
  } | null>(null);

  useEffect(() => {
    if (!dataset.columns.some((c) => c.id === selectedNumColId)) {
      setSelectedNumColId(
        numericColumns[0]?.columnId ?? profile.columns[0]?.columnId ?? '',
      );
    }
  }, [dataset.columns, numericColumns, profile.columns, selectedNumColId]);

  useEffect(() => {
    if (!dateColumns.some((c) => c.columnId === selectedDateColId)) {
      setSelectedDateColId(dateColumns[0]?.columnId ?? '');
      setStartDateIso('');
      setEndDateIso('');
    }
  }, [dateColumns, selectedDateColId]);

  const activeCases = useMemo(
    () => (investigationCtx ? investigationCtx.currentDatasetCases.filter((c) => !c.archived) : []),
    [investigationCtx],
  );

  useEffect(() => {
    if (activeCases.length > 0 && targetCaseId === '__new__') {
      setTargetCaseId(activeCases[0]!.id);
    } else if (
      targetCaseId !== '__new__' &&
      !activeCases.some((c) => c.id === targetCaseId)
    ) {
      setTargetCaseId(activeCases[0]?.id ?? '__new__');
    }
  }, [activeCases, targetCaseId]);

  useEffect(() => {
    setPinConfirmation(null);
  }, [activeModule, selectedNumColId, selectedDateColId]);

  const benfordResult = useMemo(() => {
    if (!selectedNumColId) return null;
    return analyzeBenfordFirstDigit(dataset, profile, selectedNumColId, missingValuePolicy);
  }, [dataset, profile, selectedNumColId, missingValuePolicy]);

  const outlierResult = useMemo(() => {
    if (!selectedNumColId) return null;
    return analyzeOutliersForColumn(
      dataset,
      summary,
      selectedNumColId,
      { iqrMultiplier: iqrMult, zThreshold: zThresh },
      missingValuePolicy,
    );
  }, [dataset, summary, selectedNumColId, iqrMult, zThresh, missingValuePolicy]);

  const outlierHistogram = useMemo(() => {
    if (!selectedNumColId || activeModule !== 'outliers') return null;
    const prepared = prepareChartData(dataset, profile, summary, {
      id: '__lab_hist__',
      type: 'histogram',
      title: `${selectedNumColId} Distribution`,
      xColumnId: selectedNumColId,
      xAxisLabel:
        dataset.columns.find((c) => c.id === selectedNumColId)?.name ?? selectedNumColId,
      yAxisLabel: 'Frequency',
      categorySort: 'freq_desc',
      maxCategories: 10,
      binCount: 12,
      showLegend: true,
    });
    return prepared.type === 'histogram' && prepared.status === 'ready'
      ? prepared
      : null;
  }, [dataset, profile, summary, selectedNumColId, activeModule]);

  const outlierBoxPlot = useMemo(() => {
    if (!selectedNumColId || activeModule !== 'outliers') return null;
    const prepared = prepareChartData(dataset, profile, summary, {
      id: '__lab_box__',
      type: 'boxplot',
      title: `${selectedNumColId} Quartile Spread`,
      xColumnId: selectedNumColId,
      xAxisLabel:
        dataset.columns.find((c) => c.id === selectedNumColId)?.name ?? selectedNumColId,
      yAxisLabel: 'Value',
      categorySort: 'freq_desc',
      maxCategories: 10,
      showLegend: true,
    });
    return prepared.type === 'boxplot' && prepared.status === 'ready'
      ? prepared
      : null;
  }, [dataset, profile, summary, selectedNumColId, activeModule]);

  const correlationResult = useMemo(
    () => computeCorrelationMatrix(dataset, profile, missingValuePolicy),
    [dataset, profile, missingValuePolicy],
  );

  const temporalResult = useMemo(() => {
    if (!selectedDateColId) return null;
    return analyzeTemporalColumn(
      dataset,
      profile,
      selectedDateColId,
      {
        startDateIso: startDateIso || undefined,
        endDateIso: endDateIso || undefined,
      },
      missingValuePolicy,
    );
  }, [dataset, profile, selectedDateColId, startDateIso, endDateIso, missingValuePolicy]);

  const missingResult = useMemo(
    () => analyzeDatasetMissingness(dataset, profile, missingValuePolicy),
    [dataset, profile, missingValuePolicy],
  );

  const evidenceSnapshot = useMemo(
    () =>
      buildStatisticalEvidenceSnapshot(
        activeModule,
        dataset,
        benfordResult,
        outlierResult,
        correlationResult,
        temporalResult,
        missingResult,
        iqrMult,
        zThresh,
      ),
    [
      activeModule,
      dataset,
      benfordResult,
      outlierResult,
      correlationResult,
      temporalResult,
      missingResult,
      iqrMult,
      zThresh,
    ],
  );

  const handlePinStatisticToCase = () => {
    if (!investigationCtx || !evidenceSnapshot.canPin) return;
    const item: CaseEvidenceItem = {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'statistic',
      title: evidenceSnapshot.title,
      sourceRef: evidenceSnapshot.sourceRef,
      description: `${evidenceSnapshot.method} · ${evidenceSnapshot.paramsSummary} · ${evidenceSnapshot.resultSummary}`.slice(
        0,
        240,
      ),
      addedAt: Date.now(),
      destinationUrl: '/analysis',
      columnIds: [...evidenceSnapshot.columnIds],
    };

    if (targetCaseId === '__new__' || activeCases.length === 0) {
      const created = investigationCtx.createCase({
        title: `Lab Audit · ${evidenceSnapshot.title}`,
        description: `${evidenceSnapshot.method} recorded from Statistical Analysis Laboratory (${dataset.fileName}).`,
        priority: 'medium',
        initialEvidence: [item],
      });
      if (created) {
        setTargetCaseId(created.caseItem.id);
        setPinConfirmation({
          caseId: created.caseItem.id,
          text: `Pinned to ${created.caseItem.id}`,
        });
      }
      return;
    }

    const ok = investigationCtx.addEvidence(targetCaseId, item);
    setPinConfirmation({
      caseId: targetCaseId,
      text: ok
        ? `Pinned to ${targetCaseId}`
        : `Already pinned in ${targetCaseId}`,
    });
  };

  return (
    <section
      aria-label="Forensic statistical laboratory workbench"
      data-testid="statistics-lab-workbench"
      className="space-y-4"
    >
      {/* Top Laboratory Method Switcher */}
      <div className="dd-surface-primary flex flex-wrap items-center justify-between gap-3 p-3">
        <div
          role="tablist"
          aria-label="Forensic statistical tests"
          className="flex flex-wrap items-center gap-1.5"
        >
          {LAB_MODULES.map((mod) => {
            const Icon = mod.icon;
            const active = activeModule === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`stats-lab-tab-${mod.id}`}
                onClick={() => setActiveModule(mod.id)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-2 rounded-[var(--dd-radius-sm)] border px-3 py-2 font-mono text-[0.74rem] transition-colors whitespace-nowrap',
                  active
                    ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] font-semibold text-[var(--dd-accent-cyan)]'
                    : 'border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{mod.label}</span>
              </button>
            );
          })}
        </div>

        <span className="font-mono text-[0.68rem] text-[var(--dd-text-muted)]">
          Forensic Lab · Local In-Memory Engine
        </span>
      </div>

      {/* Main Two-Column Laboratory + Evidence Case Pinning Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_330px] xl:items-start">
        <div className="dd-surface-primary min-w-0 overflow-hidden p-5">
          {/* 1. BENFORD'S LAW PANEL */}
          {activeModule === 'benford' && (
            <div className="space-y-4" data-testid="stats-lab-benford">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--dd-border-subtle)] pb-4">
                <div className="space-y-1">
                  <DossierLabel
                    code="BENFORD D1"
                    label="Logarithmic Leading-Digit Test"
                  />
                  <h3 className="text-[1.0625rem] font-semibold text-[var(--dd-text-primary)]">
                    Benford&rsquo;s Law First-Digit Analysis
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="benford-col-select"
                    className="font-mono text-[0.68rem] text-[var(--dd-text-muted)] uppercase"
                  >
                    Variable
                  </label>
                  <select
                    id="benford-col-select"
                    value={selectedNumColId}
                    onChange={(e) => setSelectedNumColId(e.target.value)}
                    className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
                  >
                    {profile.columns.map((col) => (
                      <option key={col.columnId} value={col.columnId}>
                        {col.name} ({col.detectedType})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {benfordResult && (
                <>
                  {/* Applicability Guardrail Banner */}
                  <div
                    data-testid="benford-applicability-banner"
                    className={cn(
                      'rounded-[var(--dd-radius-sm)] border px-4 py-3 text-[0.8rem]',
                      benfordResult.applicability === 'suitable'
                        ? 'border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)]/55 text-[var(--dd-text-primary)]'
                        : benfordResult.applicability === 'cautionary'
                          ? 'border-[var(--dd-status-warning-border)] bg-[var(--dd-status-warning-dim)]/60 text-[var(--dd-text-primary)]'
                          : 'border-[var(--dd-status-anomaly-border)] bg-[var(--dd-status-anomaly-dim)]/65 text-[var(--dd-text-primary)]',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[0.7rem] font-semibold uppercase">
                      <span>
                        Suitability Check: {benfordResult.applicability}
                      </span>
                      <span className="dd-tabular">
                        Positive n = {formatCount(benfordResult.sampleSize)} · Span{' '}
                        {benfordResult.ordersOfMagnitude.toFixed(2)} decades
                      </span>
                    </div>
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[0.78rem] text-[var(--dd-text-secondary)]">
                      {benfordResult.applicabilityReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Goodness-of-Fit Metrics */}
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono dd-tabular">
                    <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-3">
                      <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                        Chi-Square (df=8)
                      </dt>
                      <dd className="mt-1 text-[1rem] font-semibold text-[var(--dd-text-primary)]">
                        {benfordResult.chiSquare !== null
                          ? benfordResult.chiSquare.toFixed(2)
                          : 'N/A'}
                      </dd>
                    </div>
                    <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-3">
                      <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                        P-Value
                      </dt>
                      <dd
                        className={cn(
                          'mt-1 text-[1rem] font-semibold',
                          benfordResult.pValue !== null && benfordResult.pValue < 0.01
                            ? 'text-[var(--dd-status-anomaly)]'
                            : benfordResult.pValue !== null && benfordResult.pValue < 0.05
                              ? 'text-[var(--dd-status-warning)]'
                              : 'text-[var(--dd-status-verified)]',
                        )}
                      >
                        {formatPValue(benfordResult.pValue)}
                      </dd>
                    </div>
                    <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-3">
                      <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                        MAD (Nigrini)
                      </dt>
                      <dd className="mt-1 text-[1rem] font-semibold text-[var(--dd-text-primary)]">
                        {benfordResult.meanAbsoluteDeviation !== null
                          ? benfordResult.meanAbsoluteDeviation.toFixed(4)
                          : 'N/A'}
                      </dd>
                    </div>
                    <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-3">
                      <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                        Cram&eacute;r&rsquo;s V
                      </dt>
                      <dd className="mt-1 text-[1rem] font-semibold text-[var(--dd-accent-cyan)]">
                        {benfordResult.cramersV !== null
                          ? benfordResult.cramersV.toFixed(3)
                          : 'N/A'}
                      </dd>
                    </div>
                  </dl>

                  {/* Observed vs Theoretical Benford Chart */}
                  {benfordResult.sampleSize > 0 && (
                    <div className="space-y-3 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[0.68rem] text-[var(--dd-text-muted)]">
                        <span>OBSERVED DIGIT FREQUENCIES VS LOG₁₀(1 + 1/d)</span>
                        <div className="flex items-center gap-4">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-[var(--dd-accent-cyan)]" />
                            Expected Benford
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-3 bg-[var(--dd-status-anomaly)]/80" />
                            High |Z| &ge; 2.58
                          </span>
                        </div>
                      </div>

                      <div className="grid h-44 grid-cols-9 items-end gap-2 pt-4">
                        {benfordResult.digits.map((d) => {
                          const scaleMax = Math.max(
                            35,
                            ...benfordResult.digits.map((x) =>
                              Math.max(x.observedPercentage, x.expectedPercentage),
                            ),
                          );
                          const obsH = Math.max(
                            2,
                            (d.observedPercentage / scaleMax) * 100,
                          );
                          const expY = (d.expectedPercentage / scaleMax) * 100;
                          return (
                            <div
                              key={d.digit}
                              className="relative flex h-full flex-col items-center justify-end"
                              title={`Digit ${d.digit}: Observed ${d.observedPercentage.toFixed(1)}% (${d.observedCount}) vs Expected ${d.expectedPercentage.toFixed(1)}% (Z=${d.zScore.toFixed(2)})`}
                            >
                              <div className="relative flex w-full flex-1 items-end justify-center">
                                {/* Observed bar */}
                                <div
                                  className={cn(
                                    'w-full max-w-[40px] rounded-t-[2px] border transition-all',
                                    d.isFlagged
                                      ? 'border-[var(--dd-status-anomaly)] bg-[var(--dd-status-anomaly)]/45'
                                      : 'border-[var(--dd-border-strong)] bg-[var(--dd-surface-elevated)]',
                                  )}
                                  style={{ height: `${obsH}%` }}
                                />
                                {/* Expected Benford benchmark marker */}
                                <div
                                  className="pointer-events-none absolute inset-x-1 flex items-center justify-center"
                                  style={{ bottom: `${expY}%` }}
                                >
                                  <span className="h-0.5 w-full bg-[var(--dd-accent-cyan)]" />
                                  <span className="absolute h-2 w-2 rounded-full border border-[#0c0e12] bg-[var(--dd-accent-cyan)]" />
                                </div>
                              </div>
                              <div className="mt-1.5 font-mono text-[0.72rem] font-semibold text-[var(--dd-text-primary)] dd-tabular">
                                {d.digit}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Leading Digit Ledger Table */}
                  <div className="overflow-x-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)]">
                    <table className="w-full border-collapse text-left font-mono text-[0.74rem] dd-tabular">
                      <thead>
                        <tr className="border-b border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] text-[0.64rem] tracking-[0.07em] text-[var(--dd-text-muted)] uppercase">
                          <th className="px-3 py-2">Digit</th>
                          <th className="px-3 py-2 text-right">Expected</th>
                          <th className="px-3 py-2 text-right">Observed</th>
                          <th className="px-3 py-2 text-right">Count</th>
                          <th className="px-3 py-2 text-right">Delta (pp)</th>
                          <th className="px-3 py-2 text-right">Z-Score</th>
                          <th className="px-3 py-2 text-right">Flag</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--dd-border-subtle)]">
                        {benfordResult.digits.map((d) => (
                          <tr
                            key={d.digit}
                            className={cn(
                              d.isFlagged && 'bg-[var(--dd-status-anomaly-dim)]/30',
                            )}
                          >
                            <td className="px-3 py-1.5 font-semibold text-[var(--dd-text-primary)]">
                              Digit {d.digit}
                            </td>
                            <td className="px-3 py-1.5 text-right text-[var(--dd-accent-cyan)]">
                              {formatPercentage(d.expectedPercentage, 2)}
                            </td>
                            <td className="px-3 py-1.5 text-right text-[var(--dd-text-primary)]">
                              {formatPercentage(d.observedPercentage, 2)}
                            </td>
                            <td className="px-3 py-1.5 text-right text-[var(--dd-text-secondary)]">
                              {formatCount(d.observedCount)}
                            </td>
                            <td
                              className={cn(
                                'px-3 py-1.5 text-right',
                                d.percentagePointDelta >= 0
                                  ? 'text-[var(--dd-status-verified)]'
                                  : 'text-[var(--dd-text-muted)]',
                              )}
                            >
                              {d.percentagePointDelta >= 0 ? '+' : ''}
                              {d.percentagePointDelta.toFixed(2)}
                            </td>
                            <td className="px-3 py-1.5 text-right text-[var(--dd-text-secondary)]">
                              {d.zScore.toFixed(2)}σ
                            </td>
                            <td className="px-3 py-1.5 text-right">
                              {d.isFlagged ? (
                                <span className="rounded-[2px] border border-[var(--dd-status-anomaly-border)] bg-[var(--dd-status-anomaly-dim)] px-1.5 py-0.5 text-[0.62rem] font-semibold text-[var(--dd-status-anomaly)] uppercase">
                                  Deviation
                                </span>
                              ) : (
                                <span className="text-[0.65rem] text-[var(--dd-text-muted)]">
                                  Baseline
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Methodological Disclaimer */}
                  <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] p-3 text-[0.76rem] leading-relaxed text-[var(--dd-text-secondary)]">
                    <ShieldCheck
                      className="mr-1.5 inline h-3.5 w-3.5 text-[var(--dd-accent-cyan)]"
                      aria-hidden="true"
                    />
                    {benfordResult.methodologicalDisclaimer}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 2. DISTRIBUTION & OUTLIERS PANEL */}
          {activeModule === 'outliers' && (
            <div className="space-y-4" data-testid="stats-lab-outliers">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--dd-border-subtle)] pb-4">
                <div className="space-y-1">
                  <DossierLabel
                    code="DISTRIBUTION"
                    label="Histogram, Quartiles & Outlier Fences"
                  />
                  <h3 className="text-[1.0625rem] font-semibold text-[var(--dd-text-primary)]">
                    Distribution &amp; Outlier Laboratory
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 font-mono text-[0.72rem]">
                  <select
                    aria-label="Outlier numeric column"
                    value={selectedNumColId}
                    onChange={(e) => setSelectedNumColId(e.target.value)}
                    className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[var(--dd-text-primary)] focus:border-[var(--dd-accent-cyan-border)] focus:outline-none"
                  >
                    {numericColumns.map((col) => (
                      <option key={col.columnId} value={col.columnId}>
                        {col.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Tukey IQR multiplier"
                    value={iqrMult}
                    onChange={(e) => setIqrMult(Number(e.target.value))}
                    className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2 py-1.5 text-[var(--dd-text-secondary)]"
                  >
                    <option value={1.5}>1.5× IQR</option>
                    <option value={2.0}>2.0× IQR</option>
                    <option value={3.0}>3.0× IQR</option>
                  </select>

                  <select
                    aria-label="Z-Score threshold"
                    value={zThresh}
                    onChange={(e) => setZThresh(Number(e.target.value))}
                    className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2 py-1.5 text-[var(--dd-text-secondary)]"
                  >
                    <option value={2.5}>|Z| &gt; 2.5σ</option>
                    <option value={3.0}>|Z| &gt; 3.0σ</option>
                    <option value={3.5}>|Z| &gt; 3.5σ</option>
                  </select>
                </div>
              </div>

              {numericColumns.length === 0 ? (
                <p className="py-6 font-mono text-[0.78rem] text-[var(--dd-text-muted)]">
                  No numeric columns detected in the active dataset.
                </p>
              ) : (
                <>
                  {outlierHistogram && outlierBoxPlot && (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-3">
                        <HistogramSvg
                          data={outlierHistogram}
                          xAxisLabel={outlierHistogram.xColumnName}
                          yAxisLabel="Count"
                          showLegend={true}
                          chartTitle={`${outlierHistogram.xColumnName} Histogram`}
                        />
                      </div>
                      <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-3">
                        <BoxPlotSvg
                          data={outlierBoxPlot}
                          xAxisLabel={outlierBoxPlot.xColumnName}
                          showLegend={true}
                          chartTitle={`${outlierBoxPlot.xColumnName} Box Plot`}
                        />
                      </div>
                    </div>
                  )}

                  {outlierResult && (
                    <>
                      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-[0.75rem] dd-tabular">
                        <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
                          <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                            Lower Fence
                          </dt>
                          <dd className="mt-0.5 font-semibold text-[var(--dd-text-primary)]">
                            {formatStatNumber(outlierResult.lowerFence)}
                          </dd>
                        </div>
                        <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
                          <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                            Upper Fence
                          </dt>
                          <dd className="mt-0.5 font-semibold text-[var(--dd-text-primary)]">
                            {formatStatNumber(outlierResult.upperFence)}
                          </dd>
                        </div>
                        <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
                          <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                            Outlier Counts
                          </dt>
                          <dd className="mt-0.5 font-semibold text-[var(--dd-status-anomaly)]">
                            {formatCount(outlierResult.iqrOutlierCount)} IQR ·{' '}
                            {formatCount(outlierResult.zOutlierCount)} Z
                          </dd>
                        </div>
                        <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
                          <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                            Skewness (G1)
                          </dt>
                          <dd className="mt-0.5 font-semibold text-[var(--dd-accent-cyan)]">
                            {outlierResult.skewness !== null
                              ? outlierResult.skewness.toFixed(3)
                              : 'N/A (n<8)'}
                          </dd>
                        </div>
                      </dl>

                      {outlierResult.records.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-mono text-[0.65rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                            Outlier Records (Top {formatCount(outlierResult.records.length)})
                          </div>
                          <div className="max-h-56 overflow-y-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)]">
                            <table className="w-full border-collapse text-left font-mono text-[0.74rem] dd-tabular">
                              <thead>
                                <tr className="border-b border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] text-[0.64rem] text-[var(--dd-text-muted)] uppercase">
                                  <th className="px-3 py-2">Row #</th>
                                  <th className="px-3 py-2 text-right">Value</th>
                                  <th className="px-3 py-2 text-right">Z-Score</th>
                                  <th className="px-3 py-2">Trigger</th>
                                  <th className="px-3 py-2 text-right">Source</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--dd-border-subtle)]">
                                {outlierResult.records.map((rec) => (
                                  <tr key={rec.rowNumber}>
                                    <td className="px-3 py-1.5 text-[var(--dd-text-primary)]">
                                      #{formatCount(rec.rowNumber)}
                                    </td>
                                    <td className="px-3 py-1.5 text-right font-semibold text-[var(--dd-status-anomaly)]">
                                      {rec.rawValue}
                                    </td>
                                    <td className="px-3 py-1.5 text-right text-[var(--dd-text-secondary)]">
                                      {rec.zScore !== null ? `${rec.zScore.toFixed(2)}σ` : '—'}
                                    </td>
                                    <td className="px-3 py-1.5 text-[0.68rem] text-[var(--dd-text-muted)]">
                                      {rec.iqrFlag && rec.zFlag
                                        ? 'IQR + Z-Score'
                                        : rec.iqrFlag
                                          ? 'IQR Fence'
                                          : 'Z-Score'}
                                    </td>
                                    <td className="px-3 py-1.5 text-right">
                                      <Link
                                        to={`/explorer?row=${rec.rowNumber}&column=${encodeURIComponent(outlierResult.columnId)}`}
                                        className="text-[var(--dd-accent-cyan)] hover:underline"
                                      >
                                        Explorer →
                                      </Link>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* 3. CORRELATION MATRIX PANEL */}
          {activeModule === 'correlation' && (
            <div className="space-y-4" data-testid="stats-lab-correlation">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--dd-border-subtle)] pb-4">
                <div className="space-y-1">
                  <DossierLabel
                    code="CORRELATION"
                    label="Linear Pearson r vs Rank Spearman ρ"
                  />
                  <h3 className="text-[1.0625rem] font-semibold text-[var(--dd-text-primary)]">
                    Pairwise Numeric Correlation Matrix
                  </h3>
                </div>

                <div
                  role="group"
                  aria-label="Correlation coefficient type"
                  className="inline-flex rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] p-0.5 font-mono text-[0.72rem]"
                >
                  {(['pearson', 'spearman'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCorrMetric(m)}
                      className={cn(
                        'cursor-pointer rounded-[2px] px-2.5 py-1 capitalize',
                        corrMetric === m
                          ? 'bg-[var(--dd-accent-cyan-dim)] font-semibold text-[var(--dd-accent-cyan)]'
                          : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text-primary)]',
                      )}
                    >
                      {m === 'pearson' ? 'Pearson r' : 'Spearman ρ'}
                    </button>
                  ))}
                </div>
              </div>

              {correlationResult.columns.length < 2 ? (
                <p className="py-6 font-mono text-[0.78rem] text-[var(--dd-text-muted)]">
                  At least 2 numeric columns are required to compute correlation coefficients.
                </p>
              ) : (
                <>
                  {/* Matrix Grid */}
                  <div className="overflow-x-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-3">
                    <table className="border-collapse font-mono text-[0.72rem] dd-tabular">
                      <thead>
                        <tr>
                          <th className="p-2 text-left text-[var(--dd-text-muted)]">Var</th>
                          {correlationResult.columns.map((c) => (
                            <th
                              key={c.columnId}
                              className="max-w-[110px] truncate p-2 text-center text-[var(--dd-text-secondary)]"
                              title={c.name}
                            >
                              {c.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {correlationResult.columns.map((rowCol, rIdx) => (
                          <tr key={rowCol.columnId}>
                            <td
                              className="max-w-[130px] truncate p-2 font-medium text-[var(--dd-text-primary)]"
                              title={rowCol.name}
                            >
                              {rowCol.name}
                            </td>
                            {correlationResult.columns.map((colCol, cIdx) => {
                              if (rIdx === cIdx) {
                                return (
                                  <td
                                    key={colCol.columnId}
                                    className="border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-elevated)] p-2 text-center font-semibold text-[var(--dd-text-muted)]"
                                  >
                                    1.00
                                  </td>
                                );
                              }
                              const pair = correlationResult.pairs.find(
                                (p) =>
                                  (p.colAId === rowCol.columnId && p.colBId === colCol.columnId) ||
                                  (p.colBId === rowCol.columnId && p.colAId === colCol.columnId),
                              );
                              const val =
                                corrMetric === 'pearson'
                                  ? (pair?.pearsonR ?? null)
                                  : (pair?.spearmanRho ?? null);
                              const abs = val !== null ? Math.abs(val) : 0;
                              const tint =
                                val === null
                                  ? 'bg-[var(--dd-surface-recessed)] text-[var(--dd-text-muted)]'
                                  : val >= 0
                                    ? abs >= 0.7
                                      ? 'bg-[var(--dd-accent-cyan)]/35 text-[var(--dd-text-primary)] font-semibold'
                                      : abs >= 0.4
                                        ? 'bg-[var(--dd-accent-cyan)]/18 text-[var(--dd-text-primary)]'
                                        : 'bg-[var(--dd-bg-canvas)] text-[var(--dd-text-secondary)]'
                                    : abs >= 0.7
                                      ? 'bg-[var(--dd-status-anomaly)]/35 text-[var(--dd-text-primary)] font-semibold'
                                      : abs >= 0.4
                                        ? 'bg-[var(--dd-status-anomaly)]/18 text-[var(--dd-text-primary)]'
                                        : 'bg-[var(--dd-bg-canvas)] text-[var(--dd-text-secondary)]';
                              return (
                                <td
                                  key={colCol.columnId}
                                  title={
                                    pair
                                      ? `${rowCol.name} vs ${colCol.name} · n=${pair.pairCount} (${pair.excludedPairCount} excluded)`
                                      : undefined
                                  }
                                  className={cn(
                                    'border border-[var(--dd-border-subtle)] p-2 text-center',
                                    tint,
                                  )}
                                >
                                  {val !== null ? val.toFixed(2) : 'N/A'}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Detailed Pairwise Table */}
                  <div className="overflow-x-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)]">
                    <table className="w-full border-collapse text-left font-mono text-[0.74rem] dd-tabular">
                      <thead>
                        <tr className="border-b border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] text-[0.64rem] text-[var(--dd-text-muted)] uppercase">
                          <th className="px-3 py-2">Variable Pair</th>
                          <th className="px-3 py-2 text-right">Complete n (Excl.)</th>
                          <th className="px-3 py-2 text-right">Pearson r (p)</th>
                          <th className="px-3 py-2 text-right">Spearman ρ (p)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--dd-border-subtle)]">
                        {correlationResult.pairs.map((p) => (
                          <tr key={`${p.colAId}-${p.colBId}`}>
                            <td className="px-3 py-1.5 text-[var(--dd-text-primary)]">
                              {p.colAName} × {p.colBName}
                            </td>
                            <td className="px-3 py-1.5 text-right text-[var(--dd-text-secondary)]">
                              {formatCount(p.pairCount)} ({formatCount(p.excludedPairCount)})
                            </td>
                            <td className="px-3 py-1.5 text-right text-[var(--dd-accent-cyan)]">
                              {p.pearsonR !== null
                                ? `${p.pearsonR.toFixed(3)} (${formatPValue(p.pearsonPValue)})`
                                : 'N/A'}
                            </td>
                            <td className="px-3 py-1.5 text-right text-[var(--dd-status-verified)]">
                              {p.spearmanRho !== null
                                ? `${p.spearmanRho.toFixed(3)} (${formatPValue(p.spearmanPValue)})`
                                : 'N/A'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] p-3 text-[0.76rem] text-[var(--dd-text-secondary)]">
                    <p>{correlationResult.missingHandlingNote}</p>
                    <p>{correlationResult.interpretationNote}</p>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 4. TEMPORAL CLUSTERING PANEL */}
          {activeModule === 'temporal' && (
            <div className="space-y-4" data-testid="stats-lab-temporal">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--dd-border-subtle)] pb-4">
                <div className="space-y-1">
                  <DossierLabel
                    code="TEMPORAL LAB"
                    label="Hourly & Daily Distribution"
                  />
                  <h3 className="text-[1.0625rem] font-semibold text-[var(--dd-text-primary)]">
                    Temporal &amp; Event Concentration Analysis
                  </h3>
                </div>

                {dateColumns.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[0.72rem]">
                    <select
                      aria-label="Timestamp column"
                      value={selectedDateColId}
                      onChange={(e) => setSelectedDateColId(e.target.value)}
                      className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[var(--dd-text-primary)]"
                    >
                      {dateColumns.map((c) => (
                        <option key={c.columnId} value={c.columnId}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      aria-label="Temporal start date"
                      value={startDateIso}
                      onChange={(e) => setStartDateIso(e.target.value)}
                      className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2 py-1 text-[var(--dd-text-primary)]"
                    />
                    <span className="text-[var(--dd-text-muted)]">to</span>
                    <input
                      type="date"
                      aria-label="Temporal end date"
                      value={endDateIso}
                      onChange={(e) => setEndDateIso(e.target.value)}
                      className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2 py-1 text-[var(--dd-text-primary)]"
                    />
                  </div>
                )}
              </div>

              {!temporalResult ? (
                <p className="py-6 font-mono text-[0.78rem] text-[var(--dd-text-muted)]">
                  No date or timestamp columns were detected in the active dataset.
                </p>
              ) : (
                <>
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-[0.75rem] dd-tabular">
                    <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
                      <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                        Parsed / In Range
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--dd-text-primary)]">
                        {formatCount(temporalResult.filteredCount)} / {formatCount(temporalResult.parsedCount)}
                      </dd>
                    </div>
                    <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
                      <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                        Span
                      </dt>
                      <dd className="mt-0.5 text-[0.72rem] text-[var(--dd-text-secondary)]">
                        {temporalResult.minDateIso ?? 'n/a'} → {temporalResult.maxDateIso ?? 'n/a'}
                      </dd>
                    </div>
                    <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
                      <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                        Peak Date
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--dd-accent-cyan)]">
                        {temporalResult.peakDateIso ?? 'N/A'}
                      </dd>
                    </div>
                    <div className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5">
                      <dt className="text-[0.62rem] text-[var(--dd-text-muted)] uppercase">
                        Peak Hour
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--dd-status-warning)]">
                        {temporalResult.peakHour !== null
                          ? `${String(temporalResult.peakHour).padStart(2, '0')}:00`
                          : 'Date-only'}
                      </dd>
                    </div>
                  </dl>

                  {temporalResult.hasTimeOfDay && (
                    <div className="space-y-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-3.5">
                      <div className="font-mono text-[0.64rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                        24-Hour Timestamp Concentration
                      </div>
                      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                        {temporalResult.hourBuckets.map((b) => (
                          <div
                            key={b.hour}
                            title={`${String(b.hour).padStart(2, '0')}:00 — ${b.count} records`}
                            className={cn(
                              'rounded-[2px] border p-1 text-center font-mono text-[0.62rem] dd-tabular',
                              b.isSpike
                                ? 'border-[var(--dd-status-anomaly-border)] bg-[var(--dd-status-anomaly-dim)] font-semibold text-[var(--dd-status-anomaly)]'
                                : b.count > 0
                                  ? 'border-[var(--dd-accent-cyan-border)]/50 bg-[var(--dd-accent-cyan-dim)]/40 text-[var(--dd-text-primary)]'
                                  : 'border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/50 text-[var(--dd-text-muted)]',
                            )}
                          >
                            <div>{String(b.hour).padStart(2, '0')}</div>
                            <div className="text-[0.58rem] opacity-85">{b.count}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {temporalResult.dayBuckets.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-mono text-[0.64rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                        Daily Distribution ({formatCount(temporalResult.dayBuckets.length)} distinct dates)
                      </div>
                      <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4 font-mono text-[0.7rem] dd-tabular">
                        {temporalResult.dayBuckets.map((d) => (
                          <div
                            key={d.dateIso}
                            className={cn(
                              'flex items-center justify-between rounded-[var(--dd-radius-xs)] border px-2.5 py-1.5',
                              d.isSpike
                                ? 'border-[var(--dd-status-warning-border)] bg-[var(--dd-status-warning-dim)] text-[var(--dd-text-primary)]'
                                : 'border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] text-[var(--dd-text-secondary)]',
                            )}
                          >
                            <span>{d.dateIso}</span>
                            <strong className="text-[var(--dd-text-primary)]">
                              {formatCount(d.count)}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 5. MISSINGNESS PATTERNS PANEL */}
          {activeModule === 'missingness' && (
            <div className="space-y-4" data-testid="stats-lab-missingness">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--dd-border-subtle)] pb-4">
                <div className="space-y-1">
                  <DossierLabel
                    code="MISSINGNESS"
                    label="Completeness & Co-Occurrence Audit"
                  />
                  <h3 className="text-[1.0625rem] font-semibold text-[var(--dd-text-primary)]">
                    Missingness &amp; Structural Gap Patterns
                  </h3>
                </div>

                <span className="font-mono text-[0.74rem] text-[var(--dd-accent-cyan)] dd-tabular">
                  {formatCount(missingResult.completeRowCount)} /{' '}
                  {formatCount(missingResult.totalRows)} complete rows (
                  {missingResult.overallCompletenessPercentage.toFixed(1)}%)
                </span>
              </div>

              {/* Per-column Completeness */}
              <div className="space-y-1.5">
                <div className="font-mono text-[0.64rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                  Column Completeness
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 font-mono text-[0.72rem] dd-tabular">
                  {missingResult.columns.map((c) => (
                    <div
                      key={c.columnId}
                      className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-[var(--dd-text-primary)]">
                          {c.name}
                        </span>
                        <span
                          className={cn(
                            c.missingCount > 0
                              ? 'text-[var(--dd-status-warning)]'
                              : 'text-[var(--dd-status-verified)]',
                          )}
                        >
                          {c.completenessPercentage.toFixed(1)}% ({formatCount(c.missingCount)} miss)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--dd-surface-elevated)]">
                        <div
                          className={cn(
                            'h-full',
                            c.missingCount > 0
                              ? 'bg-[var(--dd-status-warning)]'
                              : 'bg-[var(--dd-status-verified)]',
                          )}
                          style={{ width: `${c.completenessPercentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Co-Occurrence Patterns */}
              <div className="space-y-1.5">
                <div className="font-mono text-[0.64rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase">
                  Row Missingness Combinations ({formatCount(missingResult.patterns.length)})
                </div>
                {missingResult.patterns.length === 0 ? (
                  <p className="font-mono text-[0.75rem] text-[var(--dd-status-verified)]">
                    Zero missing-value combinations detected under the active policy.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)]">
                    <table className="w-full border-collapse text-left font-mono text-[0.73rem] dd-tabular">
                      <thead>
                        <tr className="border-b border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] text-[0.64rem] text-[var(--dd-text-muted)] uppercase">
                          <th className="px-3 py-2">Missing Fields Pattern</th>
                          <th className="px-3 py-2 text-right">Rows Affected</th>
                          <th className="px-3 py-2 text-right">Share</th>
                          <th className="px-3 py-2">Sample Rows</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--dd-border-subtle)]">
                        {missingResult.patterns.map((pat) => (
                          <tr key={pat.patternKey}>
                            <td className="px-3 py-1.5 text-[var(--dd-text-primary)]">
                              {pat.patternKey}
                            </td>
                            <td className="px-3 py-1.5 text-right text-[var(--dd-status-warning)]">
                              {formatCount(pat.rowCount)}
                            </td>
                            <td className="px-3 py-1.5 text-right text-[var(--dd-text-secondary)]">
                              {pat.percentageOfRows.toFixed(1)}%
                            </td>
                            <td className="px-3 py-1.5">
                              <div className="flex flex-wrap gap-1.5">
                                {pat.sampleRowNumbers.slice(0, 4).map((rn) => (
                                  <Link
                                    key={rn}
                                    to={`/explorer?row=${rn}`}
                                    className="rounded-[2px] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-1.5 py-0.5 text-[0.64rem] text-[var(--dd-accent-cyan)] hover:border-[var(--dd-accent-cyan)]"
                                  >
                                    #{rn}
                                  </Link>
                                ))}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-recessed)] p-3 text-[0.76rem] leading-relaxed text-[var(--dd-text-secondary)]">
                <AlertTriangle
                  className="mr-1.5 inline h-3.5 w-3.5 text-[var(--dd-status-warning)]"
                  aria-hidden="true"
                />
                {missingResult.methodologicalBoundary}
              </div>
            </div>
          )}
        </div>

        {/* Right Sticky Statistical Evidence & Case Integration Rail */}
        <aside
          aria-label="Statistical finding inspector"
          data-testid="statistics-evidence-inspector"
          className="dd-surface-elevated space-y-4 p-4"
        >
          <div className="space-y-1.5 border-b border-[var(--dd-border-subtle)] pb-3">
            <DossierLabel code="STAT EVIDENCE" label="Finding Provenance" />
            <h4 className="text-[0.95rem] font-semibold text-[var(--dd-text-primary)]">
              {evidenceSnapshot.title}
            </h4>
            <div className="flex items-center gap-1.5 font-mono text-[0.66rem] text-[var(--dd-text-muted)]">
              <Database className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{evidenceSnapshot.provenanceNote}</span>
            </div>
          </div>

          <dl className="space-y-2.5 font-mono text-[0.72rem]">
            <div>
              <dt className="text-[0.6rem] text-[var(--dd-text-muted)] uppercase">
                Method
              </dt>
              <dd className="mt-0.5 text-[var(--dd-text-primary)]">
                {evidenceSnapshot.method}
              </dd>
            </div>
            <div>
              <dt className="text-[0.6rem] text-[var(--dd-text-muted)] uppercase">
                Parameters
              </dt>
              <dd className="mt-0.5 text-[var(--dd-text-secondary)]">
                {evidenceSnapshot.paramsSummary}
              </dd>
            </div>
            <div>
              <dt className="text-[0.6rem] text-[var(--dd-text-muted)] uppercase">
                Measured Output
              </dt>
              <dd className="mt-0.5 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-bg-canvas)] p-2 text-[var(--dd-accent-cyan)] dd-tabular">
                {evidenceSnapshot.resultSummary}
              </dd>
            </div>
          </dl>

          {investigationCtx && (
            <div className="space-y-2 border-t border-[var(--dd-border-subtle)] pt-3">
              <label
                htmlFor="stats-pin-case-select"
                className="block font-mono text-[0.62rem] font-semibold tracking-[0.08em] text-[var(--dd-text-muted)] uppercase"
              >
                Save As Investigation Evidence
              </label>
              <select
                id="stats-pin-case-select"
                value={targetCaseId}
                onChange={(e) => setTargetCaseId(e.target.value)}
                className="w-full rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.72rem] text-[var(--dd-text-primary)]"
              >
                {activeCases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.title}
                  </option>
                ))}
                <option value="__new__">+ New Case from Lab Finding</option>
              </select>

              <button
                type="button"
                disabled={!evidenceSnapshot.canPin}
                onClick={handlePinStatisticToCase}
                data-testid="stats-pin-finding-btn"
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--dd-radius-xs)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3 py-2 font-mono text-[0.74rem] font-semibold text-[#0c0e12] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pin Finding to Case</span>
              </button>

              {pinConfirmation && (
                <div
                  data-testid="stats-pin-confirmation"
                  className="flex items-center justify-between gap-2 rounded-[var(--dd-radius-xs)] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] px-2.5 py-1.5 font-mono text-[0.68rem] text-[var(--dd-status-verified)]"
                >
                  <span className="inline-flex items-center gap-1">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    {pinConfirmation.text}
                  </span>
                  <Link
                    to={`/investigation?case=${encodeURIComponent(pinConfirmation.caseId)}`}
                    className="inline-flex items-center gap-0.5 underline"
                  >
                    Wall <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1.5 border-t border-[var(--dd-border-subtle)] pt-3 font-mono text-[0.7rem]">
            <Link
              to="/explorer"
              className="inline-flex items-center justify-between rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
            >
              <span>Inspect Records in Explorer</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              to="/visualizations"
              className="inline-flex items-center justify-between rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[var(--dd-text-secondary)] hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)]"
            >
              <span>Explore Charts in Studio</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>
    </section>
  );
}
