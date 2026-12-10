import { ModelConfig, RiskLevel } from '../types';

/**
 * Node in an Isolation Tree (iTree).
 * Internal nodes split on a single feature; external (leaf) nodes store subtree size.
 */
interface ITreeNode {
  isExternal: boolean;
  size: number;
  splitFeature: number;
  splitValue: number;
  left: ITreeNode | null;
  right: ITreeNode | null;
}

/**
 * Euler-Mascheroni constant used in average BST path length normalization.
 */
const EULER_MASCHERONI = 0.5772156649;

/**
 * Average path length of unsuccessful search in a Binary Search Tree of size n:
 *   c(n) = 2 * H(n - 1) - 2(n - 1)/n,  where H(i) ~= ln(i) + 0.5772156649
 */
export function averagePathLength(n: number): number {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  return 2 * (Math.log(n - 1) + EULER_MASCHERONI) - (2 * (n - 1)) / n;
}

/**
 * Deterministic PRNG (Mulberry32) for repeatable tree construction.
 */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Randomly selects `sampleSize` rows without replacement using Fisher-Yates partial shuffle.
 */
function subsampleRows(data: number[][], sampleSize: number, rng: () => number): number[][] {
  const n = data.length;
  const k = Math.min(sampleSize, n);
  const indices = new Int32Array(n);
  for (let i = 0; i < n; i++) indices[i] = i;

  const sample: number[][] = new Array(k);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rng() * (n - i));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
    sample[i] = data[indices[i]];
  }
  return sample;
}

/**
 * Recursively constructs a single Isolation Tree (iTree).
 */
function buildITree(
  data: number[][],
  currentDepth: number,
  maxDepth: number,
  numFeatures: number,
  rng: () => number
): ITreeNode {
  const n = data.length;
  if (currentDepth >= maxDepth || n <= 1) {
    return {
      isExternal: true,
      size: n,
      splitFeature: -1,
      splitValue: 0,
      left: null,
      right: null,
    };
  }

  // Collect candidate features that have variance (min < max) in this subset
  const candidateFeatures: number[] = [];
  const mins = new Float64Array(numFeatures);
  const maxs = new Float64Array(numFeatures);

  for (let f = 0; f < numFeatures; f++) {
    let minVal = data[0][f];
    let maxVal = data[0][f];
    for (let i = 1; i < n; i++) {
      const val = data[i][f];
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    }
    mins[f] = minVal;
    maxs[f] = maxVal;
    if (maxVal > minVal + 1e-12) {
      candidateFeatures.push(f);
    }
  }

  if (candidateFeatures.length === 0) {
    return {
      isExternal: true,
      size: n,
      splitFeature: -1,
      splitValue: 0,
      left: null,
      right: null,
    };
  }

  const splitFeature = candidateFeatures[Math.floor(rng() * candidateFeatures.length)];
  const minVal = mins[splitFeature];
  const maxVal = maxs[splitFeature];
  const splitValue = minVal + rng() * (maxVal - minVal);

  const leftData: number[][] = [];
  const rightData: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (data[i][splitFeature] < splitValue) {
      leftData.push(data[i]);
    } else {
      rightData.push(data[i]);
    }
  }

  if (leftData.length === 0 || rightData.length === 0) {
    return {
      isExternal: true,
      size: n,
      splitFeature: -1,
      splitValue: 0,
      left: null,
      right: null,
    };
  }

  return {
    isExternal: false,
    size: n,
    splitFeature,
    splitValue,
    left: buildITree(leftData, currentDepth + 1, maxDepth, numFeatures, rng),
    right: buildITree(rightData, currentDepth + 1, maxDepth, numFeatures, rng),
  };
}

/**
 * Evaluates path length h(x) for a single observation in an iTree.
 */
function pathLength(point: number[], node: ITreeNode, currentDepth: number): number {
  let curr: ITreeNode | null = node;
  let depth = currentDepth;
  while (curr && !curr.isExternal) {
    if (point[curr.splitFeature] < curr.splitValue) {
      curr = curr.left;
    } else {
      curr = curr.right;
    }
    depth += 1;
  }
  return depth + averagePathLength(curr ? curr.size : 1);
}

/**
 * Pure TypeScript Isolation Forest implementation (Liu, Ting & Zhou, 2008).
 * Anomaly score: s(x, n) = 2^(-E(h(x)) / c(n))
 */
export class IsolationForest {
  public readonly config: ModelConfig;
  private trees: ITreeNode[] = [];
  private actualSampleSize = 256;
  private cNorm = 1;
  public threshold = 0.6;
  private seed: number;

  constructor(config: Partial<ModelConfig> = {}, seed = 1337) {
    this.config = {
      numTrees: config.numTrees ?? 100,
      sampleSize: config.sampleSize ?? 256,
      contamination: config.contamination ?? 0.04,
    };
    this.seed = seed;
  }

  /**
   * Synchronous training used on initial boot for immediate readiness.
   */
  public fit(standardizedMatrix: number[][]): number[] {
    if (standardizedMatrix.length === 0) {
      this.trees = [];
      this.threshold = 0.6;
      return [];
    }

    const numFeatures = standardizedMatrix[0].length;
    this.actualSampleSize = Math.min(this.config.sampleSize, standardizedMatrix.length);
    this.cNorm = Math.max(1e-6, averagePathLength(this.actualSampleSize));
    const maxDepth = Math.ceil(Math.log2(Math.max(2, this.actualSampleSize)));
    const rng = createRng(this.seed);

    this.trees = new Array(this.config.numTrees);
    for (let t = 0; t < this.config.numTrees; t++) {
      const sample = subsampleRows(standardizedMatrix, this.actualSampleSize, rng);
      this.trees[t] = buildITree(sample, 0, maxDepth, numFeatures, rng);
    }

    const scores = this.scoreBatch(standardizedMatrix);
    this.calibrateThreshold(scores);
    return scores;
  }

  /**
   * Asynchronous chunked training so UI progress bars animate cleanly during manual retraining.
   */
  public async fitAsync(
    standardizedMatrix: number[][],
    onProgress?: (pct: number) => void
  ): Promise<number[]> {
    if (standardizedMatrix.length === 0) {
      this.trees = [];
      this.threshold = 0.6;
      onProgress?.(100);
      return [];
    }

    const numFeatures = standardizedMatrix[0].length;
    this.actualSampleSize = Math.min(this.config.sampleSize, standardizedMatrix.length);
    this.cNorm = Math.max(1e-6, averagePathLength(this.actualSampleSize));
    const maxDepth = Math.ceil(Math.log2(Math.max(2, this.actualSampleSize)));
    const rng = createRng(this.seed);

    const totalTrees = this.config.numTrees;
    this.trees = new Array(totalTrees);
    const batchSize = Math.max(5, Math.ceil(totalTrees / 12));

    for (let start = 0; start < totalTrees; start += batchSize) {
      const end = Math.min(totalTrees, start + batchSize);
      for (let t = start; t < end; t++) {
        const sample = subsampleRows(standardizedMatrix, this.actualSampleSize, rng);
        this.trees[t] = buildITree(sample, 0, maxDepth, numFeatures, rng);
      }
      onProgress?.(Math.round((end / totalTrees) * 85));
      await new Promise((resolve) => setTimeout(resolve, 16));
    }

    const scores = this.scoreBatch(standardizedMatrix);
    this.calibrateThreshold(scores);
    onProgress?.(100);
    return scores;
  }

  /**
   * Sets the decision threshold according to the configured contamination rate.
   */
  private calibrateThreshold(scores: number[]): void {
    if (scores.length === 0) {
      this.threshold = 0.6;
      return;
    }
    const sortedDesc = [...scores].sort((a, b) => b - a);
    const cutoffIdx = Math.max(
      1,
      Math.min(sortedDesc.length - 1, Math.round(this.config.contamination * sortedDesc.length))
    );
    this.threshold = (sortedDesc[cutoffIdx - 1] + sortedDesc[cutoffIdx]) / 2;
  }

  /**
   * Computes raw Isolation Forest anomaly score s(x, n) in (0, 1].
   */
  public scorePoint(standardizedPoint: number[]): number {
    if (this.trees.length === 0) return 0.5;
    let totalPath = 0;
    for (let t = 0; t < this.trees.length; t++) {
      totalPath += pathLength(standardizedPoint, this.trees[t], 0);
    }
    const expectedPath = totalPath / this.trees.length;
    return Math.pow(2, -expectedPath / this.cNorm);
  }

  /**
   * Scores an entire standardized feature matrix.
   */
  public scoreBatch(standardizedMatrix: number[][]): number[] {
    const scores = new Array<number>(standardizedMatrix.length);
    for (let i = 0; i < standardizedMatrix.length; i++) {
      scores[i] = this.scorePoint(standardizedMatrix[i]);
    }
    return scores;
  }

  /**
   * Maps raw score s(x) to an intuitive 0-100 Risk Score, Risk Level, and binary anomaly decision.
   */
  public classifyScore(rawScore: number): {
    rawScore: number;
    riskScore: number;
    isAnomaly: boolean;
    riskLevel: RiskLevel;
  } {
    const isAnomaly = rawScore > this.threshold;
    const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

    let riskScore: number;
    if (!isAnomaly) {
      const denom = Math.max(0.04, this.threshold - 0.3);
      riskScore = Math.round(clamp((rawScore - 0.3) / denom, 0, 1) * 54);
    } else {
      const denom = Math.max(0.04, 0.82 - this.threshold);
      riskScore = Math.round(55 + clamp((rawScore - this.threshold) / denom, 0, 1) * 45);
    }

    let riskLevel: RiskLevel = 'LOW';
    if (riskScore >= 72) {
      riskLevel = 'HIGH';
    } else if (riskScore >= 40) {
      riskLevel = 'MEDIUM';
    }

    return { rawScore, riskScore, isAnomaly, riskLevel };
  }

  public predict(standardizedPoint: number[]) {
    const rawScore = this.scorePoint(standardizedPoint);
    return this.classifyScore(rawScore);
  }
}
