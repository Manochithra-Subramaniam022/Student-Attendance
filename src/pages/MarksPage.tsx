import React, { useMemo, useState } from 'react';
import { Plus, Award, Pencil, Trash2, BookOpen, Download } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { academicService } from '../services/academicService';
import type { MarkRecord, MarkType, Semester, Subject } from '../types/models';
import { buildCsv, downloadTextFile } from '../utils/exportUtils';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';

interface MarksPageProps {
  activeSemester: Semester | null;
  subjects: Subject[];
  marksRecords: MarkRecord[];
}

export const MarksPage: React.FC<MarksPageProps> = ({
  activeSemester,
  subjects,
  marksRecords,
}) => {
  const { navigateTo, showToast } = useApp();
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [filterType, setFilterType] = useState<'all' | MarkType>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MarkRecord | null>(null);
  const [subjectId, setSubjectId] = useState<string>('');
  const [examType, setExamType] = useState<MarkType>('external');
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState('');
  const [score, setScore] = useState('');
  const [maxScore, setMaxScore] = useState('100');
  const [remarks, setRemarks] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MarkRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const subjectMap = useMemo(() => {
    const map = new Map<number, Subject>();
    for (const s of subjects) {
      if (s.id !== undefined) map.set(s.id, s);
    }
    return map;
  }, [subjects]);

  const filteredMarks = useMemo(() => {
    const list = marksRecords.filter((m) => {
      const matchSub = filterSubjectId === 'all' || String(m.subjectId) === filterSubjectId;
      const matchType = filterType === 'all' || (m.examType ?? 'external') === filterType;
      return matchSub && matchType;
    });
    return [...list].sort((a, b) => b.examDate.localeCompare(a.examDate));
  }, [marksRecords, filterSubjectId, filterType]);

  const stats = useMemo(() => {
    if (filteredMarks.length === 0) {
      return { count: 0, highestPct: 0, averagePct: 0 };
    }
    const pcts = filteredMarks.map((m) => (m.score / m.maxScore) * 100);
    const highestPct = Math.max(...pcts);
    const averagePct = pcts.reduce((a, b) => a + b, 0) / pcts.length;
    return { count: filteredMarks.length, highestPct, averagePct };
  }, [filteredMarks]);

  const chartData = useMemo(() => {
    return [...filteredMarks]
      .reverse()
      .map((m) => ({
        name: m.examName.length > 14 ? `${m.examName.slice(0, 14)}…` : m.examName,
        percentage: Number(((m.score / m.maxScore) * 100).toFixed(1)),
        subject: subjectMap.get(m.subjectId)?.code || subjectMap.get(m.subjectId)?.name || '',
      }));
  }, [filteredMarks, subjectMap]);

  if (!activeSemester?.id) {
    return (
      <EmptyState
        icon={Award}
        title="No active semester"
        description="Create or select a semester first to record external examination marks."
        actionLabel="Go to Semesters"
        onAction={() => navigateTo('semesters')}
      />
    );
  }

  if (subjects.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No subjects in this semester"
        description="Add subjects before recording external examination marks."
        actionLabel="Add Subject"
        onAction={() => navigateTo('subjects')}
      />
    );
  }

  const openCreate = () => {
    setEditing(null);
    setSubjectId(
      filterSubjectId !== 'all' ? filterSubjectId : String(subjects[0]?.id ?? '')
    );
    setExamType(filterType === 'internal' ? 'internal' : 'external');
    setExamName('');
    setExamDate(new Date().toISOString().slice(0, 10));
    setScore('');
    setMaxScore(filterType === 'internal' ? '25' : '100');
    setRemarks('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (m: MarkRecord) => {
    setEditing(m);
    setSubjectId(String(m.subjectId));
    setExamType(m.examType ?? 'external');
    setExamName(m.examName);
    setExamDate(m.examDate);
    setScore(String(m.score));
    setMaxScore(String(m.maxScore));
    setRemarks(m.remarks);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const sid = Number(subjectId);
    const numScore = Number(score);
    const numMax = Number(maxScore);

    if (!sid) {
      setFormError('Please select a subject.');
      return;
    }
    if (!examName.trim()) {
      setFormError('Examination name is required.');
      return;
    }
    if (!Number.isFinite(numMax) || numMax <= 0) {
      setFormError('Maximum marks must be greater than 0.');
      return;
    }
    if (!Number.isFinite(numScore) || numScore < 0 || numScore > numMax) {
      setFormError(`Marks obtained must be between 0 and ${numMax}.`);
      return;
    }

    setSaving(true);
    try {
      if (editing?.id) {
        await academicService.updateMark(editing.id, {
          subjectId: sid,
          examType,
          examName,
          examDate,
          score: numScore,
          maxScore: numMax,
          remarks,
        });
        showToast('Mark updated.');
      } else {
        await academicService.createMark({
          subjectId: sid,
          examType,
          examName,
          examDate,
          score: numScore,
          maxScore: numMax,
          remarks,
        });
        showToast('Mark recorded.');
      }
      setModalOpen(false);
    } catch {
      setFormError('Failed to save external mark.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await academicService.deleteMark(deleteTarget.id);
      showToast('Mark record deleted.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    const csv = buildCsv(
      ['Subject', 'Code', 'Exam Name', 'Exam Date', 'Score', 'Max Marks', 'Percentage', 'Remarks'],
      filteredMarks.map((m) => {
        const sub = subjectMap.get(m.subjectId);
        return [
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
    downloadTextFile(`external-marks-${activeSemester.name.replace(/\s+/g, '-')}.csv`, csv, 'text/csv');
    showToast('External marks CSV exported.');
  };

  const livePercentage =
    Number(maxScore) > 0 && score !== '' && Number.isFinite(Number(score))
      ? ((Number(score) / Number(maxScore)) * 100).toFixed(1)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            External Marks
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Record exams with custom maximum marks and track performance in {activeSemester.name}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {filteredMarks.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-violet-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Marks
          </button>
        </div>
      </div>

      {/* Filter & Type Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={filterSubjectId}
          onChange={(e) => setFilterSubjectId(e.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 focus:border-violet-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
        >
          <option value="all">All Subjects ({subjects.length})</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code ? `${s.code} — ` : ''}
              {s.name}
            </option>
          ))}
        </select>

        <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {(['all', 'internal', 'external'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors ${
                filterType === t
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {filteredMarks.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No external marks recorded"
          description="Add midterm, final, or practical examination scores to visualize your academic performance."
          actionLabel="Record Marks"
          onAction={openCreate}
        />
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-[11px] text-zinc-500 sm:text-xs dark:text-zinc-400">Assessments</p>
              <p className="mt-1 text-lg font-bold text-zinc-900 sm:text-2xl dark:text-zinc-100">
                {stats.count}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-[11px] text-zinc-500 sm:text-xs dark:text-zinc-400">Highest</p>
              <p className="mt-1 text-lg font-bold text-emerald-600 sm:text-2xl dark:text-emerald-400">
                {stats.highestPct.toFixed(1)}%
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-[11px] text-zinc-500 sm:text-xs dark:text-zinc-400">Average</p>
              <p className="mt-1 text-lg font-bold text-violet-600 sm:text-2xl dark:text-violet-400">
                {stats.averagePct.toFixed(1)}%
              </p>
            </div>
          </div>

          {/* Performance Chart */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-4 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Assessment Performance (%)
            </h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71717a' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#71717a' }} />
                  <Tooltip
                    formatter={(value: number) => [`${value}%`, 'Percentage']}
                    contentStyle={{
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                      borderColor: '#e4e4e7',
                    }}
                  />
                  <Bar dataKey="percentage" fill="#7c3aed" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Assessment History */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Assessment History
            </h2>

            {/* Mobile Card View */}
            <div className="space-y-2.5 md:hidden">
              {filteredMarks.map((m) => {
                const sub = subjectMap.get(m.subjectId);
                const pct = (m.score / m.maxScore) * 100;
                return (
                  <div
                    key={m.id}
                    className="rounded-lg border border-zinc-100 bg-zinc-50/60 p-3 dark:border-zinc-800 dark:bg-zinc-800/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {m.examName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {sub?.name ?? 'Unknown'} · {m.examDate || 'No date'}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {m.score} / {m.maxScore}
                        </p>
                        <p className="text-[11px] font-medium text-violet-600 dark:text-violet-400">
                          {pct.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-zinc-200/60 pt-2 dark:border-zinc-700/60">
                      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {m.remarks || 'No remarks'}
                      </p>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700 dark:hover:bg-zinc-700"
                          title="Edit mark"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(m)}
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

            {/* Desktop Table View */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th className="py-2.5 pr-4 font-medium">Subject</th>
                    <th className="px-3 py-2.5 font-medium">Examination</th>
                    <th className="px-3 py-2.5 font-medium">Date</th>
                    <th className="px-3 py-2.5 font-medium">Marks</th>
                    <th className="px-3 py-2.5 font-medium">Percentage</th>
                    <th className="px-3 py-2.5 font-medium">Remarks</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredMarks.map((m) => {
                    const sub = subjectMap.get(m.subjectId);
                    const pct = (m.score / m.maxScore) * 100;
                    return (
                      <tr key={m.id}>
                        <td className="py-2.5 pr-4 font-medium text-zinc-900 dark:text-zinc-100">
                          {sub?.name ?? 'Unknown'}
                        </td>
                        <td className="px-3 py-2.5 text-zinc-700 dark:text-zinc-300">
                          {m.examName}
                        </td>
                        <td className="px-3 py-2.5 text-zinc-500 dark:text-zinc-400">
                          {m.examDate || '—'}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                          {m.score} / {m.maxScore}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-violet-600 dark:text-violet-400">
                          {pct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2.5 text-zinc-500 dark:text-zinc-400">
                          {m.remarks || '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(m)}
                              className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                              title="Edit mark"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(m)}
                              className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                              title="Delete mark"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Add / Edit Marks Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit External Mark' : 'Record External Mark'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {formError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Subject *
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              required
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code ? `${s.code} — ` : ''}
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Mark Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setExamType('internal')}
                className={`rounded-lg border py-2 text-xs font-medium ${
                  examType === 'internal'
                    ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                    : 'border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'
                }`}
              >
                Internal
              </button>
              <button
                type="button"
                onClick={() => setExamType('external')}
                className={`rounded-lg border py-2 text-xs font-medium ${
                  examType === 'external'
                    ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                    : 'border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'
                }`}
              >
                External
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Examination Name *
              </label>
              <input
                type="text"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                placeholder="e.g., End Semester Exam"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Examination Date
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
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
                placeholder="e.g., 58"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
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
                placeholder="e.g., 75 or 150"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                required
              />
            </div>
          </div>

          {livePercentage !== null && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Calculated percentage:{' '}
              <strong className="text-violet-600 dark:text-violet-400">{livePercentage}%</strong>
            </p>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Remarks (Optional)
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g., Distinction, good practical score"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Marks'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={`Delete "${deleteTarget?.examName}"?`}
        description="This examination mark record will be permanently removed."
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
};
