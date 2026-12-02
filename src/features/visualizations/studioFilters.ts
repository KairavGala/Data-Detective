import {
  classifyMissingValue,
  classifyNumericValue,
  compileMissingPolicy,
} from '@/engine/profiling';
import { analyzeDatasetStatistics } from '@/engine/statistics';
import { prepareChartData } from '@/engine/visualization';
import type {
  ChartConfig,
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  ImportedDataset,
  MissingValuePolicy,
  PreparedBarChartData,
  PreparedBarDatum,
  PreparedChartData,
} from '@/types';
import { formatCellValue } from '@/utils/format';

export interface StudioCrossFilter {
  readonly sourceChartId: string;
  readonly kind: 'category' | 'numeric_range' | 'cell' | 'row';
  readonly columnId: string;
  readonly secondaryColumnId?: string;
  readonly label: string;
  readonly categoryValue?: string;
  readonly secondaryCategoryValue?: string;
  readonly min?: number;
  readonly max?: number;
  readonly maxInclusive?: boolean;
  readonly rowNumber?: number;
}

export interface StudioFilteredSlice {
  readonly dataset: ImportedDataset;
  readonly profile: DatasetProfileSummary;
  readonly stats: DatasetStatisticalSummary;
}

/**
 * Computes a derived row-filtered dataset + stats slice without mutating
 * the original imported dataset.
 */
export function filterStudioDataset(
  dataset: ImportedDataset,
  profile: DatasetProfileSummary,
  stats: DatasetStatisticalSummary,
  missingValuePolicy: MissingValuePolicy,
  crossFilter: StudioCrossFilter | null,
  localFilter?: { readonly columnId?: string; readonly value?: string },
): StudioFilteredSlice {
  const hasLocal =
    Boolean(localFilter?.columnId) &&
    Boolean(localFilter?.value && localFilter.value.trim().length > 0);

  if (!crossFilter && !hasLocal) {
    return { dataset, profile, stats };
  }

  const compiledMissing = compileMissingPolicy(missingValuePolicy);
  const colIndexById = new Map<string, number>();
  for (const col of dataset.columns) {
    colIndexById.set(col.id, col.index);
  }

  const cfColIdx = crossFilter ? colIndexById.get(crossFilter.columnId) : undefined;
  const cfSecColIdx =
    crossFilter?.secondaryColumnId !== undefined
      ? colIndexById.get(crossFilter.secondaryColumnId)
      : undefined;
  const localColIdx =
    hasLocal && localFilter?.columnId
      ? colIndexById.get(localFilter.columnId)
      : undefined;
  const localNeedle = localFilter?.value?.trim().toLowerCase() ?? '';

  const matchingRows: (readonly unknown[])[] = [];

  for (let r = 0; r < dataset.rows.length; r += 1) {
    const row = dataset.rows[r];
    if (!row) continue;

    if (hasLocal && localColIdx !== undefined) {
      const rawLocal = localColIdx < row.length ? row[localColIdx] : undefined;
      if (classifyMissingValue(rawLocal, compiledMissing).kind !== 'present') {
        continue;
      }
      if (!formatCellValue(rawLocal).toLowerCase().includes(localNeedle)) {
        continue;
      }
    }

    if (crossFilter) {
      if (crossFilter.kind === 'row' && crossFilter.rowNumber !== undefined) {
        if (r + 1 !== crossFilter.rowNumber) continue;
      } else if (cfColIdx !== undefined) {
        const raw = cfColIdx < row.length ? row[cfColIdx] : undefined;
        if (classifyMissingValue(raw, compiledMissing).kind !== 'present') {
          continue;
        }
        if (crossFilter.kind === 'category') {
          if (formatCellValue(raw).trim() !== crossFilter.categoryValue) continue;
        } else if (crossFilter.kind === 'cell') {
          if (formatCellValue(raw).trim() !== crossFilter.categoryValue) continue;
          if (cfSecColIdx !== undefined) {
            const raw2 = cfSecColIdx < row.length ? row[cfSecColIdx] : undefined;
            if (classifyMissingValue(raw2, compiledMissing).kind !== 'present') {
              continue;
            }
            if (formatCellValue(raw2).trim() !== crossFilter.secondaryCategoryValue) {
              continue;
            }
          }
        } else if (crossFilter.kind === 'numeric_range') {
          const num = classifyNumericValue(raw);
          if (!num.isValid || num.numericValue === undefined || !Number.isFinite(num.numericValue)) {
            continue;
          }
          const v = num.numericValue;
          if (crossFilter.min !== undefined && v < crossFilter.min) continue;
          if (crossFilter.max !== undefined) {
            const passMax = crossFilter.maxInclusive
              ? v <= crossFilter.max
              : v < crossFilter.max;
            if (!passMax) continue;
          }
        }
      }
    }

    matchingRows.push(row);
  }

  const nextDataset: ImportedDataset = {
    ...dataset,
    rowCount: matchingRows.length,
    rows: matchingRows,
  };
  const nextProfile: DatasetProfileSummary = {
    ...profile,
    rowCount: matchingRows.length,
    totalCells: matchingRows.length * dataset.columnCount,
  };
  const nextStats = analyzeDatasetStatistics(nextDataset, nextProfile);

  return {
    dataset: nextDataset,
    profile: nextProfile,
    stats: nextStats,
  };
}

/**
 * Prepares bar chart data supporting both frequency counts (default engine)
 * and metric aggregations (mean/sum of a numeric Y column grouped by category X).
 */
export function prepareStudioChartData(
  dataset: ImportedDataset,
  profile: DatasetProfileSummary,
  stats: DatasetStatisticalSummary,
  config: ChartConfig,
  missingValuePolicy: MissingValuePolicy,
): PreparedChartData {
  if (
    config.type !== 'bar' ||
    !config.aggregation ||
    config.aggregation === 'count' ||
    !config.yColumnId
  ) {
    return prepareChartData(dataset, profile, stats, config);
  }

  const xCol = dataset.columns.find((c) => c.id === config.xColumnId);
  const yCol = dataset.columns.find((c) => c.id === config.yColumnId);
  const yProf = profile.columns.find((c) => c.columnId === config.yColumnId);

  if (!xCol || !yCol || !yProf || yProf.detectedType !== 'numeric') {
    return prepareChartData(dataset, profile, stats, config);
  }

  const compiledMissing = compileMissingPolicy(missingValuePolicy);
  const buckets = new Map<string, { sum: number; count: number }>();
  let validCount = 0;
  let missingExcluded = 0;
  let invalidExcluded = 0;

  for (let r = 0; r < dataset.rows.length; r += 1) {
    const row = dataset.rows[r];
    if (!row) continue;
    const rawX = xCol.index < row.length ? row[xCol.index] : undefined;
    const rawY = yCol.index < row.length ? row[yCol.index] : undefined;

    if (
      classifyMissingValue(rawX, compiledMissing).kind !== 'present' ||
      classifyMissingValue(rawY, compiledMissing).kind !== 'present'
    ) {
      missingExcluded += 1;
      continue;
    }

    const numY = classifyNumericValue(rawY);
    if (!numY.isValid || numY.numericValue === undefined || !Number.isFinite(numY.numericValue)) {
      invalidExcluded += 1;
      continue;
    }

    const label = formatCellValue(rawX).trim();
    if (!label) {
      missingExcluded += 1;
      continue;
    }

    validCount += 1;
    let bucket = buckets.get(label);
    if (!bucket) {
      bucket = { sum: 0, count: 0 };
      buckets.set(label, bucket);
    }
    bucket.sum += numY.numericValue;
    bucket.count += 1;
  }

  if (validCount === 0) {
    return {
      type: 'bar',
      status: 'empty',
      emptyReason: `No paired valid "${xCol.name}" + numeric "${yCol.name}" records match the current filter.`,
      xColumnName: xCol.name,
      yColumnName: yCol.name,
      totalRows: dataset.rows.length,
      validCount: 0,
      missingExcluded,
      invalidExcluded,
      bars: [],
      distinctCount: 0,
      omittedCategoryCount: 0,
      omittedObservationCount: 0,
    };
  }

  const rawEntries: PreparedBarDatum[] = Array.from(buckets.entries()).map(
    ([label, agg]) => {
      const value =
        config.aggregation === 'mean'
          ? agg.sum / Math.max(1, agg.count)
          : agg.sum;
      return {
        label,
        count: Number(value.toFixed(2)),
        percentage: (agg.count / validCount) * 100,
      };
    },
  );

  rawEntries.sort((a, b) => {
    if (config.categorySort === 'freq_asc') return a.count - b.count;
    if (config.categorySort === 'label_asc') return a.label.localeCompare(b.label);
    if (config.categorySort === 'label_desc') return b.label.localeCompare(a.label);
    return b.count - a.count;
  });

  const cap = Math.max(1, config.maxCategories);
  const visibleBars = rawEntries.slice(0, cap);
  const omitted = rawEntries.slice(cap);

  const result: PreparedBarChartData = {
    type: 'bar',
    status: 'ready',
    xColumnName: xCol.name,
    yColumnName: yCol.name,
    totalRows: dataset.rows.length,
    validCount,
    missingExcluded,
    invalidExcluded,
    bars: visibleBars,
    distinctCount: rawEntries.length,
    omittedCategoryCount: omitted.length,
    omittedObservationCount: omitted.reduce((acc, o) => acc + o.count, 0),
  };

  return result;
}

export interface ContingencyHeatmapData {
  readonly xColumnName: string;
  readonly yColumnName: string;
  readonly xLabels: readonly string[];
  readonly yLabels: readonly string[];
  readonly matrix: readonly (readonly number[])[];
  readonly maxCellCount: number;
  readonly validCount: number;
  readonly missingExcluded: number;
}

export function prepareContingencyHeatmap(
  dataset: ImportedDataset,
  xColumnId: string,
  yColumnId: string,
  missingValuePolicy: MissingValuePolicy,
  maxCategories = 8,
): ContingencyHeatmapData | null {
  const xCol = dataset.columns.find((c) => c.id === xColumnId);
  const yCol = dataset.columns.find((c) => c.id === yColumnId);
  if (!xCol || !yCol) return null;

  const compiledMissing = compileMissingPolicy(missingValuePolicy);
  const xFreq = new Map<string, number>();
  const yFreq = new Map<string, number>();
  const pairFreq = new Map<string, number>();
  let validCount = 0;
  let missingExcluded = 0;

  for (let r = 0; r < dataset.rows.length; r += 1) {
    const row = dataset.rows[r];
    if (!row) continue;
    const rawX = xCol.index < row.length ? row[xCol.index] : undefined;
    const rawY = yCol.index < row.length ? row[yCol.index] : undefined;

    if (
      classifyMissingValue(rawX, compiledMissing).kind !== 'present' ||
      classifyMissingValue(rawY, compiledMissing).kind !== 'present'
    ) {
      missingExcluded += 1;
      continue;
    }

    const xv = formatCellValue(rawX).trim();
    const yv = formatCellValue(rawY).trim();
    if (!xv || !yv) {
      missingExcluded += 1;
      continue;
    }

    validCount += 1;
    xFreq.set(xv, (xFreq.get(xv) ?? 0) + 1);
    yFreq.set(yv, (yFreq.get(yv) ?? 0) + 1);
    const key = `${xv}\0${yv}`;
    pairFreq.set(key, (pairFreq.get(key) ?? 0) + 1);
  }

  const xLabels = Array.from(xFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxCategories)
    .map(([v]) => v);
  const yLabels = Array.from(yFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxCategories)
    .map(([v]) => v);

  let maxCellCount = 0;
  const matrix = yLabels.map((yv) =>
    xLabels.map((xv) => {
      const c = pairFreq.get(`${xv}\0${yv}`) ?? 0;
      if (c > maxCellCount) maxCellCount = c;
      return c;
    }),
  );

  return {
    xColumnName: xCol.name,
    yColumnName: yCol.name,
    xLabels,
    yLabels,
    matrix,
    maxCellCount,
    validCount,
    missingExcluded,
  };
}
