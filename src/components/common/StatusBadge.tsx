import React from 'react';
import type { AttendanceStatusLevel } from '../../utils/attendanceCalculations';

interface StatusBadgeProps {
  level: AttendanceStatusLevel;
  label?: string;
}

const STYLES: Record<AttendanceStatusLevel, string> = {
  danger: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/60',
  warning:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60',
  safe: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60',
  empty:
    'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
};

const DEFAULT_LABELS: Record<AttendanceStatusLevel, string> = {
  danger: 'Below Target',
  warning: 'On Track',
  safe: 'Safe',
  empty: 'No Classes',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ level, label }) => {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${STYLES[level]}`}
    >
      {label ?? DEFAULT_LABELS[level]}
    </span>
  );
};
