import React from 'react';
import { AlertStatus, RiskLevel } from '../types';

export const RiskBadge: React.FC<{ level: RiskLevel }> = ({ level }) => {
  const styles: Record<RiskLevel, string> = {
    LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
    HIGH: 'bg-red-50 text-red-700 border-red-200',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded border whitespace-nowrap ${styles[level]}`}
    >
      {level}
    </span>
  );
};

export const AlertStatusBadge: React.FC<{ status: AlertStatus }> = ({ status }) => {
  const styles: Record<AlertStatus, string> = {
    New: 'bg-blue-50 text-blue-700 border-blue-200',
    Reviewed: 'bg-slate-100 text-slate-700 border-slate-200',
    Blocked: 'bg-red-50 text-red-700 border-red-200',
    Dismissed: 'bg-slate-50 text-slate-500 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap ${styles[status]}`}
    >
      {status}
    </span>
  );
};
