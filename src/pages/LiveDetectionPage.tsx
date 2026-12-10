import React, { useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, ShieldAlert, UserCheck } from 'lucide-react';
import {
  ANOMALY_TYPE_LABELS,
  AnomalyType,
  FEATURE_META,
  FeatureKey,
  FeatureVector,
  RiskLevel,
} from '../types';
import { RiskBadge } from '../components/RiskBadge';

export interface LiveAnalysisResult {
  userId: string;
  isAnomaly: boolean;
  riskScore: number;
  rawScore: number;
  threshold: number;
  riskLevel: RiskLevel;
  anomalyType: AnomalyType;
  reasons: string[];
  alertCreated: boolean;
}

interface LiveDetectionPageProps {
  onAnalyzeSession: (userId: string, features: FeatureVector) => LiveAnalysisResult;
}

function buildPreset(mode: 'normal' | 'attacker'): FeatureVector {
  const vec = {} as FeatureVector;
  for (const meta of FEATURE_META) {
    vec[meta.key] = mode === 'normal' ? meta.defaultNormal : meta.defaultAttacker;
  }
  return vec;
}

/**
 * Semi-circular Risk Score Gauge (0-100) rendered in crisp SVG.
 */
const RiskScoreGauge: React.FC<{ score: number; riskLevel: RiskLevel }> = ({ score, riskLevel }) => {
  const clamped = Math.min(100, Math.max(0, score));
  const radius = 72;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped / 100);

  const strokeColor =
    riskLevel === 'HIGH' ? '#DC2626' : riskLevel === 'MEDIUM' ? '#D97706' : '#16A34A';

  return (
    <div className="flex flex-col items-center">
      <svg width="180" height="108" viewBox="0 0 180 108" aria-label={`Risk score ${clamped} out of 100`}>
        <path
          d="M 18 92 A 72 72 0 0 1 162 92"
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M 18 92 A 72 72 0 0 1 162 92"
          fill="none"
          stroke={strokeColor}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 250ms ease-out' }}
        />
        <text
          x="90"
          y="78"
          textAnchor="middle"
          className="fill-slate-900 font-bold tabular-nums"
          style={{ fontSize: '28px' }}
        >
          {clamped}
        </text>
        <text
          x="90"
          y="97"
          textAnchor="middle"
          className="fill-slate-500"
          style={{ fontSize: '11px' }}
        >
          Risk Score / 100
        </text>
      </svg>
    </div>
  );
};

export const LiveDetectionPage: React.FC<LiveDetectionPageProps> = ({ onAnalyzeSession }) => {
  const [userId, setUserId] = useState('USR-1042');
  const [values, setValues] = useState<Record<FeatureKey, string>>(() => {
    const preset = buildPreset('normal');
    const out = {} as Record<FeatureKey, string>;
    for (const meta of FEATURE_META) {
      out[meta.key] = String(preset[meta.key]);
    }
    return out;
  });
  const [validationError, setValidationError] = useState<string | null>(null);
  const [result, setResult] = useState<LiveAnalysisResult | null>(null);

  const applyPreset = (mode: 'normal' | 'attacker') => {
    const preset = buildPreset(mode);
    const next = {} as Record<FeatureKey, string>;
    for (const meta of FEATURE_META) {
      next[meta.key] = String(preset[meta.key]);
    }
    setValues(next);
    setUserId(mode === 'normal' ? 'USR-1042' : 'USR-1994');
    setValidationError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUserId = userId.trim() || 'USR-LIVE-001';
    const parsed = {} as FeatureVector;

    for (const meta of FEATURE_META) {
      const rawStr = values[meta.key];
      if (rawStr === undefined || rawStr.trim() === '') {
        setValidationError(`Please provide a numeric value for "${meta.label}".`);
        return;
      }
      const num = Number(rawStr);
      if (!Number.isFinite(num)) {
        setValidationError(`"${meta.label}" must be a valid number.`);
        return;
      }
      if (num < meta.min || num > meta.max) {
        setValidationError(
          `"${meta.label}" must be between ${meta.min} and ${meta.max}.`
        );
        return;
      }
      parsed[meta.key] = num;
    }

    setValidationError(null);
    const analysis = onAnalyzeSession(cleanUserId, parsed);
    setResult(analysis);
  };

  const groups: { id: 'auth' | 'order' | 'behavior'; title: string }[] = [
    { id: 'auth', title: 'Authentication & Network Signals' },
    { id: 'order', title: 'Order & Payment Signals' },
    { id: 'behavior', title: 'Account & Browsing Behavior' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Activity Feature Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Simulate User Session</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter 14 session features to score activity in real time with the trained Isolation Forest.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyPreset('normal')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              Fill normal user
            </button>
            <button
              type="button"
              onClick={() => applyPreset('attacker')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Fill attacker example
            </button>
          </div>
        </div>

        {/* User ID field */}
        <div className="max-w-xs">
          <label htmlFor="live-user-id" className="block text-xs font-medium text-slate-700 mb-1">
            User ID
          </label>
          <input
            id="live-user-id"
            type="text"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            placeholder="USR-1042"
            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {groups.map((grp) => (
          <div key={grp.id} className="space-y-3">
            <h4 className="text-xs font-semibold text-slate-500 border-b border-slate-100 pb-1.5">
              {grp.title}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {FEATURE_META.filter((m) => m.group === grp.id).map((meta) => (
                <div key={meta.key}>
                  <label
                    htmlFor={`feat-${meta.key}`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    {meta.label}
                  </label>
                  {meta.isBinary ? (
                    <select
                      id={`feat-${meta.key}`}
                      value={values[meta.key]}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [meta.key]: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="0">0 — No</option>
                      <option value="1">1 — Yes</option>
                    </select>
                  ) : (
                    <input
                      id={`feat-${meta.key}`}
                      type="number"
                      min={meta.min}
                      max={meta.max}
                      step={meta.step}
                      value={values[meta.key]}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [meta.key]: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                  <p className="text-[11px] text-slate-400 mt-1">{meta.description}</p>
                </div>
              ))}
            </div>
          </div>
        ))}

        {validationError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
          >
            {validationError}
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Activity className="w-4 h-4" />
            Analyse
          </button>
        </div>
      </form>

      {/* Right: Detection Result Panel */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Detection Assessment</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time Isolation Forest scoring output and risk attribution.
          </p>
        </div>

        {!result ? (
          <div className="py-16 px-4 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <Activity className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">Ready to score session</p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              Adjust the session attributes or select a preset and click <strong>Analyse</strong> to evaluate risk.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Verdict Header */}
            <div
              className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
                result.isAnomaly
                  ? 'bg-red-50 border-red-200'
                  : 'bg-emerald-50 border-emerald-200'
              }`}
            >
              <div className="flex items-center gap-3">
                {result.isAnomaly ? (
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                )}
                <div>
                  <div
                    className={`text-sm font-bold ${
                      result.isAnomaly ? 'text-red-800' : 'text-emerald-800'
                    }`}
                  >
                    {result.isAnomaly ? 'ANOMALY DETECTED' : 'NORMAL ACTIVITY'}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    User <span className="font-mono font-medium">{result.userId}</span> ·{' '}
                    {ANOMALY_TYPE_LABELS[result.anomalyType]}
                  </div>
                </div>
              </div>
              <RiskBadge level={result.riskLevel} />
            </div>

            {/* Risk Gauge */}
            <div className="py-3 border-y border-slate-100 flex flex-col items-center">
              <RiskScoreGauge score={result.riskScore} riskLevel={result.riskLevel} />
              <div className="mt-2 flex items-center gap-4 text-xs text-slate-500 tabular-nums">
                <span>
                  Path Score s(x):{' '}
                  <strong className="font-mono text-slate-800">
                    {result.rawScore.toFixed(4)}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Threshold:{' '}
                  <strong className="font-mono text-slate-800">
                    {result.threshold.toFixed(4)}
                  </strong>
                </span>
              </div>
            </div>

            {/* Human-Readable Reasons */}
            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">
                Risk Indicators & Explanation
              </h4>
              <ul className="space-y-2">
                {result.reasons.map((reason, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <span
                      className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                        result.isAnomaly ? 'bg-red-500' : 'bg-emerald-500'
                      }`}
                    />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            {result.alertCreated && (
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
                Alert automatically added to the <strong>Alerts</strong> queue and{' '}
                <strong>Dashboard</strong> metrics.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
