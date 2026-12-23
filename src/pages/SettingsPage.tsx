import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  Trash2,
  Sun,
  Moon,
  Monitor,
  Smartphone,
  ShieldCheck,
  FileSpreadsheet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { academicService } from '../services/academicService';
import {
  buildCsv,
  downloadTextFile,
  validateBackupPayload,
  type BackupValidationResult,
} from '../utils/exportUtils';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, showToast, canInstallPwa, promptInstallPwa, isOnline } =
    useApp();

  const [targetInput, setTargetInput] = useState(String(settings.attendanceTarget));
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pendingRestore, setPendingRestore] = useState<BackupValidationResult | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetInput);
    if (!Number.isFinite(num) || num < 1 || num > 100) {
      showToast('Attendance target must be between 1% and 100%.', 'error');
      return;
    }
    updateSettings({ attendanceTarget: Math.round(num * 10) / 10 });
    showToast(`Attendance target set to ${Math.round(num * 10) / 10}%.`);
  };

  const handleExportJson = async () => {
    const payload = await academicService.exportBackup(settings);
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `manos-tracker-backup-${dateTag}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    showToast('JSON backup downloaded.');
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validation = validateBackupPayload(parsed);
      if (!validation.valid) {
        showToast(validation.error ?? 'Invalid backup file.', 'error');
        return;
      }
      setPendingRestore(validation);
    } catch {
      showToast('Could not parse JSON backup file.', 'error');
    }
  };

  const confirmRestore = async () => {
    if (!pendingRestore?.payload) return;
    setRestoring(true);
    try {
      await academicService.importBackup(pendingRestore.payload);
      if (pendingRestore.payload.settings) {
        updateSettings(pendingRestore.payload.settings);
        setTargetInput(String(pendingRestore.payload.settings.attendanceTarget));
      }
      setPendingRestore(null);
      showToast('Backup restored successfully.');
    } catch {
      showToast('Failed to restore backup.', 'error');
    } finally {
      setRestoring(false);
    }
  };

  const handleExportAllAttendanceCsv = async () => {
    const { subjects, attendance, semesters } = await academicService.getAllForCsv();
    const subMap = new Map(subjects.map((s) => [s.id, s]));
    const semMap = new Map(semesters.map((s) => [s.id, s]));

    const csv = buildCsv(
      ['Semester', 'Subject', 'Code', 'Date', 'Status', 'Note'],
      attendance.map((a) => {
        const sub = subMap.get(a.subjectId);
        const sem = sub ? semMap.get(sub.semesterId) : undefined;
        return [sem?.name ?? '', sub?.name ?? '', sub?.code ?? '', a.date, a.status, a.note];
      })
    );
    downloadTextFile(
      `manos-tracker-attendance-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv'
    );
    showToast('Attendance CSV exported.');
  };

  const handleExportAllMarksCsv = async () => {
    const { subjects, marks, semesters } = await academicService.getAllForCsv();
    const subMap = new Map(subjects.map((s) => [s.id, s]));
    const semMap = new Map(semesters.map((s) => [s.id, s]));

    const csv = buildCsv(
      ['Semester', 'Subject', 'Code', 'Exam Name', 'Exam Date', 'Score', 'Max Marks', 'Percentage', 'Remarks'],
      marks.map((m) => {
        const sub = subMap.get(m.subjectId);
        const sem = sub ? semMap.get(sub.semesterId) : undefined;
        return [
          sem?.name ?? '',
          sub?.name ?? '',
          sub?.code ?? '',
          m.examName,
          m.examDate,
          m.score,
          m.maxScore,
          `${((m.score / m.maxScore) * 100).toFixed(2)}%`,
          m.remarks,
        ];
      })
    );
    downloadTextFile(
      `manos-tracker-marks-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv'
    );
    showToast('External marks CSV exported.');
  };

  const confirmClearAll = async () => {
    setClearing(true);
    try {
      await academicService.clearAllData();
      setClearConfirmOpen(false);
      showToast('All local academic data cleared.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Settings &amp; Backup
        </h1>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          Configure attendance targets, appearance, offline backups, and local storage.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Attendance Target */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Attendance Target
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Used across all analytics to calculate classes needed and safe absences.
          </p>
          <form onSubmit={handleSaveTarget} className="mt-4 flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={100}
              step="0.5"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              className="w-28 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <span className="text-sm text-zinc-500">%</span>
            <button
              type="submit"
              className="ml-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700"
            >
              Save Target
            </button>
          </form>
        </div>

        {/* Appearance */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Appearance</h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Choose light, dark, or match your system preference.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = settings.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSettings({ theme: opt.id })}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium transition-colors ${
                    active
                      ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                      : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Backup & Restore */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Backup &amp; Restore (JSON)
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Export all semesters, subjects, attendance, faculty, and marks as a portable JSON file.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-700"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON Backup
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON Backup
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>

          <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
            <p className="mb-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Spreadsheet Exports (CSV)
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportAllAttendanceCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Attendance CSV
              </button>
              <button
                type="button"
                onClick={handleExportAllMarksCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Marks CSV
              </button>
            </div>
          </div>
        </div>

        {/* PWA & App Info */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Application &amp; Offline Status
          </h2>
          <div className="mt-3 space-y-2.5 text-xs text-zinc-600 dark:text-zinc-300">
            <div className="flex items-center justify-between">
              <span>Network Status</span>
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {isOnline ? 'Online' : 'Offline (Local Mode)'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Storage Engine</span>
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                SQLite (WASM · On-Device)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Version</span>
              <span className="font-medium text-zinc-900 dark:text-zinc-100">1.0.0</span>
            </div>
          </div>

          {canInstallPwa ? (
            <button
              type="button"
              onClick={promptInstallPwa}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-violet-700"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Install mano's tracker App
            </button>
          ) : (
            <div className="mt-4 rounded-lg border border-zinc-100 bg-zinc-50 p-3 text-[11px] leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-300">
              <p className="font-semibold text-zinc-800 dark:text-zinc-200">Install on Phone</p>
              <p className="mt-1">
                <strong>Android:</strong> Tap ⋮ menu → <em>Install app</em>.
              </p>
              <p>
                <strong>iPhone:</strong> Open in Safari → Share (□↑) → <em>Add to Home Screen</em>.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Danger Zone */}
      <div className="rounded-xl border border-red-200 bg-red-50/40 p-5 dark:border-red-900/50 dark:bg-red-950/20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-red-700 dark:text-red-400">Danger Zone</h2>
            <p className="mt-0.5 text-xs text-red-600/80 dark:text-red-300/80">
              Permanently erase all semesters, subjects, attendance logs, marks, and faculty from this device.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setClearConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All Data
          </button>
        </div>
      </div>

      {/* Restore Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onClose={() => setPendingRestore(null)}
        onConfirm={confirmRestore}
        title="Restore from backup?"
        description="Restoring this backup will replace all existing academic records on this device. Make sure you have exported your current data if needed."
        confirmLabel="Replace & Restore"
        destructive={false}
        loading={restoring}
      >
        {pendingRestore?.summary && (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            <p className="font-semibold">Backup contents:</p>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              <li>{pendingRestore.summary.semesters} semester(s)</li>
              <li>{pendingRestore.summary.subjects} subject(s)</li>
              <li>{pendingRestore.summary.attendance} attendance record(s)</li>
              <li>{pendingRestore.summary.marks} external mark(s)</li>
              <li>{pendingRestore.summary.faculty} faculty member(s)</li>
            </ul>
          </div>
        )}
      </ConfirmDialog>

      {/* Clear All Confirmation */}
      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={confirmClearAll}
        title="Clear all academic data?"
        description="This will permanently delete every semester, subject, attendance log, external mark, and faculty record stored in SQLite. This cannot be undone."
        confirmLabel="Erase Everything"
        loading={clearing}
      />
    </div>
  );
};
