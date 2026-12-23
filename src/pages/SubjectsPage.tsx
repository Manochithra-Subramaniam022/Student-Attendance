import React, { useMemo, useState } from 'react';
import {
  Plus,
  BookOpen,
  Search,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { academicService } from '../services/academicService';
import type { Faculty, Semester, Subject } from '../types/models';
import type { SubjectWithStats } from '../hooks/useAcademicData';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { SubjectDetailView } from '../components/subjects/SubjectDetailView';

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
  const { selectedSubjectId, navigateTo, showToast } = useApp();
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [facultyName, setFacultyName] = useState('');
  const [description, setDescription] = useState('');
  const [manualTotal, setManualTotal] = useState('0');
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
    setFacultyName('');
    setDescription('');
    setManualTotal('0');
    setManualAbsent('0');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (sub: Subject) => {
    setEditingSubject(sub);
    setName(sub.name);
    setCode(sub.code);
    const matchedFac = facultyList.find((f) => f.id === sub.facultyId);
    setFacultyName(matchedFac?.name ?? '');
    setDescription(sub.description);
    setManualTotal(String((sub.manualAttended ?? 0) + (sub.manualAbsent ?? 0)));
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
    const manTotal = Number(manualTotal);
    const manAbs = Number(manualAbsent);
    if (!Number.isFinite(manTotal) || manTotal < 0 || !Number.isFinite(manAbs) || manAbs < 0) {
      setFormError('Total classes and absent counts must be 0 or greater.');
      return;
    }
    if (manAbs > manTotal) {
      setFormError('Absent classes cannot exceed total classes.');
      return;
    }
    const safeTotal = Math.floor(manTotal);
    const safeAbs = Math.floor(manAbs);
    const safeAtt = safeTotal - safeAbs;

    setSaving(true);
    try {
      const resolvedFacultyId = await academicService.resolveFacultyByName(
        activeSemester.id!,
        facultyName
      );
      if (editingSubject?.id) {
        await academicService.updateSubject(editingSubject.id, {
          name,
          code,
          facultyId: resolvedFacultyId,
          description,
          manualAttended: safeAtt,
          manualAbsent: safeAbs,
        });
        showToast('Subject updated.');
      } else {
        await academicService.createSubject({
          semesterId: activeSemester.id!,
          name,
          code,
          facultyId: resolvedFacultyId,
          description,
          manualAttended: safeAtt,
          manualAbsent: safeAbs,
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
    return (
      <>
        <SubjectDetailView
          detail={selectedDetail}
          semesterName={activeSemester.name}
          onBack={() => navigateTo('subjects', null)}
          onEditSubject={() => openEditModal(selectedDetail.subject)}
          onDeleteSubject={() => setDeleteTarget(selectedDetail.subject)}
        />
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
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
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
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm uppercase dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Assigned Faculty
              </label>
              <input
                type="text"
                list="subjects-faculty-list-edit"
                value={facultyName}
                onChange={(e) => setFacultyName(e.target.value)}
                placeholder="Type faculty name or pick from list"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
              <datalist id="subjects-faculty-list-edit">
                {facultyList.map((fac) => (
                  <option key={fac.id} value={fac.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Description / Notes
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </Modal>
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          title={`Delete "${deleteTarget?.name}"?`}
          description="This will permanently delete the subject along with all its attendance logs and marks."
          confirmLabel="Delete Subject"
          loading={deleting}
        />
      </>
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
            <input
              type="text"
              list="subjects-faculty-list"
              value={facultyName}
              onChange={(e) => setFacultyName(e.target.value)}
              placeholder="Type faculty name or pick from list"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <datalist id="subjects-faculty-list">
              {facultyList.map((fac) => (
                <option key={fac.id} value={fac.name} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Total Classes
              </label>
              <input
                type="number"
                min={0}
                value={manualTotal}
                onChange={(e) => setManualTotal(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Absent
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
