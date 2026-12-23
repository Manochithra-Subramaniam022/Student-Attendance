import React, { useMemo, useState } from 'react';
import {
  Plus,
  BookOpen,
  Search,
  Pencil,
  Trash2,
  ArrowLeft,
  User,
  CalendarCheck,
  Award,
  FileText,
  Mail,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { academicService } from '../services/academicService';
import type { Faculty, Semester, Subject } from '../types/models';
import type { SubjectWithStats } from '../hooks/useAcademicData';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';

interface SubjectsPageProps {
  activeSemester: Semester | null;
  subjectsWithStats: SubjectWithStats[];
  facultyList: Faculty[];
}

export const SubjectsPage: React.FC<SubjectsPageProps> = ({
  activeSemester,
  subjectsWithStats,
  facultyList,
}) => {
  const { selectedSubjectId, navigateTo, settings, showToast } = useApp();
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [facultyId, setFacultyId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [manualAttended, setManualAttended] = useState('0');
  const [manualAbsent, setManualAbsent] = useState('0');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const selectedDetail = useMemo(
    () => subjectsWithStats.find((s) => s.subject.id === selectedSubjectId) ?? null,
    [subjectsWithStats, selectedSubjectId]
  );

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return subjectsWithStats;
    return subjectsWithStats.filter(
      ({ subject, faculty }) =>
        subject.name.toLowerCase().includes(q) ||
        subject.code.toLowerCase().includes(q) ||
        (faculty?.name.toLowerCase().includes(q) ?? false)
    );
  }, [subjectsWithStats, searchQuery]);

  if (!activeSemester?.id) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No active semester"
        description="Create or select a semester first to manage subjects."
        actionLabel="Go to Semesters"
        onAction={() => navigateTo('semesters')}
      />
    );
  }

  const openCreateModal = () => {
    setEditingSubject(null);
    setName('');
    setCode('');
    setFacultyId('');
    setDescription('');
    setManualAttended('0');
    setManualAbsent('0');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (sub: Subject) => {
    setEditingSubject(sub);
    setName(sub.name);
    setCode(sub.code);
    setFacultyId(sub.facultyId ? String(sub.facultyId) : '');
    setDescription(sub.description);
    setManualAttended(String(sub.manualAttended ?? 0));
    setManualAbsent(String(sub.manualAbsent ?? 0));
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Subject name is required.');
      return;
    }
    const manAtt = Number(manualAttended);
    const manAbs = Number(manualAbsent);
    if (!Number.isFinite(manAtt) || manAtt < 0 || !Number.isFinite(manAbs) || manAbs < 0) {
      setFormError('Manual attendance counts must be 0 or greater.');
      return;
    }

    setSaving(true);
    try {
      if (editingSubject?.id) {
        await academicService.updateSubject(editingSubject.id, {
          name,
          code,
          facultyId: facultyId ? Number(facultyId) : null,
          description,
          manualAttended: Math.floor(manAtt),
          manualAbsent: Math.floor(manAbs),
        });
        showToast('Subject updated.');
      } else {
        await academicService.createSubject({
          semesterId: activeSemester.id!,
          name,
          code,
          facultyId: facultyId ? Number(facultyId) : null,
          description,
          manualAttended: Math.floor(manAtt),
          manualAbsent: Math.floor(manAbs),
        });
        showToast('Subject created.');
      }
      setModalOpen(false);
    } catch {
      setFormError('Failed to save subject.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await academicService.deleteSubject(deleteTarget.id);
      showToast(`Deleted ${deleteTarget.name}.`);
      if (selectedSubjectId === deleteTarget.id) {
        navigateTo('subjects', null);
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  // ---------------- SUBJECT DETAILS VIEW ----------------
  if (selectedDetail) {
    const { subject, stats, faculty, marks, attendanceRecords } = selectedDetail;
    const avgMarksPct =
      marks.length > 0
        ? marks.reduce((sum, m) => sum + (m.score / m.maxScore) * 100, 0) / marks.length
        : null;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo('subjects', null)}
              className="rounded-lg border border-zinc-200 bg-white p-2 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              aria-label="Back to subjects"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                {subject.code && (
                  <span className="rounded-md bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                    {subject.code}
                  </span>
                )}
                <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  {subject.name}
                </h1>
              </div>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {activeSemester.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditModal(subject)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(subject)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-zinc-900 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>

        {/* Overview Grid */}
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Attendance Overview */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-2 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <CalendarCheck className="h-4 w-4 text-violet-600" />
                Attendance Overview
              </h2>
              <StatusBadge level={stats.statusLevel} />
            </div>

            <div className="mt-4 flex flex-wrap items-baseline gap-4">
              <span className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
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

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Manual Baseline</p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {stats.manualAttended} / {stats.manualAttended + stats.manualAbsent}
                </p>
              </div>
              <div className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Tracked Logs</p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {stats.trackedAttended} / {stats.trackedAttended + stats.trackedAbsent}
                </p>
              </div>
              <div className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Need for {settings.attendanceTarget}%
                </p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {stats.classesNeeded === null
                    ? 'Unreachable'
                    : stats.classesNeeded > 0
                      ? `${stats.classesNeeded} classes`
                      : '0 (Met)'}
                </p>
              </div>
              <div className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Can Miss</p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {stats.maxMissable} classes
                </p>
              </div>
            </div>
          </div>

          {/* Faculty & Academic Notes */}
          <div className="space-y-4">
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
                      className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-violet-600 dark:text-zinc-400"
                    >
                      <Mail className="h-3 w-3" />
                      {faculty.email}
                    </a>
                  )}
                  {faculty.notes && (
                    <p className="mt-2 rounded-lg bg-zinc-50 p-2 text-xs text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300">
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
        </div>

        {/* Attendance History & External Marks */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Attendance History ({attendanceRecords.length})
              </h2>
              <button
                type="button"
                onClick={() => navigateTo('attendance')}
                className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400"
              >
                Manage Attendance
              </button>
            </div>
            {attendanceRecords.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                No individual class records logged yet.
              </p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {attendanceRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between rounded-lg border border-zinc-100 px-3 py-2 text-xs dark:border-zinc-800"
                  >
                    <div>
                      <p className="font-medium text-zinc-800 dark:text-zinc-200">{rec.date}</p>
                      {rec.note && <p className="text-[11px] text-zinc-400">{rec.note}</p>}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        rec.status === 'present'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                      }`}
                    >
                      {rec.status === 'present' ? 'Present' : 'Absent'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Award className="h-4 w-4 text-violet-600" />
                External Marks ({marks.length})
              </h2>
              {avgMarksPct !== null && (
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Avg: {avgMarksPct.toFixed(1)}%
                </span>
              )}
            </div>
            {marks.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                No external exam marks recorded for this subject.
              </p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {marks.map((m) => {
                  const pct = (m.score / m.maxScore) * 100;
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-lg border border-zinc-100 px-3 py-2 text-xs dark:border-zinc-800"
                    >
                      <div>
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">{m.examName}</p>
                        <p className="text-[11px] text-zinc-400">
                          {m.examDate}
                          {m.remarks ? ` · ${m.remarks}` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {m.score} / {m.maxScore}
                        </p>
                        <p className="text-[11px] text-violet-600 dark:text-violet-400">
                          {pct.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------------- SUBJECTS LIST VIEW ----------------
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Subjects
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Manage courses in {activeSemester.name}. Click a subject to view full details.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-violet-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Subject
        </button>
      </div>

      {subjectsWithStats.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by subject name, code, or faculty..."
            className="w-full rounded-lg border border-zinc-200 bg-white py-2 pr-3 pl-9 text-xs text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
      )}

      {subjectsWithStats.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No subjects in this semester"
          description="Add your courses with optional subject codes, assigned faculty, and manual attendance baselines."
          actionLabel="Add Subject"
          onAction={openCreateModal}
        />
      ) : filteredSubjects.length === 0 ? (
        <p className="py-8 text-center text-xs text-zinc-500">No subjects match "{searchQuery}".</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredSubjects.map(({ subject, stats, faculty, marks }) => (
            <div
              key={subject.id}
              onClick={() => navigateTo('subjects', subject.id!)}
              className="group cursor-pointer rounded-xl border border-zinc-200 bg-white p-4 transition-all hover:border-violet-300 hover:shadow-xs dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-violet-700"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {subject.code && (
                    <span className="inline-block rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                      {subject.code}
                    </span>
                  )}
                  <h3 className="mt-1 truncate text-sm font-semibold text-zinc-900 group-hover:text-violet-700 dark:text-zinc-100 dark:group-hover:text-violet-400">
                    {subject.name}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {faculty ? faculty.name : 'No faculty assigned'}
                  </p>
                </div>

                <div
                  className="flex items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => openEditModal(subject)}
                    className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    title="Edit subject"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(subject)}
                    className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                    title="Delete subject"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    Attendance ({stats.totalAttended}/{stats.totalConducted})
                  </span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {stats.totalConducted > 0 ? `${stats.percentage.toFixed(1)}%` : '—'}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${
                      stats.statusLevel === 'danger'
                        ? 'bg-red-500'
                        : stats.statusLevel === 'warning'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, stats.percentage)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <StatusBadge level={stats.statusLevel} />
                  <span className="text-[11px] text-zinc-400">{marks.length} exam(s)</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingSubject ? 'Edit Subject' : 'Add Subject'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Subject Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Data Structures & Algorithms"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Code
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g., CS301"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm uppercase text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Assigned Faculty
            </label>
            <select
              value={facultyId}
              onChange={(e) => setFacultyId(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value="">Unassigned</option>
              {facultyList.map((fac) => (
                <option key={fac.id} value={fac.id}>
                  {fac.name} ({fac.designation})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Manual Attended (Baseline)
              </label>
              <input
                type="number"
                min={0}
                value={manualAttended}
                onChange={(e) => setManualAttended(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Manual Absent (Baseline)
              </label>
              <input
                type="number"
                min={0}
                value={manualAbsent}
                onChange={(e) => setManualAbsent(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Description / Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Syllabus highlights, textbook, grading scheme..."
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingSubject ? 'Save Changes' : 'Add Subject'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={`Delete "${deleteTarget?.name}"?`}
        description="This will permanently delete the subject along with all its attendance logs and external examination marks."
        confirmLabel="Delete Subject"
        loading={deleting}
      />
    </div>
  );
};
