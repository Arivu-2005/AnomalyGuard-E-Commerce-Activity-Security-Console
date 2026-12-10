import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AlertItem,
  AlertStatus,
  AnomalyType,
  FeatureVector,
  ModelConfig,
  ModelMetrics,
  PageId,
  PreprocessingSummary,
  RawSessionInput,
  RiskLevel,
  SessionRecord,
  UserSummary,
} from './types';
import { IsolationForest } from './ml/isolationForest';
import { preprocessDataset, standardizeSingleSession } from './ml/preprocessing';
import { evaluateModel } from './ml/metrics';
import {
  explainSessionReasons,
  exportDatasetToCSV,
  generateSyntheticDataset,
  inferAnomalyType,
  parseUploadedCSV,
} from './ml/dataGenerator';
import { LoginScreen } from './components/LoginScreen';
import { DashboardPage } from './pages/DashboardPage';
import { ModelTrainingPage } from './pages/ModelTrainingPage';
import { LiveAnalysisResult, LiveDetectionPage } from './pages/LiveDetectionPage';
import { AlertsPage } from './pages/AlertsPage';
import { UsersPage } from './pages/UsersPage';
import { ReportsPage } from './pages/ReportsPage';
import { ArchitecturePage } from './pages/ArchitecturePage';

interface PipelineState {
  records: SessionRecord[];
  standardizedMatrix: number[][];
  preprocessing: PreprocessingSummary;
  forest: IsolationForest;
  metrics: ModelMetrics;
  alerts: AlertItem[];
}

const DEFAULT_CONFIG: ModelConfig = {
  numTrees: 100,
  sampleSize: 256,
  contamination: 0.04,
};

/**
 * Generates alerts for all sessions flagged as anomalous by the Isolation Forest.
 */
function buildAlertsFromScores(
  records: SessionRecord[],
  scores: number[],
  forest: IsolationForest
): AlertItem[] {
  const alerts: AlertItem[] = [];
  let seq = 1;

  for (let i = 0; i < records.length; i++) {
    const res = forest.classifyScore(scores[i]);
    if (res.isAnomaly) {
      const rec = records[i];
      const detectedType =
        rec.anomaly_type !== 'normal' ? rec.anomaly_type : inferAnomalyType(rec, true);

      alerts.push({
        id: `ALT-${String(seq++).padStart(4, '0')}`,
        sessionId: rec.id,
        user_id: rec.user_id,
        timestamp: rec.timestamp,
        anomaly_type: detectedType,
        rawScore: res.rawScore,
        riskScore: res.riskScore,
        riskLevel: res.riskLevel,
        reasons: explainSessionReasons(rec, true),
        status: 'New',
      });
    }
  }

  return alerts.sort((a, b) => b.riskScore - a.riskScore);
}

/**
 * Runs preprocessing + synchronous Isolation Forest training for instant startup readiness.
 */
function initializePipelineSync(
  rawRows: RawSessionInput[],
  config: ModelConfig,
  modelSeed = 1337
): PipelineState {
  const { records, standardizedMatrix, summary } = preprocessDataset(rawRows);
  const forest = new IsolationForest(config, modelSeed);
  const scores = forest.fit(standardizedMatrix);
  const labels = records.map((r) => r.label);
  const metrics = evaluateModel(labels, scores, forest.threshold);
  const alerts = buildAlertsFromScores(records, scores, forest);

  return {
    records,
    standardizedMatrix,
    preprocessing: summary,
    forest,
    metrics,
    alerts,
  };
}

const NAV_ITEMS: {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'training', label: 'Model Training', icon: BrainCircuit },
  { id: 'detection', label: 'Live Detection', icon: Activity },
  { id: 'alerts', label: 'Alerts', icon: ShieldAlert },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'architecture', label: 'Architecture', icon: Network },
];

export default function App() {
  const [adminUser, setAdminUser] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [datasetSeed, setDatasetSeed] = useState<number>(20261209);
  const [modelConfig, setModelConfig] = useState<ModelConfig>(DEFAULT_CONFIG);

  // Auto-train on initial load so every page works immediately
  const [pipeline, setPipeline] = useState<PipelineState>(() => {
    const initialRaw = generateSyntheticDataset(5000, 0.04, 20261209);
    return initializePipelineSync(initialRaw, DEFAULT_CONFIG, 1337);
  });

  const [blockedUsers, setBlockedUsers] = useState<Set<string>>(() => new Set());
  const [isTraining, setIsTraining] = useState(false);
  const [trainingProgress, setTrainingProgress] = useState(100);
  const [datasetNotice, setDatasetNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Train / retrain Isolation Forest asynchronously with live progress
  const handleTrainModel = useCallback(async () => {
    if (isTraining || pipeline.standardizedMatrix.length === 0) return;
    setIsTraining(true);
    setTrainingProgress(5);

    try {
      const forest = new IsolationForest(modelConfig, 1337 + modelConfig.numTrees);
      const scores = await forest.fitAsync(pipeline.standardizedMatrix, (pct) => {
        setTrainingProgress(pct);
      });
      const labels = pipeline.records.map((r) => r.label);
      const metrics = evaluateModel(labels, scores, forest.threshold);
      const alerts = buildAlertsFromScores(pipeline.records, scores, forest);

      setPipeline((prev) => ({
        ...prev,
        forest,
        metrics,
        alerts,
      }));
      setBlockedUsers(new Set());
      setDatasetNotice({
        type: 'success',
        message: `Model retrained (${modelConfig.numTrees} trees, sample size ${modelConfig.sampleSize}, ${(modelConfig.contamination * 100).toFixed(1)}% contamination).`,
      });
    } finally {
      setIsTraining(false);
    }
  }, [isTraining, modelConfig, pipeline.records, pipeline.standardizedMatrix]);

  // Regenerate synthetic 5,000-row dataset & retrain
  const handleRegenerateDataset = useCallback(() => {
    if (isTraining) return;
    const nextSeed = datasetSeed + 101;
    setDatasetSeed(nextSeed);
    const raw = generateSyntheticDataset(5000, 0.04, nextSeed);
    const nextState = initializePipelineSync(raw, modelConfig, 1337);
    setPipeline(nextState);
    setBlockedUsers(new Set());
    setTrainingProgress(100);
    setDatasetNotice({
      type: 'success',
      message: `Generated 5,000 synthetic sessions (seed ${nextSeed}) and retrained model.`,
    });
  }, [datasetSeed, isTraining, modelConfig]);

  // Upload custom CSV dataset
  const handleCsvUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseUploadedCSV(text);

        if (!parsed.ok) {
          setDatasetNotice({
            type: 'error',
            message: parsed.error,
          });
          return;
        }

        const nextState = initializePipelineSync(parsed.rows, modelConfig, 1337);
        setPipeline(nextState);
        setBlockedUsers(new Set());
        setTrainingProgress(100);
        setDatasetNotice({
          type: 'success',
          message: `Loaded "${file.name}" (${nextState.preprocessing.finalCount.toLocaleString()} rows after ${nextState.preprocessing.duplicatesRemoved} duplicate(s) removed and ${nextState.preprocessing.missingValuesImputed} missing value(s) imputed).`,
        });
      };
      reader.onerror = () => {
        setDatasetNotice({
          type: 'error',
          message: 'Failed to read the selected CSV file.',
        });
      };
      reader.readAsText(file);
    },
    [modelConfig]
  );

  // Live Detection scoring handler
  const handleAnalyzeSession = useCallback(
    (userId: string, features: FeatureVector): LiveAnalysisResult => {
      const standardized = standardizeSingleSession(features, pipeline.preprocessing);
      const prediction = pipeline.forest.predict(standardized);
      const anomalyType = inferAnomalyType(features, prediction.isAnomaly);
      const reasons = explainSessionReasons(features, prediction.isAnomaly);
      const nowIso = new Date().toISOString();

      const newSession: SessionRecord = {
        id: `SES-LIVE-${Date.now()}`,
        user_id: userId,
        timestamp: nowIso,
        label: prediction.isAnomaly ? 1 : 0,
        anomaly_type: anomalyType,
        ...features,
      };

      let alertCreated = false;
      if (prediction.isAnomaly) {
        alertCreated = true;
        const newAlert: AlertItem = {
          id: `ALT-LIVE-${Date.now()}`,
          sessionId: newSession.id,
          user_id: userId,
          timestamp: nowIso,
          anomaly_type: anomalyType,
          rawScore: prediction.rawScore,
          riskScore: prediction.riskScore,
          riskLevel: prediction.riskLevel,
          reasons,
          status: blockedUsers.has(userId) ? 'Blocked' : 'New',
        };

        setPipeline((prev) => ({
          ...prev,
          records: [newSession, ...prev.records],
          alerts: [newAlert, ...prev.alerts],
        }));
      } else {
        setPipeline((prev) => ({
          ...prev,
          records: [newSession, ...prev.records],
        }));
      }

      return {
        userId,
        isAnomaly: prediction.isAnomaly,
        riskScore: prediction.riskScore,
        rawScore: prediction.rawScore,
        threshold: pipeline.forest.threshold,
        riskLevel: prediction.riskLevel,
        anomalyType,
        reasons,
        alertCreated,
      };
    },
    [blockedUsers, pipeline.forest, pipeline.preprocessing]
  );

  // Update alert status (Review / Dismiss)
  const handleUpdateAlertStatus = useCallback((alertId: string, status: AlertStatus) => {
    setPipeline((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => (a.id === alertId ? { ...a, status } : a)),
    }));
  }, []);

  // Block user from Alerts table
  const handleBlockUserFromAlert = useCallback((alertId: string, userId: string) => {
    setBlockedUsers((prev) => {
      const next = new Set(prev);
      next.add(userId);
      return next;
    });
    setPipeline((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) =>
        a.id === alertId || (a.user_id === userId && a.status === 'New')
          ? { ...a, status: 'Blocked' }
          : a
      ),
    }));
  }, []);

  // Block or Unblock user from Users table
  const handleToggleBlockUser = useCallback((userId: string) => {
    setBlockedUsers((prev) => {
      const next = new Set(prev);
      const willBlock = !next.has(userId);
      if (willBlock) {
        next.add(userId);
      } else {
        next.delete(userId);
      }

      setPipeline((curr) => ({
        ...curr,
        alerts: curr.alerts.map((a) => {
          if (a.user_id !== userId) return a;
          if (willBlock && (a.status === 'New' || a.status === 'Reviewed')) {
            return { ...a, status: 'Blocked' };
          }
          if (!willBlock && a.status === 'Blocked') {
            return { ...a, status: 'Reviewed' };
          }
          return a;
        }),
      }));

      return next;
    });
  }, []);

  // Aggregate Users summary across all sessions & alerts
  const usersSummary = useMemo<UserSummary[]>(() => {
    const userMap = new Map<
      string,
      {
        activityCount: number;
        anomalyCount: number;
        maxRiskScore: number;
        primaryThreat: AnomalyType;
        lastActivity: string;
      }
    >();

    for (const r of pipeline.records) {
      const existing = userMap.get(r.user_id);
      if (!existing) {
        userMap.set(r.user_id, {
          activityCount: 1,
          anomalyCount: 0,
          maxRiskScore: 12,
          primaryThreat: 'normal',
          lastActivity: r.timestamp,
        });
      } else {
        existing.activityCount += 1;
        if (r.timestamp > existing.lastActivity) {
          existing.lastActivity = r.timestamp;
        }
      }
    }

    for (const a of pipeline.alerts) {
      const entry = userMap.get(a.user_id);
      if (entry) {
        entry.anomalyCount += 1;
        if (a.riskScore >= entry.maxRiskScore) {
          entry.maxRiskScore = a.riskScore;
          entry.primaryThreat = a.anomaly_type;
        }
      }
    }

    const list: UserSummary[] = Array.from(userMap.entries()).map(([user_id, info]) => {
      let riskLevel: RiskLevel = 'LOW';
      if (info.maxRiskScore >= 72) riskLevel = 'HIGH';
      else if (info.maxRiskScore >= 40) riskLevel = 'MEDIUM';

      return {
        user_id,
        activityCount: info.activityCount,
        anomalyCount: info.anomalyCount,
        maxRiskScore: info.maxRiskScore,
        riskLevel,
        primaryThreat: info.primaryThreat,
        lastActivity: info.lastActivity,
        isBlocked: blockedUsers.has(user_id),
      };
    });

    return list.sort((a, b) => {
      if (b.maxRiskScore !== a.maxRiskScore) return b.maxRiskScore - a.maxRiskScore;
      if (b.anomalyCount !== a.anomalyCount) return b.anomalyCount - a.anomalyCount;
      return b.activityCount - a.activityCount;
    });
  }, [blockedUsers, pipeline.alerts, pipeline.records]);

  const newAlertsCount = useMemo(
    () => pipeline.alerts.filter((a) => a.status === 'New').length,
    [pipeline.alerts]
  );

  if (!adminUser) {
    return <LoginScreen onLoginSuccess={(u) => setAdminUser(u)} />;
  }

  const currentNav = NAV_ITEMS.find((item) => item.id === activePage)!;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <span className="text-base font-bold text-slate-900 tracking-tight whitespace-nowrap">
            AnomalyGuard
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'alerts' && newAlertsCount > 0 && (
                  <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">
                    {newAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">{adminUser}</div>
            <div className="text-[11px] text-slate-500">Security Administrator</div>
          </div>
          <button
            type="button"
            onClick={() => setAdminUser(null)}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white h-full border-r border-slate-200 flex flex-col z-50">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <span className="text-base font-bold text-slate-900">AnomalyGuard</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'alerts' && newAlertsCount > 0 && (
                      <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">
                        {newAlertsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">{adminUser}</span>
              <button
                type="button"
                onClick={() => setAdminUser(null)}
                className="text-xs font-medium text-red-600 hover:text-red-700"
              >
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <span>AnomalyGuard</span>
                <span aria-hidden="true">/</span>
                <span className="text-slate-700 font-medium">{currentNav.label}</span>
              </div>
              <h1 className="text-lg font-bold text-slate-900 truncate">{currentNav.label}</h1>
            </div>
          </div>

          {/* Dataset Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRegenerateDataset}
              disabled={isTraining}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
              Regenerate dataset
            </button>

            <button
              type="button"
              onClick={() => exportDatasetToCSV(pipeline.records)}
              disabled={pipeline.records.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              Download dataset as CSV
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isTraining}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload your own CSV
            </button>
          </div>
        </header>

        {/* Dataset Action Feedback Banner */}
        {datasetNotice && (
          <div className="px-4 sm:px-6 pt-4">
            <div
              role={datasetNotice.type === 'error' ? 'alert' : 'status'}
              className={`px-4 py-3 rounded-xl border flex items-center justify-between gap-4 text-xs font-medium ${
                datasetNotice.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {datasetNotice.type === 'error' ? (
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-blue-600 shrink-0" />
                )}
                <span>{datasetNotice.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setDatasetNotice(null)}
                className="p-1 hover:bg-black/5 rounded cursor-pointer shrink-0"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activePage === 'dashboard' && (
            <DashboardPage
              records={pipeline.records}
              alerts={pipeline.alerts}
              blockedUsers={blockedUsers}
              onNavigateToAlerts={() => setActivePage('alerts')}
            />
          )}

          {activePage === 'training' && (
            <ModelTrainingPage
              config={modelConfig}
              onChangeConfig={setModelConfig}
              onTrainModel={handleTrainModel}
              isTraining={isTraining}
              trainingProgress={trainingProgress}
              metrics={pipeline.metrics}
              preprocessing={pipeline.preprocessing}
            />
          )}

          {activePage === 'detection' && (
            <LiveDetectionPage onAnalyzeSession={handleAnalyzeSession} />
          )}

          {activePage === 'alerts' && (
            <AlertsPage
              alerts={pipeline.alerts}
              onUpdateAlertStatus={handleUpdateAlertStatus}
              onBlockUserFromAlert={handleBlockUserFromAlert}
            />
          )}

          {activePage === 'users' && (
            <UsersPage users={usersSummary} onToggleBlockUser={handleToggleBlockUser} />
          )}

          {activePage === 'reports' && (
            <ReportsPage alerts={pipeline.alerts} users={usersSummary} />
          )}

          {activePage === 'architecture' && <ArchitecturePage />}
        </main>
      </div>
    </div>
  );
}
