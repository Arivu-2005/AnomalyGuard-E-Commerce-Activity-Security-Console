import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ANOMALY_TYPE_LABELS, AlertItem, AnomalyType, RiskLevel, SessionRecord } from '../types';
import { AlertStatusBadge, RiskBadge } from '../components/RiskBadge';

interface DashboardPageProps {
  records: SessionRecord[];
  alerts: AlertItem[];
  blockedUsers: Set<string>;
  onNavigateToAlerts: () => void;
}

const RISK_COLORS: Record<RiskLevel, string> = {
  HIGH: '#DC2626',
  MEDIUM: '#D97706',
  LOW: '#16A34A',
};

const TYPE_COLORS: Record<string, string> = {
  account_takeover: '#2563EB',
  card_testing: '#0284C7',
  bot_fake_account: '#4F46E5',
  payment_fraud: '#0D9488',
  promo_abuse: '#D97706',
  normal: '#64748B',
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  records,
  alerts,
  blockedUsers,
  onNavigateToAlerts,
}) => {
  const totalActivities = records.length;
  const anomaliesDetected = alerts.length;
  const anomalyRate = totalActivities > 0 ? (anomaliesDetected / totalActivities) * 100 : 0;
  const newAlertsCount = alerts.filter((a) => a.status === 'New').length;
  const blockedUsersCount = blockedUsers.size;

  // Anomalies per day across observed dates
  const dailyData = useMemo(() => {
    const dayCounts = new Map<string, number>();
    for (const r of records) {
      const day = r.timestamp.slice(0, 10);
      if (!dayCounts.has(day)) dayCounts.set(day, 0);
    }
    for (const a of alerts) {
      const day = a.timestamp.slice(0, 10);
      dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);
    }
    return Array.from(dayCounts.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([date, count]) => ({
        date: date.slice(5), // MM-DD
        anomalies: count,
      }));
  }, [records, alerts]);

  // Pie chart: Alerts by risk level
  const riskPieData = useMemo(() => {
    const counts: Record<RiskLevel, number> = { HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const a of alerts) {
      counts[a.riskLevel] += 1;
    }
    return (['HIGH', 'MEDIUM', 'LOW'] as RiskLevel[])
      .map((level) => ({
        name: level,
        value: counts[level],
        color: RISK_COLORS[level],
      }))
      .filter((d) => d.value > 0);
  }, [alerts]);

  // Pie chart: Alerts by anomaly type
  const typePieData = useMemo(() => {
    const counts = new Map<AnomalyType, number>();
    for (const a of alerts) {
      counts.set(a.anomaly_type, (counts.get(a.anomaly_type) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([type, count]) => ({
      name: ANOMALY_TYPE_LABELS[type] ?? type,
      key: type,
      value: count,
      color: TYPE_COLORS[type] ?? '#2563EB',
    }));
  }, [alerts]);

  const latestAlerts = useMemo(() => {
    return [...alerts]
      .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
      .slice(0, 8);
  }, [alerts]);

  const kpis = [
    {
      label: 'Total Activities',
      value: totalActivities.toLocaleString(),
      subtext: 'Sessions analyzed',
    },
    {
      label: 'Anomalies Detected',
      value: anomaliesDetected.toLocaleString(),
      subtext: 'Flagged by model',
    },
    {
      label: 'Anomaly Rate',
      value: `${anomalyRate.toFixed(2)}%`,
      subtext: 'Share of traffic',
    },
    {
      label: 'New Alerts',
      value: newAlertsCount.toLocaleString(),
      subtext: 'Pending triage',
    },
    {
      label: 'Blocked Users',
      value: blockedUsersCount.toLocaleString(),
      subtext: 'Restricted accounts',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
          >
            <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
            <span className="text-2xl font-bold text-slate-900 tabular-nums mt-2">
              {kpi.value}
            </span>
            <span className="text-xs text-slate-400 mt-1">{kpi.subtext}</span>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Daily Trend */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Anomalies Detected per Day</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Daily volume of anomalous sessions flagged across the active window
            </p>
          </div>
          {dailyData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              No session data available
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="anomalies" name="Anomalies" fill="#2563EB" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Pie: Risk Level */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Alerts by Risk Level</h3>
            <p className="text-xs text-slate-500 mt-0.5">Severity distribution</p>
          </div>
          {riskPieData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              No alerts detected
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={riskPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="46%"
                    innerRadius={45}
                    outerRadius={74}
                    paddingAngle={2}
                  >
                    {riskPieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Pie: Anomaly Type */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Alerts by Anomaly Type</h3>
            <p className="text-xs text-slate-500 mt-0.5">Attack vector breakdown</p>
          </div>
          {typePieData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              No alerts detected
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={typePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="46%"
                    innerRadius={45}
                    outerRadius={74}
                    paddingAngle={2}
                  >
                    {typePieData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Latest 8 Alerts Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Latest Security Alerts</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Most recent 8 anomalous sessions surfaced by Isolation Forest
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToAlerts}
            className="px-3 py-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            View all alerts
          </button>
        </div>

        {latestAlerts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No alerts generated for the current dataset and contamination threshold.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">User ID</th>
                  <th className="py-2.5 px-4">Anomaly Type</th>
                  <th className="py-2.5 px-4">Primary Signal</th>
                  <th className="py-2.5 px-4 text-right">Risk Score</th>
                  <th className="py-2.5 px-4">Risk Level</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {latestAlerts.map((alert) => (
                  <tr key={alert.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {new Date(alert.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {alert.user_id}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                      {ANOMALY_TYPE_LABELS[alert.anomaly_type]}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {alert.reasons[0] ?? 'Anomalous activity pattern'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {alert.riskScore}
                    </td>
                    <td className="py-2.5 px-4">
                      <RiskBadge level={alert.riskLevel} />
                    </td>
                    <td className="py-2.5 px-4">
                      <AlertStatusBadge status={alert.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
