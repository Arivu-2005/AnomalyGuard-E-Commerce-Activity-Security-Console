import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Info, Play } from 'lucide-react';
import { ModelConfig, ModelMetrics, PreprocessingSummary } from '../types';

interface ModelTrainingPageProps {
  config: ModelConfig;
  onChangeConfig: (next: ModelConfig) => void;
  onTrainModel: () => void;
  isTraining: boolean;
  trainingProgress: number;
  metrics: ModelMetrics;
  preprocessing: PreprocessingSummary;
}

export const ModelTrainingPage: React.FC<ModelTrainingPageProps> = ({
  config,
  onChangeConfig,
  onTrainModel,
  isTraining,
  trainingProgress,
  metrics,
  preprocessing,
}) => {
  const { tp, fp, tn, fn } = metrics.confusionMatrix;
  const totalEvaluated = tp + fp + tn + fn;

  const metricCards = [
    { label: 'Accuracy', value: `${(metrics.accuracy * 100).toFixed(2)}%` },
    { label: 'Precision', value: `${(metrics.precision * 100).toFixed(2)}%` },
    { label: 'Recall', value: `${(metrics.recall * 100).toFixed(2)}%` },
    { label: 'F1 Score', value: `${(metrics.f1 * 100).toFixed(2)}%` },
    { label: 'ROC-AUC', value: metrics.rocAuc.toFixed(4) },
  ];

  return (
    <div className="space-y-6">
      {/* Top Grid: Preprocessing Checklist + Hyperparameter Training Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Preprocessing Checklist */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Data Preprocessing Pipeline</h3>
            <p className="text-xs text-slate-500 mt-1">
              Executed automatically prior to fitting the Isolation Forest ensemble.
            </p>

            <ul className="mt-4 space-y-3">
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900">Remove duplicate sessions</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {preprocessing.duplicatesRemoved.toLocaleString()} duplicate(s) removed from{' '}
                    {preprocessing.originalCount.toLocaleString()} raw rows
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900">Impute missing values with column median</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {preprocessing.missingValuesImputed.toLocaleString()} missing cell(s) filled with feature medians
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900">Standardize all 14 features (Z-score)</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Zero-mean, unit-variance scaling applied across {preprocessing.finalCount.toLocaleString()} records
                  </p>
                </div>
              </li>
            </ul>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Decision Threshold s(x)</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {metrics.threshold.toFixed(4)}
            </span>
          </div>
        </div>

        {/* Hyperparameter Sliders */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Isolation Forest Hyperparameters</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure ensemble parameters and retrain directly in the browser.
              </p>
            </div>
            <button
              type="button"
              onClick={onTrainModel}
              disabled={isTraining || preprocessing.finalCount === 0}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-4 h-4" />
              {isTraining ? 'Training...' : 'Train model'}
            </button>
          </div>

          <div className="space-y-4">
            {/* Number of trees */}
            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <label htmlFor="slider-trees" className="font-medium text-slate-700">
                  Number of Isolation Trees (t)
                </label>
                <span className="font-mono font-semibold text-blue-700 tabular-nums">
                  {config.numTrees}
                </span>
              </div>
              <input
                id="slider-trees"
                type="range"
                min={20}
                max={300}
                step={10}
                value={config.numTrees}
                disabled={isTraining}
                onChange={(e) =>
                  onChangeConfig({ ...config, numTrees: Number(e.target.value) })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
              <div className="flex justify-between text-xs text-slate-400 tabular-nums mt-0.5">
                <span>20</span>
                <span>Default: 100</span>
                <span>300</span>
              </div>
            </div>

            {/* Sample size */}
            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <label htmlFor="slider-sample" className="font-medium text-slate-700">
                  Sub-sample Size (ψ)
                </label>
                <span className="font-mono font-semibold text-blue-700 tabular-nums">
                  {config.sampleSize}
                </span>
              </div>
              <input
                id="slider-sample"
                type="range"
                min={64}
                max={512}
                step={32}
                value={config.sampleSize}
                disabled={isTraining}
                onChange={(e) =>
                  onChangeConfig({ ...config, sampleSize: Number(e.target.value) })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
              <div className="flex justify-between text-xs text-slate-400 tabular-nums mt-0.5">
                <span>64</span>
                <span>Default: 256</span>
                <span>512</span>
              </div>
            </div>

            {/* Contamination */}
            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <label htmlFor="slider-contamination" className="font-medium text-slate-700">
                  Contamination Rate (%)
                </label>
                <span className="font-mono font-semibold text-blue-700 tabular-nums">
                  {(config.contamination * 100).toFixed(1)}%
                </span>
              </div>
              <input
                id="slider-contamination"
                type="range"
                min={1}
                max={15}
                step={0.5}
                value={Number((config.contamination * 100).toFixed(1))}
                disabled={isTraining}
                onChange={(e) =>
                  onChangeConfig({ ...config, contamination: Number(e.target.value) / 100 })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
              <div className="flex justify-between text-xs text-slate-400 tabular-nums mt-0.5">
                <span>1%</span>
                <span>Default: 4.0%</span>
                <span>15%</span>
              </div>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span>{isTraining ? 'Building Isolation Trees...' : 'Model ready'}</span>
              <span className="font-mono tabular-nums">{trainingProgress}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{ width: `${trainingProgress}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Unsupervised Note */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-blue-900">
        <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
        <p>
          <strong>Evaluation Note:</strong> Isolation Forest is an unsupervised anomaly detection algorithm trained
          without labels. The ground-truth labels in the dataset are used strictly for computing the validation metrics
          (Accuracy, Precision, Recall, F1, ROC-AUC) and confusion matrix below.
        </p>
      </div>

      {/* Evaluation Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {metricCards.map((m) => (
          <div key={m.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <span className="text-xs font-medium text-slate-500">{m.label}</span>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">{m.value}</p>
          </div>
        ))}
      </div>

      {/* Confusion Matrix + ROC Curve + Score Histogram */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Confusion Matrix */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Confusion Matrix</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Predicted vs. actual ground truth ({totalEvaluated.toLocaleString()} sessions)
          </p>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div />
            <div className="py-1.5 font-semibold text-slate-600">Pred: Normal</div>
            <div className="py-1.5 font-semibold text-slate-600">Pred: Anomaly</div>

            <div className="flex items-center justify-end pr-2 font-semibold text-slate-600">
              Actual: Normal
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              <div className="text-xs font-medium text-emerald-700">True Negative</div>
              <div className="text-lg font-bold text-emerald-900 tabular-nums mt-0.5">
                {tn.toLocaleString()}
              </div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
              <div className="text-xs font-medium text-amber-700">False Positive</div>
              <div className="text-lg font-bold text-amber-900 tabular-nums mt-0.5">
                {fp.toLocaleString()}
              </div>
            </div>

            <div className="flex items-center justify-end pr-2 font-semibold text-slate-600">
              Actual: Anomaly
            </div>
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <div className="text-xs font-medium text-red-700">False Negative</div>
              <div className="text-lg font-bold text-red-900 tabular-nums mt-0.5">
                {fn.toLocaleString()}
              </div>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="text-xs font-medium text-blue-700">True Positive</div>
              <div className="text-lg font-bold text-blue-900 tabular-nums mt-0.5">
                {tp.toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        {/* ROC Curve */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">ROC Curve</h3>
              <p className="text-xs text-slate-500 mt-0.5">TPR vs. FPR across thresholds</p>
            </div>
            <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">
              AUC {metrics.rocAuc.toFixed(3)}
            </span>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={metrics.rocCurve} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="fpr"
                  type="number"
                  domain={[0, 1]}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  label={{ value: 'False Positive Rate', position: 'insideBottom', offset: -2, fontSize: 11, fill: '#64748B' }}
                />
                <YAxis
                  type="number"
                  domain={[0, 1]}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <Tooltip
                  formatter={(val: unknown) => Number(val).toFixed(3)}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]}
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                />
                <Line
                  type="monotone"
                  dataKey="tpr"
                  name="True Positive Rate"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Anomaly Score Histogram */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Anomaly Score Distribution</h3>
            <p className="text-xs text-slate-500 mt-0.5">Normal vs. Anomaly s(x) frequency</p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metrics.scoreHistogram}
                margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="binLabel" tick={{ fontSize: 10, fill: '#64748B' }} interval={3} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="normalCount" name="Normal" fill="#93C5FD" radius={[2, 2, 0, 0]} />
                <Bar dataKey="anomalyCount" name="Anomaly" fill="#DC2626" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
