import {
  classifyDateValue,
  classifyMissingValue,
  classifyNumericValue,
  compileMissingPolicy,
  DEFAULT_MISSING_VALUE_POLICY,
} from '@/engine/profiling';
import type {
  DatasetProfileSummary,
  DatasetStatisticalSummary,
  ImportedDataset,
  MissingValuePolicy,
} from '@/types';
import { formatCellValue } from '@/utils/format';

/* ── Statistical Special Functions ───────────────────────────────────────── */

function logGamma(z: number): number {
  const coefficients = [
    76.18009172947146,
    -86.50532032941677,
    24.01409824083091,
    -1.231739572450155,
    0.1208650973866179e-2,
    -0.5395239384953e-5,
  ];
  let y = z;
  let tmp = z + 5.5;
  tmp -= (z + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < coefficients.length; j += 1) {
    y += 1;
    ser += coefficients[j]! / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / z);
}

function betacf(a: number, b: number, x: number): number {
  const MAX_IT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAX_IT; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) -
      logGamma(a) -
      logGamma(b) +
      a * Math.log(x) +
      b * Math.log(1 - x),
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/**
 * Exact survival function P(chi^2_8 >= x) for 8 degrees of freedom
 * using the closed-form Erlang(4) series:
 * e^(-x/2) * (1 + x/2 + x^2/8 + x^3/48).
 */
export function chiSquarePValueDf8(chiSquare: number): number {
  if (!Number.isFinite(chiSquare) || chiSquare <= 0) return 1;
  const u = chiSquare / 2;
  const poly = 1 + u + (u * u) / 2 + (u * u * u) / 6;
  const p = Math.exp(-u) * poly;
  return Math.min(1, Math.max(0, p));
}

/**
 * Two-tailed p-value for a Student t-statistic with df > 0.
 */
export function studentTTwoTailedPValue(tAbs: number, df: number): number | null {
  if (!Number.isFinite(tAbs) || !Number.isFinite(df) || df <= 0) return null;
  if (tAbs === 0) return 1;
  const x = df / (df + tAbs * tAbs);
  const p = regularizedIncompleteBeta(df / 2, 0.5, x);
  return Math.min(1, Math.max(0, p));
}

/* ── 1. Benford's Law First-Digit Analysis ──────────────────────────────── */

export const BENFORD_EXPECTED_PROBS: readonly number[] = [
  Math.log10(1 + 1 / 1),
  Math.log10(1 + 1 / 2),
  Math.log10(1 + 1 / 3),
  Math.log10(1 + 1 / 4),
  Math.log10(1 + 1 / 5),
  Math.log10(1 + 1 / 6),
  Math.log10(1 + 1 / 7),
  Math.log10(1 + 1 / 8),
  Math.log10(1 + 1 / 9),
] as const;

export type BenfordApplicabilityStatus =
  | 'suitable'
  | 'cautionary'
  | 'unsuitable';

export type BenfordConformityStatus =
  | 'conformant'
  | 'marginal_deviation'
  | 'significant_deviation'
  | 'unassessed';

export interface BenfordDigitResult {
  readonly digit: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  readonly expectedProb: number;
  readonly expectedPercentage: number;
  readonly expectedCount: number;
  readonly observedCount: number;
  readonly observedPercentage: number;
  readonly percentagePointDelta: number;
  readonly zScore: number;
  readonly isFlagged: boolean;
}

export interface BenfordAnalysisResult {
  readonly columnId: string;
  readonly columnName: string;
  readonly detectedType: string;
  readonly applicability: BenfordApplicabilityStatus;
  readonly applicabilityReasons: readonly string[];
  readonly conformity: BenfordConformityStatus;
  readonly sampleSize: number;
  readonly excludedNonPositiveCount: number;
  readonly excludedMissingCount: number;
  readonly excludedInvalidCount: number;
  readonly minPositive: number | null;
  readonly maxPositive: number | null;
  readonly ordersOfMagnitude: number;
  readonly chiSquare: number | null;
  readonly degreesOfFreedom: 8;
  readonly pValue: number | null;
  readonly cramersV: number | null;
  readonly meanAbsoluteDeviation: number | null;
  readonly digits: readonly BenfordDigitResult[];
  readonly flaggedDigits: readonly number[];
  readonly methodologicalDisclaimer: string;
}

const BENFORD_METHODOLOGICAL_DISCLAIMER =
  'Methodological boundary: Benford’s Law evaluates first-digit alignment with a scale-invariant logarithmic baseline across unconstrained positive magnitudes. Statistically significant departure reflects distributional divergence—often caused by minimum fees, fixed pricing tiers, artificial caps, or narrow ranges—and never constitutes proof of fraud or intent.';

export function extractLeadingBenfordDigit(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  const expStr = value.toExponential();
  const ch = expStr.charCodeAt(0) - 48;
  return ch >= 1 && ch <= 9 ? ch : null;
}

/**
 * Computes first-digit Benford's Law goodness-of-fit analysis on positive numeric values.
 */
export function analyzeBenfordFirstDigit(
  dataset: ImportedDataset,
  profile: DatasetProfileSummary,
  columnId: string,
  missingValuePolicy: MissingValuePolicy = DEFAULT_MISSING_VALUE_POLICY,
): BenfordAnalysisResult {
  const col = dataset.columns.find((c) => c.id === columnId);
  const colProfile = profile.columns.find((c) => c.columnId === columnId);
  const colName = col?.name ?? columnId;
  const detectedType = colProfile?.detectedType ?? 'unknown';

  const zeroDigits: BenfordDigitResult[] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(
    (d) => ({
      digit: d as BenfordDigitResult['digit'],
      expectedProb: BENFORD_EXPECTED_PROBS[d - 1]!,
      expectedPercentage: BENFORD_EXPECTED_PROBS[d - 1]! * 100,
      expectedCount: 0,
      observedCount: 0,
      observedPercentage: 0,
      percentagePointDelta: -(BENFORD_EXPECTED_PROBS[d - 1]! * 100),
      zScore: 0,
      isFlagged: false,
    }),
  );

  if (!col) {
    return {
      columnId,
      columnName: colName,
      detectedType,
      applicability: 'unsuitable',
      applicabilityReasons: ['Selected column does not exist in the active dataset.'],
      conformity: 'unassessed',
      sampleSize: 0,
      excludedNonPositiveCount: 0,
      excludedMissingCount: 0,
      excludedInvalidCount: 0,
      minPositive: null,
      maxPositive: null,
      ordersOfMagnitude: 0,
      chiSquare: null,
      degreesOfFreedom: 8,
      pValue: null,
      cramersV: null,
      meanAbsoluteDeviation: null,
      digits: zeroDigits,
      flaggedDigits: [],
      methodologicalDisclaimer: BENFORD_METHODOLOGICAL_DISCLAIMER,
    };
  }

  if (detectedType !== 'numeric') {
    return {
      columnId,
      columnName: colName,
      detectedType,
      applicability: 'unsuitable',
      applicabilityReasons: [
        `Column "${colName}" is classified as ${detectedType} (not continuous numeric measurements). Identifiers, dates, booleans, and categorical labels are inappropriate targets for Benford’s Law.`,
      ],
      conformity: 'unassessed',
      sampleSize: 0,
      excludedNonPositiveCount: 0,
      excludedMissingCount: 0,
      excludedInvalidCount: 0,
      minPositive: null,
      maxPositive: null,
      ordersOfMagnitude: 0,
      chiSquare: null,
      degreesOfFreedom: 8,
      pValue: null,
      cramersV: null,
      meanAbsoluteDeviation: null,
      digits: zeroDigits,
      flaggedDigits: [],
      methodologicalDisclaimer: BENFORD_METHODOLOGICAL_DISCLAIMER,
    };
  }

  const compiledMissing = compileMissingPolicy(missingValuePolicy);
  const counts = new Int32Array(9);
  let sampleSize = 0;
  let excludedNonPositiveCount = 0;
  let excludedMissingCount = 0;
  let excludedInvalidCount = 0;
  let minPos: number | null = null;
  let maxPos: number | null = null;

  for (let r = 0; r < dataset.rows.length; r += 1) {
    const row = dataset.rows[r];
    const raw =
      row !== undefined && col.index < row.length ? row[col.index] : undefined;
    if (classifyMissingValue(raw, compiledMissing).kind !== 'present') {
      excludedMissingCount += 1;
      continue;
    }
    const num = classifyNumericValue(raw);
    if (
      !num.isValid ||
      num.numericValue === undefined ||
      !Number.isFinite(num.numericValue)
    ) {
      excludedInvalidCount += 1;
      continue;
    }
    const v = num.numericValue;
    if (v <= 0) {
      excludedNonPositiveCount += 1;
      continue;
    }
    const digit = extractLeadingBenfordDigit(v);
    if (digit === null) continue;
    counts[digit - 1]! += 1;
    sampleSize += 1;
    if (minPos === null || v < minPos) minPos = v;
    if (maxPos === null || v > maxPos) maxPos = v;
  }

  const ordersOfMagnitude =
    minPos !== null && maxPos !== null && minPos > 0 && maxPos >= minPos
      ? Math.log10(maxPos / minPos)
      : 0;

  const reasons: string[] = [];
  let applicability: BenfordApplicabilityStatus = 'suitable';

  if (sampleSize < 30) {
    applicability = 'unsuitable';
    reasons.push(
      `Only ${sampleSize} positive numeric observations found; minimum n >= 30 (ideally n >= 110 so expected digit-9 count >= 5) is required for reliable Chi-square testing.`,
    );
  } else if (sampleSize < 110) {
    applicability = 'cautionary';
    reasons.push(
      `Sample size n = ${sampleSize} yields expected counts < 5 for higher digits (minimum recommended n >= 110). Interpret p-value cautiously.`,
    );
  }

  if (ordersOfMagnitude < 1) {
    applicability = 'unsuitable';
    reasons.push(
      `Values span less than one order of magnitude (${ordersOfMagnitude.toFixed(2)} decades). Benford’s Law requires multi-scale magnitudes.`,
    );
  } else if (ordersOfMagnitude < 2 && applicability === 'suitable') {
    applicability = 'cautionary';
    reasons.push(
      `Magnitude span is modest (${ordersOfMagnitude.toFixed(2)} decades); stronger Benford convergence typically requires >= 2 orders of magnitude.`,
    );
  }

  if (colProfile && colProfile.uniqueCount < 10 && applicability !== 'unsuitable') {
    applicability = 'cautionary';
    reasons.push(
      `Column has only ${colProfile.uniqueCount} distinct values, suggesting discrete fee schedules or fixed prices rather than continuous natural growth.`,
    );
  }

  if (reasons.length === 0) {
    reasons.push(
      `Suitable: n = ${sampleSize} positive observations spanning ${ordersOfMagnitude.toFixed(2)} orders of magnitude (all expected cell counts >= ${(sampleSize * BENFORD_EXPECTED_PROBS[8]!).toFixed(1)}).`,
    );
  }

  if (sampleSize === 0) {
    return {
      columnId,
      columnName: colName,
      detectedType,
      applicability: 'unsuitable',
      applicabilityReasons: reasons,
      conformity: 'unassessed',
      sampleSize: 0,
      excludedNonPositiveCount,
      excludedMissingCount,
      excludedInvalidCount,
      minPositive: null,
      maxPositive: null,
      ordersOfMagnitude: 0,
      chiSquare: null,
      degreesOfFreedom: 8,
      pValue: null,
      cramersV: null,
      meanAbsoluteDeviation: null,
      digits: zeroDigits,
      flaggedDigits: [],
      methodologicalDisclaimer: BENFORD_METHODOLOGICAL_DISCLAIMER,
    };
  }

  let chiSquare = 0;
  let absDevSum = 0;
  const digits: BenfordDigitResult[] = [];
  const flaggedDigits: number[] = [];

  for (let i = 0; i < 9; i += 1) {
    const digit = (i + 1) as BenfordDigitResult['digit'];
    const pExp = BENFORD_EXPECTED_PROBS[i]!;
    const expectedCount = sampleSize * pExp;
    const observedCount = counts[i]!;
    const obsProp = observedCount / sampleSize;
    chiSquare += ((observedCount - expectedCount) ** 2) / expectedCount;
    absDevSum += Math.abs(obsProp - pExp);

    const se = Math.sqrt((pExp * (1 - pExp)) / sampleSize);
    const zScore = se > 0 ? (obsProp - pExp) / se : 0;
    const isFlagged = Math.abs(zScore) >= 2.58;
    if (isFlagged) flaggedDigits.push(digit);

    digits.push({
      digit,
      expectedProb: pExp,
      expectedPercentage: pExp * 100,
      expectedCount,
      observedCount,
      observedPercentage: obsProp * 100,
      percentagePointDelta: (obsProp - pExp) * 100,
      zScore,
      isFlagged,
    });
  }

  const pValue = chiSquarePValueDf8(chiSquare);
  const cramersV = Math.sqrt(chiSquare / (8 * sampleSize));
  const mad = absDevSum / 9;

  let conformity: BenfordConformityStatus = 'conformant';
  if (applicability === 'unsuitable') {
    conformity = 'unassessed';
  } else if (pValue < 0.01 && mad > 0.015) {
    conformity = 'significant_deviation';
  } else if (pValue < 0.05 || mad > 0.015) {
    conformity = 'marginal_deviation';
  }

  return {
    columnId,
    columnName: colName,
    detectedType,
    applicability,
    applicabilityReasons: reasons,
    conformity,
    sampleSize,
    excludedNonPositiveCount,
    excludedMissingCount,
    excludedInvalidCount,
    minPositive: minPos,
    maxPositive: maxPos,
    ordersOfMagnitude,
    chiSquare,
    degreesOfFreedom: 8,
    pValue,
    cramersV,
    meanAbsoluteDeviation: mad,
    digits,
    flaggedDigits,
    methodologicalDisclaimer: BENFORD_METHODOLOGICAL_DISCLAIMER,
  };
}

/* ── 2. Correlation Analysis (Pearson & Tie-Corrected Spearman) ──────────── */

export interface CorrelationPairResult {
  readonly colAId: string;
  readonly colAName: string;
  readonly colBId: string;
  readonly colBName: string;
  readonly pairCount: number;
  readonly excludedPairCount: number;
  readonly pearsonR: number | null;
  readonly pearsonPValue: number | null;
  readonly spearmanRho: number | null;
  readonly spearmanPValue: number | null;
  readonly note?: string;
}

export interface CorrelationMatrixResult {
  readonly columns: readonly {
    readonly columnId: string;
    readonly name: string;
  }[];
  readonly pairs: readonly CorrelationPairResult[];
  readonly truncatedColumnsCount: number;
  readonly missingHandlingNote: string;
  readonly interpretationNote: string;
}

function pearsonAndPValue(
  xs: readonly number[],
  ys: readonly number[],
): { readonly r: number | null; readonly pValue: number | null; readonly note?: string } {
  const n = xs.length;
  if (n < 4) {
    return { r: null, pValue: null, note: `Insufficient complete pairs (n=${n}; min 4 required).` };
  }

  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < n; i += 1) {
    meanX += xs[i]!;
    meanY += ys[i]!;
  }
  meanX /= n;
  meanY /= n;

  let sumDx2 = 0;
  let sumDy2 = 0;
  let sumDxDy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i]! - meanX;
    const dy = ys[i]! - meanY;
    sumDx2 += dx * dx;
    sumDy2 += dy * dy;
    sumDxDy += dx * dy;
  }

  const denom = Math.sqrt(sumDx2 * sumDy2);
  if (!Number.isFinite(denom) || denom <= 0) {
    return {
      r: null,
      pValue: null,
      note: 'Zero variance across complete pairs (constant column subset).',
    };
  }

  const rawR = sumDxDy / denom;
  const r = Math.min(1, Math.max(-1, rawR));
  if (Math.abs(r) >= 1 - 1e-12) {
    return { r: r > 0 ? 1 : -1, pValue: 0 };
  }

  const tStat = Math.abs(r) * Math.sqrt((n - 2) / (1 - r * r));
  const pValue = studentTTwoTailedPValue(tStat, n - 2);
  return { r, pValue };
}

function toAverageRanks(values: readonly number[]): number[] {
  const indexed = values.map((v, idx) => ({ v, idx }));
  indexed.sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i + 1;
    while (j < indexed.length && indexed[j]!.v === indexed[i]!.v) {
      j += 1;
    }
    // Average 1-based rank across tied group [i..j-1]
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k += 1) {
      ranks[indexed[k]!.idx] = avgRank;
    }
    i = j;
  }
  return ranks;
}

export function computeCorrelationMatrix(
  dataset: ImportedDataset,
  profile: DatasetProfileSummary,
  missingValuePolicy: MissingValuePolicy = DEFAULT_MISSING_VALUE_POLICY,
  maxColumns = 12,
): CorrelationMatrixResult {
  const numericCols = profile.columns.filter((c) => c.detectedType === 'numeric');
  const truncatedColumnsCount = Math.max(0, numericCols.length - maxColumns);
  const targetCols = numericCols.slice(0, maxColumns);

  const compiledMissing = compileMissingPolicy(missingValuePolicy);
  const rowCount = dataset.rows.length;

  // Pre-extract numeric vectors with NaN marking missing/invalid observations
  const vectors = targetCols.map((colProf) => {
    const colIdx = colProf.index;
    const arr = new Float64Array(rowCount);
    for (let r = 0; r < rowCount; r += 1) {
      const row = dataset.rows[r];
      const raw = row !== undefined && colIdx < row.length ? row[colIdx] : undefined;
      if (classifyMissingValue(raw, compiledMissing).kind !== 'present') {
        arr[r] = Number.NaN;
        continue;
      }
      const num = classifyNumericValue(raw);
      arr[r] =
        num.isValid && num.numericValue !== undefined && Number.isFinite(num.numericValue)
          ? num.numericValue
          : Number.NaN;
    }
    return arr;
  });

  const pairs: CorrelationPairResult[] = [];
  for (let i = 0; i < targetCols.length; i += 1) {
    for (let j = i + 1; j < targetCols.length; j += 1) {
      const colA = targetCols[i]!;
      const colB = targetCols[j]!;
      const vecA = vectors[i]!;
      const vecB = vectors[j]!;

      const xs: number[] = [];
      const ys: number[] = [];
      for (let r = 0; r < rowCount; r += 1) {
        const a = vecA[r]!;
        const b = vecB[r]!;
        if (Number.isFinite(a) && Number.isFinite(b)) {
          xs.push(a);
          ys.push(b);
        }
      }

      const excludedPairCount = rowCount - xs.length;
      const pearson = pearsonAndPValue(xs, ys);
      const spearman =
        xs.length >= 4
          ? pearsonAndPValue(toAverageRanks(xs), toAverageRanks(ys))
          : { r: null, pValue: null, note: pearson.note };

      pairs.push({
        colAId: colA.columnId,
        colAName: colA.name,
        colBId: colB.columnId,
        colBName: colB.name,
        pairCount: xs.length,
        excludedPairCount,
        pearsonR: pearson.r,
        pearsonPValue: pearson.pValue,
        spearmanRho: spearman.r,
        spearmanPValue: spearman.pValue,
        ...(pearson.note || spearman.note
          ? { note: pearson.note ?? spearman.note }
          : {}),
      });
    }
  }

  return {
    columns: targetCols.map((c) => ({ columnId: c.columnId, name: c.name })),
    pairs,
    truncatedColumnsCount,
    missingHandlingNote:
      'Pairwise complete-case exclusion: each column pair excludes rows where either field is missing or non-numeric under active policy.',
    interpretationNote:
      'Pearson r measures linear association (sensitive to extreme outliers); Spearman ρ measures monotonic rank association. Neither establishes causal direction or intent.',
  };
}

/* ── 3. Distribution & Outlier Diagnostics ─────────────────────────────── */

export interface OutlierRecordDetail {
  readonly rowNumber: number;
  readonly rowIndex: number;
  readonly rawValue: string;
  readonly numericValue: number;
  readonly direction: 'high' | 'low';
  readonly iqrFlag: boolean;
  readonly zScore: number | null;
  readonly zFlag: boolean;
}

export interface ColumnOutlierAnalysisResult {
  readonly columnId: string;
  readonly columnName: string;
  readonly validCount: number;
  readonly iqrMultiplier: number;
  readonly zThreshold: number;
  readonly lowerFence: number | null;
  readonly upperFence: number | null;
  readonly skewness: number | null;
  readonly iqrOutlierCount: number;
  readonly zOutlierCount: number;
  readonly records: readonly OutlierRecordDetail[];
}

export function analyzeOutliersForColumn(
  dataset: ImportedDataset,
  stats: DatasetStatisticalSummary,
  columnId: string,
  options: { readonly iqrMultiplier?: number; readonly zThreshold?: number; readonly maxRecords?: number } = {},
  missingValuePolicy: MissingValuePolicy = DEFAULT_MISSING_VALUE_POLICY,
): ColumnOutlierAnalysisResult | null {
  const numStat = stats.numericColumns.find((c) => c.columnId === columnId);
  if (!numStat) return null;

  const iqrMult =
    options.iqrMultiplier && options.iqrMultiplier > 0 ? options.iqrMultiplier : 1.5;
  const zThresh =
    options.zThreshold && options.zThreshold > 0 ? options.zThreshold : 3.0;
  const maxRecords = options.maxRecords ?? 40;

  if (!numStat.hasValidData || numStat.validCount === 0) {
    return {
      columnId,
      columnName: numStat.name,
      validCount: 0,
      iqrMultiplier: iqrMult,
      zThreshold: zThresh,
      lowerFence: null,
      upperFence: null,
      skewness: null,
      iqrOutlierCount: 0,
      zOutlierCount: 0,
      records: [],
    };
  }

  const checkIqr =
    numStat.validCount >= 4 &&
    numStat.q1 !== null &&
    numStat.q3 !== null &&
    numStat.iqr !== null &&
    numStat.iqr > 0;
  const lowerFence = checkIqr ? numStat.q1! - iqrMult * numStat.iqr! : null;
  const upperFence = checkIqr ? numStat.q3! + iqrMult * numStat.iqr! : null;

  const checkZ =
    numStat.validCount >= 5 &&
    numStat.mean !== null &&
    numStat.sampleStdDev !== null &&
    numStat.sampleStdDev > 0;

  const compiledMissing = compileMissingPolicy(missingValuePolicy);
  const colIdx = numStat.index;
  let iqrOutlierCount = 0;
  let zOutlierCount = 0;
  let m3Sum = 0;
  const records: OutlierRecordDetail[] = [];

  for (let r = 0; r < dataset.rows.length; r += 1) {
    const row = dataset.rows[r];
    const raw = row !== undefined && colIdx < row.length ? row[colIdx] : undefined;
    if (classifyMissingValue(raw, compiledMissing).kind !== 'present') continue;
    const num = classifyNumericValue(raw);
    if (!num.isValid || num.numericValue === undefined || !Number.isFinite(num.numericValue)) {
      continue;
    }
    const v = num.numericValue;
    if (numStat.mean !== null) {
      m3Sum += (v - numStat.mean) ** 3;
    }

    const iqrFlag =
      checkIqr && lowerFence !== null && upperFence !== null
        ? v < lowerFence || v > upperFence
        : false;
    const zScore =
      checkZ && numStat.mean !== null && numStat.sampleStdDev !== null
        ? (v - numStat.mean) / numStat.sampleStdDev
        : null;
    const zFlag = zScore !== null ? Math.abs(zScore) > zThresh : false;

    if (iqrFlag) iqrOutlierCount += 1;
    if (zFlag) zOutlierCount += 1;

    if (iqrFlag || zFlag) {
      records.push({
        rowNumber: r + 1,
        rowIndex: r,
        rawValue: formatCellValue(raw),
        numericValue: v,
        direction:
          numStat.median !== null && v < numStat.median ? 'low' : 'high',
        iqrFlag,
        zScore,
        zFlag,
      });
    }
  }

  let skewness: number | null = null;
  if (
    numStat.validCount >= 8 &&
    numStat.sampleStdDev !== null &&
    numStat.sampleStdDev > 0
  ) {
    const n = numStat.validCount;
    const s3 = numStat.sampleStdDev ** 3;
    skewness = (n / ((n - 1) * (n - 2))) * (m3Sum / s3);
  }

  records.sort((a, b) => {
    const scoreA = Math.abs(a.zScore ?? 0);
    const scoreB = Math.abs(b.zScore ?? 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return Math.abs(b.numericValue) - Math.abs(a.numericValue);
  });

  return {
    columnId,
    columnName: numStat.name,
    validCount: numStat.validCount,
    iqrMultiplier: iqrMult,
    zThreshold: zThresh,
    lowerFence,
    upperFence,
    skewness,
    iqrOutlierCount,
    zOutlierCount,
    records: records.slice(0, maxRecords),
  };
}

/* ── 4. Temporal Analysis ──────────────────────────────────────────────── */

export interface TemporalHourBucket {
  readonly hour: number;
  readonly count: number;
  readonly isSpike: boolean;
}

export interface TemporalDayBucket {
  readonly dateIso: string;
  readonly count: number;
  readonly isSpike: boolean;
}

export interface TemporalRecordSample {
  readonly rowNumber: number;
  readonly rowIndex: number;
  readonly timestampText: string;
  readonly dateIso: string;
  readonly hour: number | null;
  readonly reason: string;
}

export interface TemporalAnalysisResult {
  readonly columnId: string;
  readonly columnName: string;
  readonly parsedCount: number;
  readonly filteredCount: number;
  readonly missingCount: number;
  readonly invalidCount: number;
  readonly minDateIso: string | null;
  readonly maxDateIso: string | null;
  readonly hasTimeOfDay: boolean;
  readonly hourBuckets: readonly TemporalHourBucket[];
  readonly dayBuckets: readonly TemporalDayBucket[];
  readonly peakHour: number | null;
  readonly peakDateIso: string | null;
  readonly unusualRecords: readonly TemporalRecordSample[];
}

function parseTimestampComponents(raw: unknown): {
  readonly ms: number;
  readonly dateIso: string;
  readonly hour: number | null;
} | null {
  if (raw instanceof Date) {
    const ms = raw.getTime();
    if (!Number.isFinite(ms)) return null;
    const iso = raw.toISOString();
    return { ms, dateIso: iso.slice(0, 10), hour: raw.getUTCHours() };
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const classification = classifyDateValue(trimmed);
  if (classification.status === 'invalid' || classification.status === 'not_date') {
    return null;
  }

  const timeMatch = /(?:T|\s)(\d{1,2}):(\d{2})/.exec(trimmed);
  const hour = timeMatch ? Number.parseInt(timeMatch[1]!, 10) : null;

  // Prefer explicit ISO date prefix when present
  const isoPrefix = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(trimmed);
  if (isoPrefix) {
    const y = isoPrefix[1]!;
    const m = isoPrefix[2]!.padStart(2, '0');
    const d = isoPrefix[3]!.padStart(2, '0');
    const dateIso = `${y}-${m}-${d}`;
    const parsedMs = Date.parse(trimmed.includes('T') || timeMatch ? trimmed : `${dateIso}T00:00:00Z`);
    if (Number.isFinite(parsedMs)) {
      return { ms: parsedMs, dateIso, hour: hour !== null && hour >= 0 && hour <= 23 ? hour : null };
    }
  }

  const fallbackMs = Date.parse(trimmed);
  if (!Number.isFinite(fallbackMs)) return null;
  const d = new Date(fallbackMs);
  return {
    ms: fallbackMs,
    dateIso: d.toISOString().slice(0, 10),
    hour: hour !== null && hour >= 0 && hour <= 23 ? hour : null,
  };
}

export function analyzeTemporalColumn(
  dataset: ImportedDataset,
  profile: DatasetProfileSummary,
  columnId: string,
  range: { readonly startDateIso?: string; readonly endDateIso?: string } = {},
  missingValuePolicy: MissingValuePolicy = DEFAULT_MISSING_VALUE_POLICY,
): TemporalAnalysisResult | null {
  const col = dataset.columns.find((c) => c.id === columnId);
  const colProfile = profile.columns.find((c) => c.columnId === columnId);
  if (!col || !colProfile || colProfile.detectedType !== 'date') return null;

  const compiledMissing = compileMissingPolicy(missingValuePolicy);
  const colIdx = col.index;

  let parsedCount = 0;
  let filteredCount = 0;
  let missingCount = 0;
  let invalidCount = 0;
  let minDateIso: string | null = null;
  let maxDateIso: string | null = null;
  let hasTimeOfDay = false;

  const hourCounts = new Int32Array(24);
  const dayCounts = new Map<string, number>();
  const parsedEntries: {
    readonly rowNumber: number;
    readonly rowIndex: number;
    readonly timestampText: string;
    readonly dateIso: string;
    readonly hour: number | null;
  }[] = [];

  for (let r = 0; r < dataset.rows.length; r += 1) {
    const row = dataset.rows[r];
    const raw = row !== undefined && colIdx < row.length ? row[colIdx] : undefined;
    if (classifyMissingValue(raw, compiledMissing).kind !== 'present') {
      missingCount += 1;
      continue;
    }
    const parsed = parseTimestampComponents(raw);
    if (!parsed) {
      invalidCount += 1;
      continue;
    }
    parsedCount += 1;
    if (minDateIso === null || parsed.dateIso < minDateIso) minDateIso = parsed.dateIso;
    if (maxDateIso === null || parsed.dateIso > maxDateIso) maxDateIso = parsed.dateIso;

    if (range.startDateIso && parsed.dateIso < range.startDateIso) continue;
    if (range.endDateIso && parsed.dateIso > range.endDateIso) continue;

    filteredCount += 1;
    if (parsed.hour !== null) {
      hasTimeOfDay = true;
      hourCounts[parsed.hour]! += 1;
    }
    dayCounts.set(parsed.dateIso, (dayCounts.get(parsed.dateIso) ?? 0) + 1);
    parsedEntries.push({
      rowNumber: r + 1,
      rowIndex: r,
      timestampText: formatCellValue(raw),
      dateIso: parsed.dateIso,
      hour: parsed.hour,
    });
  }

  const activeHours = Array.from(hourCounts).filter((c) => c > 0);
  const avgHourCount = activeHours.length > 0 ? filteredCount / activeHours.length : 0;
  let peakHour: number | null = null;
  let peakHourCount = 0;
  const hourBuckets: TemporalHourBucket[] = [];
  for (let h = 0; h < 24; h += 1) {
    const count = hourCounts[h]!;
    if (count > peakHourCount) {
      peakHourCount = count;
      peakHour = h;
    }
    const isSpike = hasTimeOfDay && filteredCount >= 8 && count >= Math.max(3, avgHourCount * 1.8);
    hourBuckets.push({ hour: h, count, isSpike });
  }

  const sortedDays = Array.from(dayCounts.keys()).sort();
  const avgDayCount = sortedDays.length > 0 ? filteredCount / sortedDays.length : 0;
  let peakDateIso: string | null = null;
  let peakDayCount = 0;
  const dayBuckets: TemporalDayBucket[] = sortedDays.map((dateIso) => {
    const count = dayCounts.get(dateIso)!;
    if (count > peakDayCount) {
      peakDayCount = count;
      peakDateIso = dateIso;
    }
    const isSpike = sortedDays.length >= 3 && count >= Math.max(3, avgDayCount * 1.8);
    return { dateIso, count, isSpike };
  });

  const spikeHours = new Set(hourBuckets.filter((b) => b.isSpike).map((b) => b.hour));
  const spikeDays = new Set(dayBuckets.filter((b) => b.isSpike).map((b) => b.dateIso));
  const unusualRecords: TemporalRecordSample[] = [];
  for (const entry of parsedEntries) {
    if (unusualRecords.length >= 25) break;
    if (entry.hour !== null && spikeHours.has(entry.hour)) {
      unusualRecords.push({
        ...entry,
        reason: `Falls in peak concentration hour ${String(entry.hour).padStart(2, '0')}:00 (${hourCounts[entry.hour]} records).`,
      });
    } else if (spikeDays.has(entry.dateIso)) {
      unusualRecords.push({
        ...entry,
        reason: `Falls on high-volume date ${entry.dateIso} (${dayCounts.get(entry.dateIso)} records).`,
      });
    }
  }

  return {
    columnId,
    columnName: col.name,
    parsedCount,
    filteredCount,
    missingCount,
    invalidCount,
    minDateIso,
    maxDateIso,
    hasTimeOfDay,
    hourBuckets,
    dayBuckets,
    peakHour: hasTimeOfDay ? peakHour : null,
    peakDateIso,
    unusualRecords,
  };
}

/* ── 5. Missingness & Completeness Patterns ────────────────────────────── */

export interface MissingnessPatternRow {
  readonly patternKey: string;
  readonly missingColumnNames: readonly string[];
  readonly missingColumnCount: number;
  readonly rowCount: number;
  readonly percentageOfRows: number;
  readonly sampleRowNumbers: readonly number[];
}

export interface MissingnessColumnSummary {
  readonly columnId: string;
  readonly name: string;
  readonly detectedType: string;
  readonly completenessPercentage: number;
  readonly missingCount: number;
  readonly structuralMissingCount: number;
  readonly markerMissingCount: number;
}

export interface DatasetMissingnessAnalysis {
  readonly totalRows: number;
  readonly completeRowCount: number;
  readonly incompleteRowCount: number;
  readonly overallCompletenessPercentage: number;
  readonly columns: readonly MissingnessColumnSummary[];
  readonly patterns: readonly MissingnessPatternRow[];
  readonly methodologicalBoundary: string;
}

const MISSINGNESS_METHODOLOGICAL_BOUNDARY =
  'Observed missingness patterns summarize recorded omissions and structural gaps only. Classifying data as MCAR, MAR, or MNAR requires domain knowledge of unrecorded collection processes and formal statistical tests that cannot be concluded from observed cell counts alone.';

export function analyzeDatasetMissingness(
  dataset: ImportedDataset,
  profile: DatasetProfileSummary,
  missingValuePolicy: MissingValuePolicy = DEFAULT_MISSING_VALUE_POLICY,
): DatasetMissingnessAnalysis {
  const compiledMissing = compileMissingPolicy(missingValuePolicy);
  const rowCount = dataset.rows.length;
  const colCount = profile.columns.length;

  const patternMap = new Map<
    string,
    { names: readonly string[]; count: number; samples: number[] }
  >();
  let completeRowCount = 0;

  if (rowCount > 0 && colCount > 0) {
    for (let r = 0; r < rowCount; r += 1) {
      const row = dataset.rows[r];
      const missingNames: string[] = [];
      for (let c = 0; c < colCount; c += 1) {
        const colProf = profile.columns[c]!;
        const raw =
          row !== undefined && colProf.index < row.length
            ? row[colProf.index]
            : undefined;
        if (classifyMissingValue(raw, compiledMissing).kind !== 'present') {
          missingNames.push(colProf.name);
        }
      }
      if (missingNames.length === 0) {
        completeRowCount += 1;
      } else {
        const key = missingNames.join(' + ');
        let entry = patternMap.get(key);
        if (!entry) {
          entry = { names: missingNames, count: 0, samples: [] };
          patternMap.set(key, entry);
        }
        entry.count += 1;
        if (entry.samples.length < 8) {
          entry.samples.push(r + 1);
        }
      }
    }
  }

  const patterns: MissingnessPatternRow[] = Array.from(patternMap.entries())
    .map(([patternKey, entry]) => ({
      patternKey,
      missingColumnNames: entry.names,
      missingColumnCount: entry.names.length,
      rowCount: entry.count,
      percentageOfRows: rowCount > 0 ? (entry.count / rowCount) * 100 : 0,
      sampleRowNumbers: entry.samples,
    }))
    .sort((a, b) => b.rowCount - a.rowCount)
    .slice(0, 12);

  const columns: MissingnessColumnSummary[] = profile.columns
    .map((c) => ({
      columnId: c.columnId,
      name: c.name,
      detectedType: c.detectedType,
      completenessPercentage: Math.max(0, 100 - c.missingPercentage),
      missingCount: c.missingCount,
      structuralMissingCount: c.structuralMissingCount,
      markerMissingCount: c.markerMissingCount,
    }))
    .sort((a, b) => b.missingCount - a.missingCount);

  return {
    totalRows: rowCount,
    completeRowCount,
    incompleteRowCount: rowCount - completeRowCount,
    overallCompletenessPercentage: Math.max(
      0,
      100 - profile.overallMissingPercentage,
    ),
    columns,
    patterns,
    methodologicalBoundary: MISSINGNESS_METHODOLOGICAL_BOUNDARY,
  };
}
