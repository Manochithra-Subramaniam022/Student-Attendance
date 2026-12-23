import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Check,
  X,
  Pencil,
  Trash2,
  Sliders,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { academicService } from '../services/academicService';
import type { AttendanceRecord, AttendanceStatus, Semester } from '../types/models';
import type { SubjectWithStats } from '../hooks/useAcademicData';
import { computeSubjectAttendance } from '../utils/attendanceCalculations';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';

interface AttendancePageProps {
  activeSemester: Semester | null;
  subjectsWithStats: SubjectWithStats[];
  attendanceRecords: AttendanceRecord[];
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const AttendancePage: React.FC<AttendancePageProps> = ({
  activeSemester,
  subjectsWithStats,
  attendanceRecords,
}) => {
  const { navigateTo, settings, showToast } = useApp();
  const [mode, setMode] = useState<'individual' | 'manual'>('individual');

  // Individual logging form
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayDateString());
  const [status, setStatus] = useState<AttendanceStatus>('present');
  const [note, setNote] = useState('');
  const [duplicateRecord, setDuplicateRecord] = useState<AttendanceRecord | null>(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Filter for log history
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');

  // Edit record modal
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState<AttendanceStatus>('present');
  const [editNote, setEditNote] = useState('');
  const [editError, setEditError] = useState('');

  // Delete record confirmation
  const [deleteTarget, setDeleteTarget] = useState<AttendanceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Total Classes & Absent draft state keyed by subjectId
  const [manualDrafts, setManualDrafts] = useState<
    Record<number, { total: string; absent: string }>
  >({});

  const effectiveSubjectId = useMemo(() => {
    if (
      selectedSubjectId &&
      subjectsWithStats.some((s) => String(s.subject.id) === selectedSubjectId)
    ) {
      return Number(selectedSubjectId);
    }
    return subjectsWithStats[0]?.subject.id ?? null;
  }, [selectedSubjectId, subjectsWithStats]);

  const subjectMap = useMemo(() => {
    const map = new Map<number, SubjectWithStats>();
    for (const item of subjectsWithStats) {
      if (item.subject.id !== undefined) map.set(item.subject.id, item);
    }
    return map;
  }, [subjectsWithStats]);

  const sortedHistory = useMemo(() => {
    const filtered =
      filterSubjectId === 'all'
        ? attendanceRecords
        : attendanceRecords.filter((r) => String(r.subjectId) === filterSubjectId);
    return [...filtered].sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceRecords, filterSubjectId]);

  if (!activeSemester?.id) {
    return (
      <EmptyState
        icon={CalendarCheck}
        title="No active semester"
        description="Create or select a semester first to track attendance."
        actionLabel="Go to Semesters"
        onAction={() => navigateTo('semesters')}
      />
    );
  }

  if (subjectsWithStats.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No subjects in this semester"
        description="Add at least one subject before logging attendance."
        actionLabel="Add Subject"
        onAction={() => navigateTo('subjects')}
      />
    );
  }

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setDuplicateRecord(null);

    if (!effectiveSubjectId) {
      setFormError('Please select a subject.');
      return;
    }
    if (!date) {
      setFormError('Please select a date.');
      return;
    }

    setSubmitting(true);
    try {
      const existing = await academicService.findAttendanceBySubjectAndDate(
        effectiveSubjectId,
        date
      );
      if (existing) {
        setDuplicateRecord(existing);
        return;
      }

      await academicService.createAttendance({
        subjectId: effectiveSubjectId,
        date,
        status,
        note,
      });
      setNote('');
      showToast(`Marked ${status} for ${date}.`);
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_ATTENDANCE_DATE') {
        const existing = await academicService.findAttendanceBySubjectAndDate(
          effectiveSubjectId,
          date
        );
        if (existing) setDuplicateRecord(existing);
      } else {
        setFormError('Failed to save attendance record.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (rec: AttendanceRecord) => {
    setEditingRecord(rec);
    setEditDate(rec.date);
    setEditStatus(rec.status);
    setEditNote(rec.note);
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord?.id) return;
    setEditError('');
    try {
      await academicService.updateAttendance(editingRecord.id, {
        date: editDate,
        status: editStatus,
        note: editNote,
      });
      setEditingRecord(null);
      setDuplicateRecord(null);
      showToast('Attendance record updated.');
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_ATTENDANCE_DATE') {
        setEditError('Another record already exists for this subject on that date.');
      } else {
        setEditError('Failed to update attendance record.');
      }
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await academicService.deleteAttendance(deleteTarget.id);
      showToast('Attendance record deleted.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveManual = async (subjectId: number, fallbackTotal: number, fallbackAbs: number) => {
    const draft = manualDrafts[subjectId];
    const total = Number(draft?.total ?? fallbackTotal);
    const abs = Number(draft?.absent ?? fallbackAbs);

    if (!Number.isFinite(total) || total < 0 || !Number.isFinite(abs) || abs < 0) {
      showToast('Counts must be 0 or greater.', 'error');
      return;
    }
    if (abs > total) {
      showToast('Absent classes cannot exceed total classes.', 'error');
      return;
    }

    const safeTotal = Math.floor(total);
    const safeAbs = Math.floor(abs);
    await academicService.updateSubject(subjectId, {
      manualAttended: safeTotal - safeAbs,
      manualAbsent: safeAbs,
    });
    showToast('Total classes & absent saved.');
  };

  const handleStepManual = async (
    subjectId: number,
    currentAtt: number,
    currentAbs: number,
    field: 'total' | 'absent',
    delta: number
  ) => {
    const currentTotal = currentAtt + currentAbs;
    const nextTotal =
      field === 'total'
        ? Math.max(0, currentTotal + delta)
        : Math.max(currentTotal, currentAbs + delta);
    const nextAbs =
      field === 'absent'
        ? Math.max(0, currentAbs + delta)
        : Math.min(currentAbs, nextTotal);

    setManualDrafts((prev) => ({
      ...prev,
      [subjectId]: { total: String(nextTotal), absent: String(nextAbs) },
    }));

    await academicService.updateSubject(subjectId, {
      manualAttended: nextTotal - nextAbs,
      manualAbsent: nextAbs,
    });
    showToast(
      field === 'total' ? `Total classes: ${nextTotal}` : `Absent: ${nextAbs}`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Attendance
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Track individual classes or update manual baselines. Target: {settings.attendanceTarget}%
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid w-full grid-cols-2 rounded-lg border border-zinc-200 bg-white p-1 sm:inline-flex sm:w-auto dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setMode('individual')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors sm:py-1.5 ${
              mode === 'individual'
                ? 'bg-violet-600 text-white'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            <CalendarCheck className="h-3.5 w-3.5" />
            Individual
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors sm:py-1.5 ${
              mode === 'manual'
                ? 'bg-violet-600 text-white'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Manual Totals
          </button>
        </div>
      </div>

      {mode === 'individual' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Mark Attendance Form */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Mark Class Attendance
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Log a single class session. Duplicate entries for the same subject and date are prevented.
            </p>

            <form onSubmit={handleLogSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  {formError}
                </div>
              )}

              {duplicateRecord && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-2">
                      <p>
                        An entry already exists for this subject on <strong>{duplicateRecord.date}</strong>{' '}
                        ({duplicateRecord.status}).
                      </p>
                      <button
                        type="button"
                        onClick={() => openEditModal(duplicateRecord)}
                        className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-700"
                      >
                        Edit Existing Entry
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Subject
                </label>
                <select
                  value={effectiveSubjectId ?? ''}
                  onChange={(e) => {
                    setSelectedSubjectId(e.target.value);
                    setDuplicateRecord(null);
                  }}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  {subjectsWithStats.map(({ subject }) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.code ? `${subject.code} — ` : ''}
                      {subject.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Date
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setDuplicateRecord(null);
                  }}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Status
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStatus('present')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-3 text-xs font-medium transition-colors sm:py-2 ${
                      status === 'present'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Present
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('absent')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-3 text-xs font-medium transition-colors sm:py-2 ${
                      status === 'absent'
                        ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                        : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <X className="h-3.5 w-3.5" />
                    Absent
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g., Lab session, medical leave..."
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-violet-700 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save Attendance'}
              </button>
            </form>
          </div>

          {/* Attendance History */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Tracked Class History ({sortedHistory.length})
              </h2>
              <select
                value={filterSubjectId}
                onChange={(e) => setFilterSubjectId(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-700 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <option value="all">All Subjects</option>
                {subjectsWithStats.map(({ subject }) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.code ? `${subject.code} — ` : ''}
                    {subject.name}
                  </option>
                ))}
              </select>
            </div>

            {sortedHistory.length === 0 ? (
              <p className="py-12 text-center text-xs text-zinc-400">
                No individual attendance records logged yet.
              </p>
            ) : (
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {sortedHistory.map((rec) => {
                  const sub = subjectMap.get(rec.subjectId)?.subject;
                  return (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-zinc-100 px-3 py-2.5 dark:border-zinc-800"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {sub?.name ?? 'Unknown Subject'}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              rec.status === 'present'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                            }`}
                          >
                            {rec.status === 'present' ? 'Present' : 'Absent'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {rec.date}
                          {rec.note ? ` · ${rec.note}` : ''}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(rec)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                          title="Edit record"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          title="Delete record"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Method A: Manual Attendance Totals */
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3.5 text-xs text-violet-900 dark:border-violet-900/60 dark:bg-violet-950/30 dark:text-violet-200">
            <strong>Manual Baseline vs. Tracked Logs:</strong> Manual counts represent prior or
            bulk-entered classes. Individual class logs are added on top of this baseline without
            double counting.
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {subjectsWithStats.map(({ subject, stats, attendanceRecords: subRecords }) => {
              const sid = subject.id!;
              const savedTotal = (subject.manualAttended ?? 0) + (subject.manualAbsent ?? 0);
              const savedAbs = subject.manualAbsent ?? 0;
              const draft = manualDrafts[sid] ?? {
                total: String(savedTotal),
                absent: String(savedAbs),
              };
              const draftTotalNum = Math.max(0, Number(draft.total) || 0);
              const draftAbsNum = Math.max(0, Math.min(draftTotalNum, Number(draft.absent) || 0));
              const previewStats = computeSubjectAttendance(
                {
                  manualAttended: Math.max(0, draftTotalNum - draftAbsNum),
                  manualAbsent: draftAbsNum,
                },
                subRecords,
                settings.attendanceTarget
              );
              const isDirty =
                Number(draft.total) !== savedTotal || Number(draft.absent) !== savedAbs;

              return (
                <div
                  key={sid}
                  className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {subject.name}
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Tracked logs: {stats.trackedAttended} present, {stats.trackedAbsent} absent
                      </p>
                    </div>
                    <StatusBadge level={previewStats.statusLevel} />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleStepManual(
                          sid,
                          subject.manualAttended,
                          subject.manualAbsent,
                          'total',
                          1
                        )
                      }
                      className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white active:scale-95 hover:bg-violet-700"
                    >
                      +1 Total Class
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleStepManual(
                          sid,
                          subject.manualAttended,
                          subject.manualAbsent,
                          'absent',
                          1
                        )
                      }
                      className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white active:scale-95 hover:bg-red-700"
                    >
                      +1 Absent
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                        Total Classes
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={draft.total}
                        onChange={(e) =>
                          setManualDrafts((prev) => ({
                            ...prev,
                            [sid]: { ...draft, total: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                        Absent
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={draft.absent}
                        onChange={(e) =>
                          setManualDrafts((prev) => ({
                            ...prev,
                            [sid]: { ...draft, absent: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                    <div>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        Combined:{' '}
                        {previewStats.totalConducted > 0
                          ? `${previewStats.percentage.toFixed(1)}%`
                          : '—'}
                      </span>
                      <span className="ml-1.5 text-zinc-500 dark:text-zinc-400">
                        ({previewStats.totalAttended}/{previewStats.totalConducted})
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!isDirty}
                      onClick={() => handleSaveManual(sid, savedTotal, savedAbs)}
                      className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Attendance Intelligence */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Subject-wise Attendance Intelligence
        </h2>

        {/* Mobile Card View */}
        <div className="space-y-2.5 md:hidden">
          {subjectsWithStats.map(({ subject, stats }) => (
            <div
              key={subject.id}
              className="rounded-lg border border-zinc-100 bg-zinc-50/60 p-3 dark:border-zinc-800 dark:bg-zinc-800/40"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {subject.name}
                </span>
                <StatusBadge level={stats.statusLevel} />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-300">
                <span>
                  {stats.totalAttended}/{stats.totalConducted} attended ({stats.totalAbsent} absent)
                </span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {stats.totalConducted > 0 ? `${stats.percentage.toFixed(1)}%` : '—'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px]">
                {stats.totalConducted === 0 ? (
                  <span className="text-zinc-400">No classes conducted</span>
                ) : stats.statusLevel === 'danger' ? (
                  <span className="font-medium text-red-600 dark:text-red-400">
                    {stats.classesNeeded === null
                      ? 'Target 100% unreachable'
                      : `Attend ${stats.classesNeeded} consecutive class${
                          stats.classesNeeded === 1 ? '' : 'es'
                        } for ${settings.attendanceTarget}%`}
                  </span>
                ) : (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    Can miss {stats.maxMissable} class{stats.maxMissable === 1 ? '' : 'es'}
                  </span>
                )}
              </p>
            </div>
          ))}
        </div>

        {/* Desktop Table View */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th className="py-2.5 pr-4 font-medium">Subject</th>
                <th className="px-3 py-2.5 font-medium">Attended / Total</th>
                <th className="px-3 py-2.5 font-medium">Absent</th>
                <th className="px-3 py-2.5 font-medium">Percentage</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="py-2.5 pl-3 font-medium">Guidance ({settings.attendanceTarget}%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {subjectsWithStats.map(({ subject, stats }) => (
                <tr key={subject.id}>
                  <td className="py-2.5 pr-4 font-medium text-zinc-900 dark:text-zinc-100">
                    {subject.name}
                  </td>
                  <td className="px-3 py-2.5 text-zinc-600 dark:text-zinc-300">
                    {stats.totalAttended} / {stats.totalConducted}
                  </td>
                  <td className="px-3 py-2.5 text-zinc-600 dark:text-zinc-300">
                    {stats.totalAbsent}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">
                    {stats.totalConducted > 0 ? `${stats.percentage.toFixed(1)}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge level={stats.statusLevel} />
                  </td>
                  <td className="py-2.5 pl-3 text-zinc-600 dark:text-zinc-300">
                    {stats.totalConducted === 0 ? (
                      <span className="text-zinc-400">No classes conducted</span>
                    ) : stats.statusLevel === 'danger' ? (
                      <span className="text-red-600 dark:text-red-400">
                        {stats.classesNeeded === null
                          ? 'Target 100% unreachable'
                          : `Attend ${stats.classesNeeded} consecutive class${
                              stats.classesNeeded === 1 ? '' : 'es'
                            }`}
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Can miss {stats.maxMissable} class{stats.maxMissable === 1 ? '' : 'es'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Attendance Modal */}
      <Modal
        open={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        title="Edit Attendance Record"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {editError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Date
            </label>
            <input
              type="date"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEditStatus('present')}
                className={`rounded-lg border py-2 text-xs font-medium ${
                  editStatus === 'present'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'
                }`}
              >
                Present
              </button>
              <button
                type="button"
                onClick={() => setEditStatus('absent')}
                className={`rounded-lg border py-2 text-xs font-medium ${
                  editStatus === 'absent'
                    ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                    : 'border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'
                }`}
              >
                Absent
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Note
            </label>
            <input
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingRecord(null)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700"
            >
              Update Record
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete attendance record?"
        description={`Remove the ${deleteTarget?.status} record for ${deleteTarget?.date}?`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
};
