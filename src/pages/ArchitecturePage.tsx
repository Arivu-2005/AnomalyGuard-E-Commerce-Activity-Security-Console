import React, { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  BellRing,
  Cpu,
  Database,
  Filter,
  LayoutDashboard,
  SlidersHorizontal,
} from 'lucide-react';

interface ModuleSpec {
  id: string;
  step: string;
  title: string;
  subtitle: string;
  description: string;
  inputs: string;
  outputs: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PIPELINE_MODULES: ModuleSpec[] = [
  {
    id: 'collection',
    step: '01',
    title: 'Data Collection',
    subtitle: 'E-Commerce Telemetry Capture',
    description:
      'Captures raw user session events across authentication, checkout, and storefront browsing channels (synthetic generator or uploaded CSV).',
    inputs: 'Login events, IP/device signals, cart & order logs',
    outputs: 'Raw session records with user_id & timestamp',
    icon: Activity,
  },
  {
    id: 'preprocessing',
    step: '02',
    title: 'Data Preprocessing',
    subtitle: 'Cleaning & Normalization',
    description:
      'Removes duplicate session entries, imputes missing numeric values using column medians, and standardizes all attributes via Z-score scaling.',
    inputs: 'Raw session records',
    outputs: 'Clean, zero-mean unit-variance dataset',
    icon: Filter,
  },
  {
    id: 'features',
    step: '03',
    title: 'Feature Extraction',
    subtitle: '14 Behavioral Vectors',
    description:
      'Extracts 14 domain-engineered numeric features covering login velocity, geo-distance, order frequency, payment declines, and page rate.',
    inputs: 'Preprocessed session attributes',
    outputs: '14-dimensional feature vector x ∈ R^14',
    icon: SlidersHorizontal,
  },
  {
    id: 'model',
    step: '04',
    title: 'AI/ML Model (Isolation Forest)',
    subtitle: 'Unsupervised iTree Ensemble',
    description:
      'Constructs an ensemble of random binary Isolation Trees using subsampled partitions to isolate outliers in shallow path lengths without requiring training labels.',
    inputs: 'Standardized feature vectors & historical baselines',
    outputs: 'Trained iForest & contamination threshold',
    icon: Cpu,
  },
  {
    id: 'detection',
    step: '05',
    title: 'Anomaly Detection',
    subtitle: 'Path-Length Scoring',
    description:
      'Evaluates s(x, n) = 2^(-E(h(x)) / c(n)) for each incoming session, converting raw path scores into calibrated 0–100 risk scores and LOW/MEDIUM/HIGH tiers.',
    inputs: 'Live or batch standardized feature vector',
    outputs: 'Verdict (Normal / Anomaly), risk score & reasons',
    icon: Activity,
  },
  {
    id: 'alerts',
    step: '06',
    title: 'Alert Generation',
    subtitle: 'Prioritized Security Queue',
    description:
      'Creates structured security alerts for flagged sessions with human-readable threat attribution, persists alert records in the store, and syncs user risk states.',
    inputs: 'Anomalous sessions & risk explanations',
    outputs: 'Ranked alerts (New / Reviewed / Blocked / Dismissed)',
    icon: BellRing,
  },
  {
    id: 'dashboard',
    step: '07',
    title: 'Administrator Dashboard',
    subtitle: 'Monitoring & Triage Console',
    description:
      'Provides security analysts with live KPI analytics, model ROC/score diagnostics, interactive session simulation, user blocking controls, and CSV audit exports.',
    inputs: 'Alerts, user risk summaries & model metrics',
    outputs: 'Analyst decisions (Review, Block, Dismiss, Export)',
    icon: LayoutDashboard,
  },
];

const DATA_STORE_SPEC: ModuleSpec = {
  id: 'datastore',
  step: 'DS',
  title: 'Historical Data Store',
  subtitle: 'In-Memory Session & Alert Repository',
  description:
    'Maintains historical session vectors, fitted preprocessing statistics, trained Isolation Forest trees, and triaged alert history—linked directly to both the AI/ML Model (for training and retraining) and Alert Generation (for logging and state updates).',
  inputs: 'Preprocessed training batches & newly scored alerts',
  outputs: 'Training matrices to Model; persisted alert records to Dashboard',
  icon: Database,
};

export const ArchitecturePage: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>('model');

  const activeSpec =
    PIPELINE_MODULES.find((m) => m.id === selectedId) ?? DATA_STORE_SPEC;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="mb-6">
          <h3 className="text-base font-semibold text-slate-900">
            AnomalyGuard System Architecture
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            End-to-end 7-module pipeline with a linked Historical Data Store. Select any module to inspect its inputs and outputs.
          </p>
        </div>

        {/* 7-Module Flow Diagram */}
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[980px] flex flex-col items-center">
            {/* Primary Horizontal 7-Step Chain */}
            <div className="w-full grid grid-cols-[1fr_20px_1fr_20px_1fr_20px_1fr_20px_1fr_20px_1fr_20px_1fr] items-stretch gap-y-2">
              {PIPELINE_MODULES.map((mod, idx) => {
                const Icon = mod.icon;
                const isSelected = selectedId === mod.id;
                const isLinkedToStore = mod.id === 'model' || mod.id === 'alerts';

                return (
                  <React.Fragment key={mod.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(mod.id)}
                      className={`text-left p-3 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between min-h-[126px] ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : isLinkedToStore
                          ? 'bg-blue-50/60 hover:bg-blue-50 text-slate-900 border-blue-200'
                          : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-[11px] font-mono font-semibold ${
                            isSelected ? 'text-blue-100' : 'text-blue-600'
                          }`}
                        >
                          {mod.step}
                        </span>
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-white' : 'text-slate-500'
                          }`}
                        />
                      </div>
                      <div className="mt-2">
                        <div className="text-xs font-semibold leading-snug">{mod.title}</div>
                        <div
                          className={`text-[11px] mt-1 leading-tight ${
                            isSelected ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          {mod.subtitle}
                        </div>
                      </div>
                    </button>

                    {idx < PIPELINE_MODULES.length - 1 && (
                      <div className="flex items-center justify-center text-slate-400">
                        <ArrowRight className="w-4 h-4" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Connector lines down from Module 04 (AI/ML Model) and Module 06 (Alert Generation) */}
            <div className="w-full grid grid-cols-[1fr_20px_1fr_20px_1fr_20px_1fr_20px_1fr_20px_1fr_20px_1fr] items-center mt-2">
              <div className="col-span-6" />
              {/* Under Module 04 */}
              <div className="col-span-1 flex flex-col items-center text-blue-600">
                <div className="h-5 w-px bg-blue-400" />
                <ArrowDown className="w-3.5 h-3.5 -mt-1" />
                <span className="text-[10px] font-medium text-blue-700 mt-0.5 whitespace-nowrap">
                  Training & Thresholds
                </span>
              </div>
              <div className="col-span-3" />
              {/* Under Module 06 */}
              <div className="col-span-1 flex flex-col items-center text-blue-600">
                <div className="h-5 w-px bg-blue-400" />
                <ArrowDown className="w-3.5 h-3.5 -mt-1" />
                <span className="text-[10px] font-medium text-blue-700 mt-0.5 whitespace-nowrap">
                  Alert Logs & History
                </span>
              </div>
              <div className="col-span-2" />
            </div>

            {/* Horizontal Bridge + Historical Data Store Node */}
            <div className="w-full grid grid-cols-[1fr_20px_1fr_20px_1fr_20px_1fr_20px_1fr_20px_1fr_20px_1fr] mt-1">
              <div className="col-span-6" />
              <div className="col-span-5 flex flex-col items-center">
                <div className="w-4/5 h-px bg-blue-300 mb-3" />
                <button
                  type="button"
                  onClick={() => setSelectedId('datastore')}
                  className={`w-full max-w-md p-4 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-4 ${
                    selectedId === 'datastore'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-slate-50 hover:bg-blue-50/70 text-slate-900 border-blue-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        selectedId === 'datastore'
                          ? 'bg-blue-500 text-white'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      <Database className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold">Historical Data Store</div>
                      <div
                        className={`text-xs ${
                          selectedId === 'datastore' ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        Linked to AI/ML Model (04) and Alert Generation (06)
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold ${
                      selectedId === 'datastore' ? 'text-blue-100' : 'text-blue-700'
                    }`}
                  >
                    STORE
                  </span>
                </button>
              </div>
              <div className="col-span-2" />
            </div>
          </div>
        </div>
      </div>

      {/* Selected Module Specification Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <span className="text-xs font-mono font-semibold text-blue-600">
              Module {activeSpec.step}
            </span>
            <h4 className="text-lg font-bold text-slate-900 mt-0.5">{activeSpec.title}</h4>
          </div>
          <span className="text-xs text-slate-500">{activeSpec.subtitle}</span>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed mt-4">{activeSpec.description}</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-semibold text-slate-500">Inputs</div>
            <div className="text-sm font-medium text-slate-900 mt-1">{activeSpec.inputs}</div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-semibold text-slate-500">Outputs</div>
            <div className="text-sm font-medium text-slate-900 mt-1">{activeSpec.outputs}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
