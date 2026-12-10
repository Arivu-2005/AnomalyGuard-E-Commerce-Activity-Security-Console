import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ANOMALY_TYPE_LABELS, AlertItem, AlertStatus } from '../types';
import { AlertStatusBadge, RiskBadge } from '../components/RiskBadge';

interface AlertsPageProps {
  alerts: AlertItem[];
  onUpdateAlertStatus: (alertId: string, status: AlertStatus) => void;
  onBlockUserFromAlert: (alertId: string, userId: string) => void;
}

const FILTERS: ('All' | AlertStatus)[] = ['All', 'New', 'Reviewed', 'Blocked', 'Dismissed'];

export const AlertsPage: React.FC<AlertsPageProps> = ({
  alerts,
  onUpdateAlertStatus,
  onBlockUserFromAlert,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | AlertStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const statusCounts = useMemo(() => {
    const counts: Record<'All' | AlertStatus, number> = {
      All: alerts.length,
      New: 0,
      Reviewed: 0,
      Blocked: 0,
      Dismissed: 0,
    };
    for (const a of alerts) {
      counts[a.status] += 1;
    }
    return counts;
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...alerts]
      .filter((a) => {
        if (statusFilter !== 'All' && a.status !== statusFilter) return false;
        if (q) {
          const matchesUser = a.user_id.toLowerCase().includes(q);
          const matchesType = ANOMALY_TYPE_LABELS[a.anomaly_type].toLowerCase().includes(q);
          const matchesReason = a.reasons.some((r) => r.toLowerCase().includes(q));
          return matchesUser || matchesType || matchesReason;
        }
        return true;
      })
      .sort((a, b) => b.riskScore - a.riskScore);
  }, [alerts, statusFilter, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Filter Bar & Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                statusFilter === f
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f} ({statusCounts[f]})
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search user ID, type, or signal..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Alerts Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredAlerts.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-700">No matching alerts found</p>
            <p className="text-xs text-slate-500 mt-1">
              Try switching status filters or clearing your search query.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">User ID</th>
                  <th className="py-3 px-4">Anomaly Type</th>
                  <th className="py-3 px-4">Reasons</th>
                  <th className="py-3 px-4 text-right">Risk Score</th>
                  <th className="py-3 px-4">Risk Level</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredAlerts.map((alert) => (
                  <tr key={alert.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {new Date(alert.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {alert.user_id}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {ANOMALY_TYPE_LABELS[alert.anomaly_type]}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                      <span className="line-clamp-2">{alert.reasons.join(' · ')}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {alert.riskScore}
                    </td>
                    <td className="py-3 px-4">
                      <RiskBadge level={alert.riskLevel} />
                    </td>
                    <td className="py-3 px-4">
                      <AlertStatusBadge status={alert.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateAlertStatus(alert.id, 'Reviewed')}
                          disabled={alert.status === 'Reviewed'}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-md transition-colors cursor-pointer"
                        >
                          Review
                        </button>
                        <button
                          type="button"
                          onClick={() => onBlockUserFromAlert(alert.id, alert.user_id)}
                          disabled={alert.status === 'Blocked'}
                          className="px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-40 rounded-md transition-colors cursor-pointer"
                        >
                          Block user
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateAlertStatus(alert.id, 'Dismissed')}
                          disabled={alert.status === 'Dismissed'}
                          className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-40 rounded-md transition-colors cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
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
