import { ConfusionMatrix, ModelMetrics, RocPoint, ScoreBin } from '../types';

/**
 * Computes classification evaluation metrics, ROC curve, ROC-AUC, and score distribution
 * from scratch using ground-truth labels (used strictly for evaluation).
 */
export function evaluateModel(
  labels: (0 | 1)[],
  scores: number[],
  threshold: number
): ModelMetrics {
  const n = Math.min(labels.length, scores.length);
  if (n === 0) {
    return {
      accuracy: 0,
      precision: 0,
      recall: 0,
      f1: 0,
      rocAuc: 0.5,
      confusionMatrix: { tp: 0, fp: 0, tn: 0, fn: 0 },
      rocCurve: [
        { fpr: 0, tpr: 0 },
        { fpr: 1, tpr: 1 },
      ],
      scoreHistogram: [],
      threshold,
    };
  }

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let totalPositives = 0;
  let totalNegatives = 0;

  for (let i = 0; i < n; i++) {
    const actual = labels[i];
    const predicted = scores[i] > threshold ? 1 : 0;
    if (actual === 1) totalPositives++;
    else totalNegatives++;

    if (actual === 1 && predicted === 1) tp++;
    else if (actual === 0 && predicted === 1) fp++;
    else if (actual === 0 && predicted === 0) tn++;
    else fn++;
  }

  const accuracy = (tp + tn) / n;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const confusionMatrix: ConfusionMatrix = { tp, fp, tn, fn };

  // Build exact ROC curve by sorting descending on anomaly score
  const pairs = new Array<{ score: number; label: 0 | 1 }>(n);
  for (let i = 0; i < n; i++) {
    pairs[i] = { score: scores[i], label: labels[i] };
  }
  pairs.sort((a, b) => b.score - a.score);

  const fullRoc: RocPoint[] = [{ fpr: 0, tpr: 0 }];
  let cumTp = 0;
  let cumFp = 0;

  for (let i = 0; i < n; i++) {
    if (pairs[i].label === 1) cumTp++;
    else cumFp++;

    const isLastOrChanged = i === n - 1 || pairs[i].score !== pairs[i + 1].score;
    if (isLastOrChanged) {
      const tpr = totalPositives > 0 ? cumTp / totalPositives : 0;
      const fpr = totalNegatives > 0 ? cumFp / totalNegatives : 0;
      fullRoc.push({ fpr, tpr });
    }
  }

  if (fullRoc[fullRoc.length - 1].fpr < 1 || fullRoc[fullRoc.length - 1].tpr < 1) {
    fullRoc.push({ fpr: 1, tpr: 1 });
  }

  // Trapezoidal integration for exact ROC-AUC
  let rocAuc = 0;
  for (let i = 1; i < fullRoc.length; i++) {
    const dx = fullRoc[i].fpr - fullRoc[i - 1].fpr;
    const avgY = (fullRoc[i].tpr + fullRoc[i - 1].tpr) / 2;
    rocAuc += dx * avgY;
  }

  // Downsample ROC points cleanly for crisp chart rendering
  const maxRocPoints = 70;
  let rocCurve: RocPoint[];
  if (fullRoc.length <= maxRocPoints) {
    rocCurve = fullRoc;
  } else {
    rocCurve = [];
    for (let i = 0; i < maxRocPoints; i++) {
      const idx = Math.round((i / (maxRocPoints - 1)) * (fullRoc.length - 1));
      rocCurve.push({
        fpr: Number(fullRoc[idx].fpr.toFixed(4)),
        tpr: Number(fullRoc[idx].tpr.toFixed(4)),
      });
    }
  }

  // Build 20-bin histogram of raw anomaly scores (Normal vs Anomaly)
  let minScore = scores[0];
  let maxScore = scores[0];
  for (let i = 1; i < n; i++) {
    if (scores[i] < minScore) minScore = scores[i];
    if (scores[i] > maxScore) maxScore = scores[i];
  }
  const rangeMin = Math.max(0.25, Math.floor(minScore * 20) / 20);
  const rangeMax = Math.min(0.95, Math.ceil(maxScore * 20) / 20 + 0.02);
  const binCount = 20;
  const binWidth = Math.max(0.01, (rangeMax - rangeMin) / binCount);

  const scoreHistogram: ScoreBin[] = Array.from({ length: binCount }, (_, b) => {
    const start = rangeMin + b * binWidth;
    const mid = start + binWidth / 2;
    return {
      binLabel: mid.toFixed(2),
      midpoint: mid,
      normalCount: 0,
      anomalyCount: 0,
    };
  });

  for (let i = 0; i < n; i++) {
    const binIdx = Math.min(
      binCount - 1,
      Math.max(0, Math.floor((scores[i] - rangeMin) / binWidth))
    );
    if (labels[i] === 1) {
      scoreHistogram[binIdx].anomalyCount += 1;
    } else {
      scoreHistogram[binIdx].normalCount += 1;
    }
  }

  return {
    accuracy,
    precision,
    recall,
    f1,
    rocAuc,
    confusionMatrix,
    rocCurve,
    scoreHistogram,
    threshold,
  };
}
