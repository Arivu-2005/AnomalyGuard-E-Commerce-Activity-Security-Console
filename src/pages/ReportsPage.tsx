import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import { ANOMALY_TYPE_LABELS, AlertItem, AlertStatus, UserSummary } from '../types';
import { exportAlertsToCSV } from '../ml/dataGenerator';
import { AlertStatusBadge, RiskBadge } from '../components/RiskBadge';

interface ReportsPageProps {
  alerts: AlertItem[];
  users: UserSummary[];
}

const STATUS_ORDER: AlertStatus[] = ['New', 'Reviewed', 'Blocked', 'Dismissed'];

export const ReportsPage: React.FC<ReportsPageProps> = ({ alerts, users }) => {
  const statusSummary = useMemo(() => {
    const total = alerts.length;
    return STATUS_ORDER.map((status) => {
      const matching = alerts.filter((a) => a.status === status);
      const count = matching.length;
      const share = total > 0 ? (count / total) * 100 : 0;
      const avgRisk =
        count > 0 ? matching.reduce((acc, a) => acc + a.riskScore, 0) / count : 0;
      return { status, count, share, avgRisk };
    });
  }, [alerts]);

  const topSuspiciousUsers = useMemo(() => {
    return [...users]
      .filter((u) => u.anomalyCount > 0)
      .sort((a, b) => {
        if (b.maxRiskScore !== a.maxRiskScore) return b.maxRiskScore - a.maxRiskScore;
        return b.anomalyCount - a.anomalyCount;
      })
      .slice(0, 10);
  }, [users]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Security Audit & Export Reports</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Consolidated alert triage breakdown and highest-risk customer accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportAlertsToCSV(alerts)}
          disabled={alerts.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download alerts CSV
        </button>
      </div>

      {/* Table 1: Alerts by Status */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h4 className="text-sm font-semibold text-slate-900">Alerts by Triage Status</h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Summary distribution across {alerts.length.toLocaleString()} total alerts
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Alert Count</th>
                <th className="py-3 px-4 text-right">Share of Alerts</th>
                <th className="py-3 px-4 text-right">Average Risk Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {statusSummary.map((row) => (
                <tr key={row.status} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <AlertStatusBadge status={row.status} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {row.count.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                    {row.share.toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-900 tabular-nums">
                    {row.count > 0 ? row.avgRisk.toFixed(1) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table 2: Top 10 Suspicious Users */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h4 className="text-sm font-semibold text-slate-900">Top 10 Suspicious Users</h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Ranked by peak Isolation Forest risk score and anomaly frequency
          </p>
        </div>
        {topSuspiciousUsers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No suspicious users detected in the current dataset.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">User ID</th>
                  <th className="py-3 px-4">Primary Threat</th>
                  <th className="py-3 px-4 text-right">Total Sessions</th>
                  <th className="py-3 px-4 text-right">Anomalies</th>
                  <th className="py-3 px-4 text-right">Max Risk Score</th>
                  <th className="py-3 px-4">Risk Level</th>
                  <th className="py-3 px-4">Account State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {topSuspiciousUsers.map((u, idx) => (
                  <tr key={u.user_id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                      {u.user_id}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {ANOMALY_TYPE_LABELS[u.primaryThreat]}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {u.activityCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {u.anomalyCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {u.maxRiskScore}
                    </td>
                    <td className="py-3 px-4">
                      <RiskBadge level={u.riskLevel} />
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border ${
                          u.isBlocked
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {u.isBlocked ? 'Blocked' : 'Active'}
                      </span>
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
