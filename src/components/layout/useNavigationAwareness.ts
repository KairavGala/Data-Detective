import type { RouteId } from '@/config/navigation';
import { useDataset } from '@/context/DatasetContext';
import { useOptionalInvestigation } from '@/context/InvestigationContext';
import { useOptionalReports } from '@/context/ReportContext';
import type { InvestigationCase } from '@/types';
import { formatCount } from '@/utils';

export interface NavigationAwareness {
  readonly hasDataset: boolean;
  readonly datasetFileName: string | null;
  readonly datasetFileType: string | null;
  readonly datasetDimensions: string | null;
  readonly qualityScore: number | null;
  readonly findingsCount: number | null;
  readonly anomalyFindingsCount: number | null;
  readonly activeCasesCount: number;
  readonly activeCases: readonly InvestigationCase[];
  readonly priorCasesCount: number;
  readonly sessionReportsCount: number;
}

export interface RouteNavIndicator {
  readonly display: string;
  readonly srLabel: string;
  readonly title: string;
  readonly tone: 'verified' | 'analytical' | 'warning' | 'muted';
}

/**
 * Aggregates real, strictly factual navigation awareness signals from existing
 * in-memory application contexts without duplicating state or fabricating counts.
 */
export function useNavigationAwareness(): NavigationAwareness {
  const { activeDataset, datasetProfile } = useDataset();
  const investigationCtx = useOptionalInvestigation();
  const reportsCtx = useOptionalReports();

  const hasDataset = Boolean(activeDataset);
  const datasetFileName = activeDataset?.fileName ?? null;
  const datasetFileType = activeDataset
    ? activeDataset.fileType.toUpperCase()
    : null;
  const datasetDimensions = activeDataset
    ? `${formatCount(activeDataset.rowCount)}×${formatCount(activeDataset.columnCount)}`
    : null;
  const qualityScore =
    hasDataset && datasetProfile ? datasetProfile.quality.overallScore : null;

  const investigationOverview =
    hasDataset && reportsCtx?.activeSources
      ? reportsCtx.activeSources.investigation.overview
      : null;

  const findingsCount = investigationOverview
    ? investigationOverview.totalFindings
    : null;

  const anomalyFindingsCount = investigationOverview
    ? investigationOverview.statisticalOutlierCount +
      investigationOverview.dataQualityIssueCount
    : null;

  const activeCases =
    hasDataset && investigationCtx
      ? [...investigationCtx.currentDatasetCases]
          .filter((c) => !c.archived)
          .sort((a, b) => b.updatedAt - a.updatedAt)
      : [];

  const activeCasesCount = activeCases.length;

  const priorCasesCount = investigationCtx
    ? investigationCtx.previousDatasetCases.length
    : 0;

  const sessionReportsCount = reportsCtx ? reportsCtx.allReports.length : 0;

  return {
    hasDataset,
    datasetFileName,
    datasetFileType,
    datasetDimensions,
    qualityScore,
    findingsCount,
    anomalyFindingsCount,
    activeCasesCount,
    activeCases,
    priorCasesCount,
    sessionReportsCount,
  };
}

/**
 * Returns a subtle, factual navigation indicator for a given route when
 * relevant live data exists, or null when no count/status applies.
 */
export function getRouteNavIndicator(
  routeId: RouteId,
  awareness: NavigationAwareness,
): RouteNavIndicator | null {
  if (routeId === 'overview' && awareness.hasDataset) {
    return {
      display: 'Active',
      srLabel: 'Dataset loaded',
      title: `Active dataset: ${awareness.datasetFileName ?? ''}`,
      tone: 'verified',
    };
  }

  if (routeId === 'investigation' && awareness.hasDataset) {
    const findings = awareness.findingsCount ?? 0;
    const cases = awareness.activeCasesCount;
    const hasAnomalies = (awareness.anomalyFindingsCount ?? 0) > 0;
    const findingTone: RouteNavIndicator['tone'] = hasAnomalies
      ? 'warning'
      : 'analytical';

    if (findings > 0 && cases > 0) {
      return {
        display: `${formatCount(findings)} · ${formatCount(cases)}`,
        srLabel: `${findings} active ${findings === 1 ? 'finding' : 'findings'}, ${cases} active ${cases === 1 ? 'case' : 'cases'}`,
        title: `${formatCount(findings)} active ${findings === 1 ? 'finding' : 'findings'} · ${formatCount(cases)} active ${cases === 1 ? 'case' : 'cases'}`,
        tone: findingTone,
      };
    }

    if (findings > 0) {
      return {
        display: formatCount(findings),
        srLabel: `${findings} active ${findings === 1 ? 'finding' : 'findings'}`,
        title: `${formatCount(findings)} active ${findings === 1 ? 'finding' : 'findings'}`,
        tone: findingTone,
      };
    }

    if (cases > 0) {
      return {
        display: formatCount(cases),
        srLabel: `${cases} active ${cases === 1 ? 'case' : 'cases'}`,
        title: `${formatCount(cases)} active ${cases === 1 ? 'case' : 'cases'}`,
        tone: 'verified',
      };
    }
  }

  if (routeId === 'cases' && awareness.activeCasesCount > 0) {
    const count = awareness.activeCasesCount;
    return {
      display: formatCount(count),
      srLabel: `${count} active ${count === 1 ? 'case' : 'cases'}`,
      title: `${formatCount(count)} active ${count === 1 ? 'case' : 'cases'}`,
      tone: 'analytical',
    };
  }

  if (routeId === 'reports' && awareness.sessionReportsCount > 0) {
    const count = awareness.sessionReportsCount;
    return {
      display: formatCount(count),
      srLabel: `${count} session ${count === 1 ? 'report' : 'reports'}`,
      title: `${formatCount(count)} session ${count === 1 ? 'report' : 'reports'}`,
      tone: 'muted',
    };
  }

  return null;
}
