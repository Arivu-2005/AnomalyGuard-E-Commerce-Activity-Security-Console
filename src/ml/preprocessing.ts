import {
  FEATURE_KEYS,
  FeatureVector,
  PreprocessingSummary,
  RawSessionInput,
  SessionRecord,
} from '../types';

/**
 * Computes the median of a non-empty numeric array.
 */
function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Executes the 3-step preprocessing pipeline on raw session data:
 *   1. Remove duplicate records
 *   2. Fill missing numeric values with the column median
 *   3. Standardize all 14 features via Z-score (x - mean) / std
 */
export function preprocessDataset(rawRows: RawSessionInput[]): {
  records: SessionRecord[];
  standardizedMatrix: number[][];
  summary: PreprocessingSummary;
} {
  const originalCount = rawRows.length;

  // Step 1: Remove exact duplicate records
  const seenKeys = new Set<string>();
  const deduped: RawSessionInput[] = [];
  let duplicatesRemoved = 0;

  for (const row of rawRows) {
    const featureSig = FEATURE_KEYS.map((k) => {
      const val = row.features[k];
      return val === null || val === undefined || Number.isNaN(val) ? 'NA' : Number(val).toFixed(4);
    }).join('|');
    const key = `${row.user_id}::${row.timestamp}::${featureSig}`;

    if (seenKeys.has(key)) {
      duplicatesRemoved += 1;
    } else {
      seenKeys.add(key);
      deduped.push(row);
    }
  }

  // Step 2: Compute column medians & impute missing values
  const numFeatures = FEATURE_KEYS.length;
  const medians = new Array<number>(numFeatures).fill(0);

  for (let f = 0; f < numFeatures; f++) {
    const key = FEATURE_KEYS[f];
    const validValues: number[] = [];
    for (let i = 0; i < deduped.length; i++) {
      const v = deduped[i].features[key];
      if (v !== null && v !== undefined && typeof v === 'number' && Number.isFinite(v)) {
        validValues.push(v);
      }
    }
    medians[f] = computeMedian(validValues);
  }

  let missingValuesImputed = 0;
  const records: SessionRecord[] = new Array(deduped.length);
  const rawMatrix: number[][] = new Array(deduped.length);

  for (let i = 0; i < deduped.length; i++) {
    const src = deduped[i];
    const vec = new Array<number>(numFeatures);
    const featureObj = {} as FeatureVector;

    for (let f = 0; f < numFeatures; f++) {
      const key = FEATURE_KEYS[f];
      const v = src.features[key];
      if (v === null || v === undefined || typeof v !== 'number' || !Number.isFinite(v)) {
        vec[f] = medians[f];
        missingValuesImputed += 1;
      } else {
        vec[f] = v;
      }
      featureObj[key] = vec[f];
    }

    rawMatrix[i] = vec;
    records[i] = {
      id: src.id || `SES-${String(i + 1).padStart(5, '0')}`,
      user_id: src.user_id,
      timestamp: src.timestamp,
      label: src.label,
      anomaly_type: src.anomaly_type,
      ...featureObj,
    };
  }

  // Step 3: Z-score standardization
  const means = new Array<number>(numFeatures).fill(0);
  const stds = new Array<number>(numFeatures).fill(1);
  const n = records.length;

  if (n > 0) {
    for (let f = 0; f < numFeatures; f++) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += rawMatrix[i][f];
      means[f] = sum / n;

      let sqDiff = 0;
      for (let i = 0; i < n; i++) {
        const diff = rawMatrix[i][f] - means[f];
        sqDiff += diff * diff;
      }
      const variance = sqDiff / n;
      const std = Math.sqrt(variance);
      stds[f] = std > 1e-9 ? std : 1;
    }
  }

  const standardizedMatrix: number[][] = new Array(n);
  for (let i = 0; i < n; i++) {
    const stdRow = new Array<number>(numFeatures);
    for (let f = 0; f < numFeatures; f++) {
      stdRow[f] = (rawMatrix[i][f] - means[f]) / stds[f];
    }
    standardizedMatrix[i] = stdRow;
  }

  return {
    records,
    standardizedMatrix,
    summary: {
      originalCount,
      duplicatesRemoved,
      missingValuesImputed,
      finalCount: records.length,
      medians,
      means,
      stds,
    },
  };
}

/**
 * Applies previously fitted median imputation and z-score scaling to a single live session.
 */
export function standardizeSingleSession(
  features: Partial<FeatureVector>,
  summary: PreprocessingSummary
): number[] {
  return FEATURE_KEYS.map((key, idx) => {
    const raw = features[key];
    const clean =
      raw === null || raw === undefined || typeof raw !== 'number' || !Number.isFinite(raw)
        ? summary.medians[idx]
        : raw;
    return (clean - summary.means[idx]) / summary.stds[idx];
  });
}
