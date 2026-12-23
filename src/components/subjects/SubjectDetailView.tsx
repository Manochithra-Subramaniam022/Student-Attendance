import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CalendarCheck,
  Check,
  FileText,
  Mail,
  Pencil,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { academicService } from '../../services/academicService';
import type { SubjectWithStats } from '../../hooks/useAcademicData';
import type { AttendanceRecord, AttendanceStatus, MarkRecord, MarkType } from '../../types/models';
import { StatusBadge } from '../common/StatusBadge';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface SubjectDetailViewProps {
  detail: SubjectWithStats;
  semesterName: string;
  onBack: () => void;
  onEditSubject: () => void;
  onDeleteSubject: () => void;
}

type DetailTab = 'attendance' | 'internal' | 'external' | 'info';

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const SubjectDetailView: React.FC<SubjectDetailViewProps> = ({
  detail,
  semesterName,
  onBack,
  onEditSubject,
  onDeleteSubject,
}) => {
  const { settings, showToast } = useApp();
  const { subject, stats, faculty, marks, attendanceRecords } = detail;

  const [tab, setTab] = useState<DetailTab>('attendance');

  // Quick attendance form inside subject
  const [attDate, setAttDate] = useState(getTodayDateString());
  const [attNote, setAttNote] = useState('');
  const [attSaving, setAttSaving] = useState(false);
  const [editingAtt, setEditingAtt] = useState<AttendanceRecord | null>(null);
  const [editAttDate, setEditAttDate] = useState('');
  const [editAttStatus, setEditAttStatus] = useState<AttendanceStatus>('present');
  const [editAttNote, setEditAttNote] = useState('');
  const [deleteAttTarget, setDeleteAttTarget] = useState<AttendanceRecord | null>(null);

  // Total Classes & Absent quick editor (stored as manualAttended = total - absent, manualAbsent = absent)
  const currentManualTotal = (subject.manualAttended ?? 0) + (subject.manualAbsent ?? 0);
  const currentManualAbsent = subject.manualAbsent ?? 0;
  const [totalInput, setTotalInput] = useState(String(currentManualTotal));
  const [absentInput, setAbsentInput] = useState(String(currentManualAbsent));

  const saveTotalAndAbsent = async (nextTotal: number, nextAbsent: number, toastMsg?: string) => {
    if (!subject.id) return;
    const safeTotal = Math.max(0, Math.floor(nextTotal));
    const safeAbsent = Math.max(0, Math.min(safeTotal, Math.floor(nextAbsent)));
    const nextAttended = safeTotal - safeAbsent;

    setTotalInput(String(safeTotal));
    setAbsentInput(String(safeAbsent));
    await academicService.updateSubject(subject.id, {
      manualAttended: nextAttended,
      manualAbsent: safeAbsent,
    });
    if (toastMsg) showToast(toastMsg);
  };

  const adjustPeriodCounter = async (field: 'total' | 'absent', delta: number) => {
    if (field === 'total') {
      const nextTotal = Math.max(0, currentManualTotal + delta);
      const nextAbsent = Math.min(currentManualAbsent, nextTotal);
      await saveTotalAndAbsent(nextTotal, nextAbsent, `Total classes: ${nextTotal}`);
    } else {
      const nextAbsent = Math.max(0, currentManualAbsent + delta);
      const nextTotal = Math.max(currentManualTotal, nextAbsent);
      await saveTotalAndAbsent(nextTotal, nextAbsent, `Absent: ${nextAbsent}`);
    }
  };

  // Marks modal (Internal or External)
  const [markModalOpen, setMarkModalOpen] = useState(false);
  const [markType, setMarkType] = useState<MarkType>('internal');
  const [editingMark, setEditingMark] = useState<MarkRecord | null>(null);
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState(getTodayDateString());
  const [score, setScore] = useState('');
  const [maxScore, setMaxScore] = useState('50');
  const [remarks, setRemarks] = useState('');
  const [markError, setMarkError] = useState('');
  const [markSaving, setMarkSaving] = useState(false);
  const [deleteMarkTarget, setDeleteMarkTarget] = useState<MarkRecord | null>(null);

  const internalMarks = useMemo(
    () => marks.filter((m) => (m.examType ?? 'external') === 'internal'),
    [marks]
  );
  const externalMarks = useMemo(
    () => marks.filter((m) => (m.examType ?? 'external') === 'external'),
    [marks]
  );

  const internalAvg = useMemo(() => {
    if (internalMarks.length === 0) return null;
    return (
      internalMarks.reduce((sum, m) => sum + (m.score / m.maxScore) * 100, 0) /
      internalMarks.length
    );
  }, [internalMarks]);

  const externalAvg = useMemo(() => {
    if (externalMarks.length === 0) return null;
    return (
      externalMarks.reduce((sum, m) => sum + (m.score / m.maxScore) * 100, 0) /
      externalMarks.length
    );
  }, [externalMarks]);

  const handleQuickMarkAttendance = async (status: AttendanceStatus) => {
    if (!subject.id || !attDate) return;
    setAttSaving(true);
    try {
      const existing = await academicService.findAttendanceBySubjectAndDate(subject.id, attDate);
      if (existing) {
        setEditingAtt(existing);
        setEditAttDate(existing.date);
        setEditAttStatus(status);
        setEditAttNote(attNote || existing.note);
        showToast(`Entry already exists for ${attDate}. Update it below.`, 'info');
        return;
      }
      await academicService.createAttendance({
        subjectId: subject.id,
        date: attDate,
        status,
        note: attNote,
      });
      setAttNote('');
      showToast(`Marked ${status} for ${attDate}.`);
    } finally {
      setAttSaving(false);
    }
  };

  const handleSaveManualBaseline = async () => {
    const total = Number(totalInput);
    const absent = Number(absentInput);
    if (!Number.isFinite(total) || total < 0 || !Number.isFinite(absent) || absent < 0) {
      showToast('Counts must be 0 or greater.', 'error');
      return;
    }
    if (absent > total) {
      showToast('Absent classes cannot exceed total classes.', 'error');
      return;
    }
    await saveTotalAndAbsent(total, absent, 'Total classes & absent updated.');
  };

  const handleSaveEditAtt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAtt?.id) return;
    try {
      await academicService.updateAttendance(editingAtt.id, {
        date: editAttDate,
        status: editAttStatus,
        note: editAttNote,
      });
      setEditingAtt(null);
      showToast('Attendance updated.');
    } catch {
      showToast('Another record already exists on that date.', 'error');
    }
  };

  const openAddMark = (type: MarkType) => {
    setEditingMark(null);
    setMarkType(type);
    setExamName('');
    setExamDate(getTodayDateString());
    setScore('');
    setMaxScore(type === 'internal' ? '25' : '100');
    setRemarks('');
    setMarkError('');
    setMarkModalOpen(true);
  };

  const openEditMark = (m: MarkRecord) => {
    setEditingMark(m);
    setMarkType(m.examType ?? 'external');
    setExamName(m.examName);
    setExamDate(m.examDate);
    setScore(String(m.score));
    setMaxScore(String(m.maxScore));
    setRemarks(m.remarks);
    setMarkError('');
    setMarkModalOpen(true);
  };

  const handleSaveMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.id) return;
    setMarkError('');

    const numScore = Number(score);
    const numMax = Number(maxScore);
    if (!examName.trim()) {
      setMarkError('Assessment name is required.');
      return;
    }
    if (!Number.isFinite(numMax) || numMax <= 0) {
      setMarkError('Maximum marks must be greater than 0.');
      return;
    }
    if (!Number.isFinite(numScore) || numScore < 0 || numScore > numMax) {
      setMarkError(`Marks must be between 0 and ${numMax}.`);
      return;
    }

    setMarkSaving(true);
    try {
      if (editingMark?.id) {
        await academicService.updateMark(editingMark.id, {
          examType: markType,
          examName,
          examDate,
          score: numScore,
          maxScore: numMax,
          remarks,
        });
        showToast('Mark updated.');
      } else {
        await academicService.createMark({
          subjectId: subject.id,
          examType: markType,
          examName,
          examDate,
          score: numScore,
          maxScore: numMax,
          remarks,
        });
        showToast(`${markType === 'internal' ? 'Internal' : 'External'} mark added.`);
      }
      setMarkModalOpen(false);
    } finally {
      setMarkSaving(false);
    }
  };

  const renderMarksList = (list: MarkRecord[], type: MarkType, avg: number | null) => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {type === 'internal' ? 'Internal Assessments' : 'External Examinations'} ({list.length})
          </p>
          <p className="mt-0.5 text-lg font-bold text-violet-600 dark:text-violet-400">
            {avg !== null ? `Avg ${avg.toFixed(1)}%` : 'No marks yet'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAddMark(type)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Add {type === 'internal' ? 'Internal' : 'External'} Mark
        </button>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-8 text-center text-xs text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/50">
          No {type} marks recorded for {subject.name} yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {list.map((m) => {
            const pct = (m.score / m.maxScore) * 100;
            return (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {m.examName}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {m.examDate || 'No date'}
                    {m.remarks ? ` · ${m.remarks}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {m.score} / {m.maxScore}
                    </p>
                    <p className="text-[11px] font-medium text-violet-600 dark:text-violet-400">
                      {pct.toFixed(1)}%
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditMark(m)}
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                      title="Edit mark"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteMarkTarget(m)}
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      title="Delete mark"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 rounded-lg border border-zinc-200 bg-white p-2 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {subject.code && (
                <span className="rounded-md bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                  {subject.code}
                </span>
              )}
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl dark:text-zinc-100">
                {subject.name}
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{semesterName}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEditSubject}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={onDeleteSubject}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-zinc-900 dark:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </div>

      {/* Sub-navigation Segmented Control */}
      <div className="grid grid-cols-4 gap-1 rounded-xl border border-zinc-200/80 bg-zinc-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-800/60">
        {(
          [
            { id: 'attendance', label: 'Attendance' },
            { id: 'internal', label: `Internal (${internalMarks.length})` },
            { id: 'external', label: `External (${externalMarks.length})` },
            { id: 'info', label: 'Info' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg py-2 text-[11px] font-medium transition-all sm:text-xs ${
              tab === item.id
                ? 'bg-white text-violet-700 shadow-xs dark:bg-zinc-900 dark:text-violet-300'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'attendance' && (
        <div className="space-y-4">
          {/* Summary Card */}
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.03)] sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <CalendarCheck className="h-4 w-4 text-violet-600" />
                Attendance Overview
              </h2>
              <StatusBadge level={stats.statusLevel} />
            </div>

            <div className="mt-3 flex flex-wrap items-baseline gap-3">
              <span className="text-3xl font-bold text-zinc-900 dark:text-zinc-100">
                {stats.totalConducted > 0 ? `${stats.percentage.toFixed(1)}%` : '—'}
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {stats.totalAttended} attended / {stats.totalConducted} conducted ({stats.totalAbsent}{' '}
                absent)
              </span>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all ${
                  stats.statusLevel === 'danger'
                    ? 'bg-red-500'
                    : stats.statusLevel === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, stats.percentage)}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-800/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Manual</p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {stats.manualAttended}/{stats.manualAttended + stats.manualAbsent}
                </p>
              </div>
              <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-800/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Tracked</p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {stats.trackedAttended}/{stats.trackedAttended + stats.trackedAbsent}
                </p>
              </div>
              <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-800/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Need ({settings.attendanceTarget}%)
                </p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {stats.classesNeeded === null
                    ? 'Unreachable'
                    : stats.classesNeeded > 0
                      ? `${stats.classesNeeded} classes`
                      : '0 (Met)'}
                </p>
              </div>
              <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-800/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Can Miss</p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {stats.maxMissable} classes
                </p>
              </div>
            </div>
          </div>

          {/* Quick Mark Attendance */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Quick Mark Attendance
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
              <input
                type="text"
                value={attNote}
                onChange={(e) => setAttNote(e.target.value)}
                placeholder="Optional note (e.g., Lab)"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={attSaving}
                onClick={() => handleQuickMarkAttendance('present')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Mark Present
              </button>
              <button
                type="button"
                disabled={attSaving}
                onClick={() => handleQuickMarkAttendance('absent')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 py-2.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                Mark Absent
              </button>
            </div>
          </div>

          {/* Total Classes & Absent (1-Tap Push Buttons + Exact Edit) */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Total Classes &amp; Absent
              </h3>
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Attended: {subject.manualAttended}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-violet-200/80 bg-violet-50/40 p-3 dark:border-violet-900/50 dark:bg-violet-950/20">
                <p className="text-[11px] font-medium text-violet-700 dark:text-violet-300">
                  Total Classes
                </p>
                <p className="mt-0.5 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                  {currentManualTotal}
                </p>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => adjustPeriodCounter('total', -1)}
                    disabled={currentManualTotal <= 0}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-semibold text-zinc-700 active:scale-95 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    -1
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustPeriodCounter('total', 1)}
                    className="flex-1 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white shadow-xs active:scale-95 hover:bg-violet-700"
                  >
                    +1 Total
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-red-200/80 bg-red-50/40 p-3 dark:border-red-900/50 dark:bg-red-950/20">
                <p className="text-[11px] font-medium text-red-700 dark:text-red-300">
                  Absent
                </p>
                <p className="mt-0.5 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                  {currentManualAbsent}
                </p>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => adjustPeriodCounter('absent', -1)}
                    disabled={currentManualAbsent <= 0}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-semibold text-zinc-700 active:scale-95 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    -1
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustPeriodCounter('absent', 1)}
                    className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-xs active:scale-95 hover:bg-red-700"
                  >
                    +1 Absent
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-3 sm:grid-cols-3 dark:border-zinc-800">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500">Total Classes</label>
                <input
                  type="number"
                  min={0}
                  value={totalInput}
                  onChange={(e) => setTotalInput(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500">Absent</label>
                <input
                  type="number"
                  min={0}
                  value={absentInput}
                  onChange={(e) => setAbsentInput(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div className="col-span-2 flex items-end sm:col-span-1">
                <button
                  type="button"
                  onClick={handleSaveManualBaseline}
                  className="w-full rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-700"
                >
                  Save Exact
                </button>
              </div>
            </div>
          </div>

          {/* History */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Attendance History ({attendanceRecords.length})
            </h3>
            {attendanceRecords.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                No individual class records logged yet.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {attendanceRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-100 px-3 py-2 text-xs dark:border-zinc-800"
                  >
                    <div>
                      <p className="font-medium text-zinc-800 dark:text-zinc-200">{rec.date}</p>
                      {rec.note && <p className="text-[11px] text-zinc-400">{rec.note}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          rec.status === 'present'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                        }`}
                      >
                        {rec.status === 'present' ? 'Present' : 'Absent'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAtt(rec);
                          setEditAttDate(rec.date);
                          setEditAttStatus(rec.status);
                          setEditAttNote(rec.note);
                        }}
                        className="rounded p-1 text-zinc-400 hover:text-zinc-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteAttTarget(rec)}
                        className="rounded p-1 text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'internal' && renderMarksList(internalMarks, 'internal', internalAvg)}
      {tab === 'external' && renderMarksList(externalMarks, 'external', externalAvg)}

      {tab === 'info' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <User className="h-4 w-4 text-violet-600" />
              Faculty Information
            </h2>
            {faculty ? (
              <div className="mt-3 space-y-1.5">
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {faculty.name}
                </p>
                <p className="text-xs text-violet-600 dark:text-violet-400">
                  {faculty.designation}
                </p>
                {faculty.email && (
                  <a
                    href={`mailto:${faculty.email}`}
                    className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-violet-600"
                  >
                    <Mail className="h-3 w-3" />
                    {faculty.email}
                  </a>
                )}
                {faculty.notes && (
                  <p className="mt-2 rounded-lg bg-zinc-50 p-2.5 text-xs text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300">
                    {faculty.notes}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-zinc-400">No faculty assigned to this subject.</p>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <FileText className="h-4 w-4 text-violet-600" />
              Academic Notes
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              {subject.description || 'No description or academic notes added yet.'}
            </p>
          </div>
        </div>
      )}

      {/* Add / Edit Mark Modal */}
      <Modal
        open={markModalOpen}
        onClose={() => setMarkModalOpen(false)}
        title={`${editingMark ? 'Edit' : 'Add'} ${
          markType === 'internal' ? 'Internal' : 'External'
        } Mark`}
      >
        <form onSubmit={handleSaveMark} className="space-y-4">
          {markError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {markError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Assessment Name *
            </label>
            <input
              type="text"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              placeholder={
                markType === 'internal'
                  ? 'e.g., Internal 1, Quiz 2, Assignment'
                  : 'e.g., End Semester Exam'
              }
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Date
            </label>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Marks Obtained *
              </label>
              <input
                type="number"
                step="any"
                min={0}
                value={score}
                onChange={(e) => setScore(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Maximum Marks *
              </label>
              <input
                type="number"
                step="any"
                min={1}
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                required
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Remarks (Optional)
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMarkModalOpen(false)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={markSaving}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50"
            >
              <Award className="h-3.5 w-3.5" />
              {markSaving ? 'Saving...' : 'Save Mark'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Attendance Modal */}
      <Modal
        open={Boolean(editingAtt)}
        onClose={() => setEditingAtt(null)}
        title="Edit Attendance"
      >
        <form onSubmit={handleSaveEditAtt} className="space-y-4">
          <input
            type="date"
            value={editAttDate}
            onChange={(e) => setEditAttDate(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setEditAttStatus('present')}
              className={`rounded-lg border py-2 text-xs font-medium ${
                editAttStatus === 'present'
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-zinc-200 text-zinc-600 dark:border-zinc-700'
              }`}
            >
              Present
            </button>
            <button
              type="button"
              onClick={() => setEditAttStatus('absent')}
              className={`rounded-lg border py-2 text-xs font-medium ${
                editAttStatus === 'absent'
                  ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                  : 'border-zinc-200 text-zinc-600 dark:border-zinc-700'
              }`}
            >
              Absent
            </button>
          </div>
          <input
            type="text"
            value={editAttNote}
            onChange={(e) => setEditAttNote(e.target.value)}
            placeholder="Note"
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingAtt(null)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white"
            >
              Update
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteAttTarget)}
        onClose={() => setDeleteAttTarget(null)}
        onConfirm={async () => {
          if (deleteAttTarget?.id) {
            await academicService.deleteAttendance(deleteAttTarget.id);
            setDeleteAttTarget(null);
            showToast('Attendance record deleted.');
          }
        }}
        title="Delete attendance record?"
        description={`Remove the ${deleteAttTarget?.status} record for ${deleteAttTarget?.date}?`}
        confirmLabel="Delete"
      />

      <ConfirmDialog
        open={Boolean(deleteMarkTarget)}
        onClose={() => setDeleteMarkTarget(null)}
        onConfirm={async () => {
          if (deleteMarkTarget?.id) {
            await academicService.deleteMark(deleteMarkTarget.id);
            setDeleteMarkTarget(null);
            showToast('Mark deleted.');
          }
        }}
        title={`Delete "${deleteMarkTarget?.examName}"?`}
        description="This mark record will be permanently removed."
        confirmLabel="Delete"
      />
    </div>
  );
};
