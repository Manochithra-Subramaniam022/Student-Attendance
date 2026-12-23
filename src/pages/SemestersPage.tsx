import React, { useMemo, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  Archive,
  ArchiveRestore,
  Pencil,
  Trash2,
  Layers,
  Calendar,
  ArrowLeft,
  BookOpen,
  ChevronRight,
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

interface SemestersPageProps {
  semesters: Semester[];
  subjectsWithStats: SubjectWithStats[];
  facultyList: Faculty[];
}

export const SemestersPage: React.FC<SemestersPageProps> = ({
  semesters,
  subjectsWithStats,
  facultyList,
}) => {
  const { activeSemesterId, setActiveSemesterId, showToast } = useApp();

  // Drill-down state: Semester -> Subject
  const [openedSemesterId, setOpenedSemesterId] = useState<number | null>(null);
  const [openedSubjectId, setOpenedSubjectId] = useState<number | null>(null);

  // Semester CRUD modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSemester, setEditingSemester] = useState<Semester | null>(null);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isCurrent, setIsCurrent] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete semester
  const [deleteTarget, setDeleteTarget] = useState<Semester | null>(null);
  const [deleteImpact, setDeleteImpact] = useState<{
    subjects: number;
    faculty: number;
    attendance: number;
    marks: number;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Subject CRUD modal inside opened semester
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subFacultyName, setSubFacultyName] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [subManTotal, setSubManTotal] = useState('0');
  const [subManAbs, setSubManAbs] = useState('0');
  const [subError, setSubError] = useState('');
  const [subSaving, setSubSaving] = useState(false);
  const [deleteSubTarget, setDeleteSubTarget] = useState<Subject | null>(null);

  const openedSemester = useMemo(
    () => semesters.find((s) => s.id === openedSemesterId) ?? null,
    [semesters, openedSemesterId]
  );

  const openedSubjectDetail = useMemo(
    () => subjectsWithStats.find((s) => s.subject.id === openedSubjectId) ?? null,
    [subjectsWithStats, openedSubjectId]
  );

  const openSemesterView = (sem: Semester) => {
    if (!sem.id) return;
    setActiveSemesterId(sem.id);
    setOpenedSemesterId(sem.id);
    setOpenedSubjectId(null);
  };

  const openCreateModal = () => {
    setEditingSemester(null);
    setName('');
    setStartDate('');
    setEndDate('');
    setIsCurrent(semesters.length === 0);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (sem: Semester) => {
    setEditingSemester(sem);
    setName(sem.name);
    setStartDate(sem.startDate);
    setEndDate(sem.endDate);
    setIsCurrent(sem.isCurrent);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Semester name is required.');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }

    setSaving(true);
    try {
      if (editingSemester?.id) {
        await academicService.updateSemester(editingSemester.id, {
          name,
          startDate,
          endDate,
          isCurrent,
        });
        if (isCurrent) setActiveSemesterId(editingSemester.id);
        showToast('Semester updated.');
      } else {
        const newId = await academicService.createSemester({
          name,
          startDate,
          endDate,
          isCurrent,
          isArchived: false,
        });
        setActiveSemesterId(newId);
        setOpenedSemesterId(newId);
        showToast('Semester created. Now add your subjects!');
      }
      setModalOpen(false);
    } catch {
      setFormError('Failed to save semester. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetCurrent = async (sem: Semester) => {
    if (!sem.id) return;
    await academicService.setCurrentSemester(sem.id);
    setActiveSemesterId(sem.id);
    showToast(`${sem.name} set as current semester.`);
  };

  const handleToggleArchive = async (sem: Semester) => {
    if (!sem.id) return;
    const nextArchived = !sem.isArchived;
    await academicService.updateSemester(sem.id, {
      isArchived: nextArchived,
      ...(nextArchived ? { isCurrent: false } : {}),
    });
    showToast(nextArchived ? `${sem.name} archived.` : `${sem.name} restored.`);
  };

  const requestDelete = async (sem: Semester) => {
    if (!sem.id) return;
    const impact = await academicService.getSemesterImpactCounts(sem.id);
    setDeleteImpact(impact);
    setDeleteTarget(sem);
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await academicService.deleteSemester(deleteTarget.id);
      if (openedSemesterId === deleteTarget.id) {
        setOpenedSemesterId(null);
        setOpenedSubjectId(null);
      }
      showToast(`Deleted ${deleteTarget.name} and its associated records.`);
      setDeleteTarget(null);
      setDeleteImpact(null);
    } finally {
      setDeleting(false);
    }
  };

  // Subject helpers inside opened semester
  const openCreateSubject = () => {
    setEditingSubject(null);
    setSubName('');
    setSubCode('');
    setSubFacultyName('');
    setSubDesc('');
    setSubManTotal('0');
    setSubManAbs('0');
    setSubError('');
    setSubModalOpen(true);
  };

  const openEditSubject = (sub: Subject) => {
    setEditingSubject(sub);
    setSubName(sub.name);
    setSubCode(sub.code);
    const matchedFac = facultyList.find((f) => f.id === sub.facultyId);
    setSubFacultyName(matchedFac?.name ?? '');
    setSubDesc(sub.description);
    setSubManTotal(String((sub.manualAttended ?? 0) + (sub.manualAbsent ?? 0)));
    setSubManAbs(String(sub.manualAbsent ?? 0));
    setSubError('');
    setSubModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openedSemester?.id) return;
    if (!subName.trim()) {
      setSubError('Subject name is required.');
      return;
    }
    const manTotal = Number(subManTotal);
    const manAbs = Number(subManAbs);
    if (!Number.isFinite(manTotal) || manTotal < 0 || !Number.isFinite(manAbs) || manAbs < 0) {
      setSubError('Total classes and absent counts must be 0 or greater.');
      return;
    }
    if (manAbs > manTotal) {
      setSubError('Absent classes cannot exceed total classes.');
      return;
    }
    const safeTotal = Math.floor(manTotal);
    const safeAbs = Math.floor(manAbs);
    const safeAtt = safeTotal - safeAbs;

    setSubSaving(true);
    try {
      const resolvedFacultyId = await academicService.resolveFacultyByName(
        openedSemester.id,
        subFacultyName
      );
      if (editingSubject?.id) {
        await academicService.updateSubject(editingSubject.id, {
          name: subName,
          code: subCode,
          facultyId: resolvedFacultyId,
          description: subDesc,
          manualAttended: safeAtt,
          manualAbsent: safeAbs,
        });
        showToast('Subject updated.');
      } else {
        const newSubId = await academicService.createSubject({
          semesterId: openedSemester.id,
          name: subName,
          code: subCode,
          facultyId: resolvedFacultyId,
          description: subDesc,
          manualAttended: safeAtt,
          manualAbsent: safeAbs,
        });
        setOpenedSubjectId(newSubId);
        showToast('Subject added.');
      }
      setSubModalOpen(false);
    } finally {
      setSubSaving(false);
    }
  };

  // ---------------- LEVEL 3: SUBJECT WORKSPACE (Attendance + Internal/External Marks) ----------------
  if (openedSemester && openedSubjectDetail) {
    return (
      <>
        <SubjectDetailView
          detail={openedSubjectDetail}
          semesterName={openedSemester.name}
          onBack={() => setOpenedSubjectId(null)}
          onEditSubject={() => openEditSubject(openedSubjectDetail.subject)}
          onDeleteSubject={() => setDeleteSubTarget(openedSubjectDetail.subject)}
        />
        <Modal
          open={subModalOpen}
          onClose={() => setSubModalOpen(false)}
          title={editingSubject ? 'Edit Subject' : 'Add Subject'}
        >
          <form onSubmit={handleSaveSubject} className="space-y-4">
            {subError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {subError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Subject Name *
                </label>
                <input
                  type="text"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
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
                  value={subCode}
                  onChange={(e) => setSubCode(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm uppercase dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Description / Notes
              </label>
              <textarea
                rows={3}
                value={subDesc}
                onChange={(e) => setSubDesc(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubModalOpen(false)}
                className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={subSaving}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white"
              >
                {subSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </Modal>
        <ConfirmDialog
          open={Boolean(deleteSubTarget)}
          onClose={() => setDeleteSubTarget(null)}
          onConfirm={async () => {
            if (deleteSubTarget?.id) {
              await academicService.deleteSubject(deleteSubTarget.id);
              setOpenedSubjectId(null);
              setDeleteSubTarget(null);
              showToast(`Deleted ${deleteSubTarget.name}.`);
            }
          }}
          title={`Delete "${deleteSubTarget?.name}"?`}
          description="This permanently deletes the subject along with its attendance and marks."
          confirmLabel="Delete Subject"
        />
      </>
    );
  }

  // ---------------- LEVEL 2: SEMESTER SUBJECTS VIEW ----------------
  if (openedSemester) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setOpenedSemesterId(null)}
              className="rounded-lg border border-zinc-200 bg-white p-2 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              aria-label="Back to semesters"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl dark:text-zinc-100">
                {openedSemester.name}
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tap any subject to manage its Attendance, Internal Marks, and External Marks.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateSubject}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-violet-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Subject
          </button>
        </div>

        {subjectsWithStats.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={`No subjects in ${openedSemester.name}`}
            description="Add a subject to start tracking its attendance, internal marks, and external marks."
            actionLabel="Add Subject"
            onAction={openCreateSubject}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {subjectsWithStats.map(({ subject, stats, marks }) => {
              const internalCount = marks.filter(
                (m) => (m.examType ?? 'external') === 'internal'
              ).length;
              const externalCount = marks.filter(
                (m) => (m.examType ?? 'external') === 'external'
              ).length;
              return (
                <div
                  key={subject.id}
                  onClick={() => setOpenedSubjectId(subject.id!)}
                  className="cursor-pointer rounded-xl border border-zinc-200 bg-white p-4 transition-all hover:border-violet-300 active:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-violet-700"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {subject.code && (
                        <span className="inline-block rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                          {subject.code}
                        </span>
                      )}
                      <h3 className="mt-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {subject.name}
                      </h3>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                  </div>

                  <div className="mt-3 space-y-2">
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
                      <span className="text-[11px] text-zinc-400">
                        {internalCount} int · {externalCount} ext
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Add Subject Modal inside Semester */}
        <Modal
          open={subModalOpen}
          onClose={() => setSubModalOpen(false)}
          title={editingSubject ? 'Edit Subject' : `Add Subject to ${openedSemester.name}`}
        >
          <form onSubmit={handleSaveSubject} className="space-y-4">
            {subError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {subError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Subject Name *
                </label>
                <input
                  type="text"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="e.g., Operating Systems"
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
                  value={subCode}
                  onChange={(e) => setSubCode(e.target.value)}
                  placeholder="CS401"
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
                list="sem-faculty-list"
                value={subFacultyName}
                onChange={(e) => setSubFacultyName(e.target.value)}
                placeholder="Type faculty name or pick from list"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
              <datalist id="sem-faculty-list">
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
                  value={subManTotal}
                  onChange={(e) => setSubManTotal(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Absent
                </label>
                <input
                  type="number"
                  min={0}
                  value={subManAbs}
                  onChange={(e) => setSubManAbs(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={subDesc}
                onChange={(e) => setSubDesc(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubModalOpen(false)}
                className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={subSaving}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white"
              >
                {subSaving ? 'Saving...' : 'Add Subject'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // ---------------- LEVEL 1: ALL SEMESTERS LIST ----------------
  const activeSemesters = semesters.filter((s) => !s.isArchived);
  const archivedSemesters = semesters.filter((s) => s.isArchived);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Semesters
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Tap any semester to open its subjects, attendance, and internal/external marks.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-violet-700"
        >
          <Plus className="h-3.5 w-3.5" />
          New Semester
        </button>
      </div>

      {semesters.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No semesters yet"
          description="Create your first semester (e.g., Fall 2026 or Semester 4) to start adding subjects, internal marks, and attendance."
          actionLabel="Create Semester"
          onAction={openCreateModal}
        />
      ) : (
        <div className="space-y-6">
          {activeSemesters.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activeSemesters.map((sem) => {
                const isViewing = sem.id === activeSemesterId;
                return (
                  <div
                    key={sem.id}
                    onClick={() => openSemesterView(sem)}
                    className={`flex cursor-pointer flex-col justify-between rounded-xl border bg-white p-4 transition-all hover:border-violet-300 active:bg-zinc-50 dark:bg-zinc-900 ${
                      isViewing
                        ? 'border-violet-400 ring-2 ring-violet-500/15 dark:border-violet-600'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {sem.name}
                          </h3>
                          {(sem.startDate || sem.endDate) && (
                            <p className="mt-1 flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                              <Calendar className="h-3 w-3" />
                              <span>
                                {sem.startDate || 'Start'} — {sem.endDate || 'End'}
                              </span>
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {sem.isCurrent && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Current
                            </span>
                          )}
                          <ChevronRight className="h-4 w-4 text-zinc-400" />
                        </div>
                      </div>
                    </div>

                    <div
                      className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openSemesterView(sem)}
                          className="rounded-md bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100 dark:bg-violet-950/50 dark:text-violet-300"
                        >
                          Open Subjects
                        </button>
                        {!sem.isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleSetCurrent(sem)}
                            className="rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          >
                            Set Current
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(sem)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                          title="Edit semester"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchive(sem)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                          title="Archive semester"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(sem)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          title="Delete semester"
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

          {archivedSemesters.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                Archived Semesters ({archivedSemesters.length})
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {archivedSemesters.map((sem) => (
                  <div
                    key={sem.id}
                    className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50"
                  >
                    <div>
                      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                        {sem.name}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {sem.startDate || '—'} to {sem.endDate || '—'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openSemesterView(sem)}
                        className="rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(sem)}
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-800"
                        title="Restore semester"
                      >
                        <ArchiveRestore className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDelete(sem)}
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        title="Delete semester"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Semester Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingSemester ? 'Edit Semester' : 'Create Semester'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {formError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Semester Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Semester 5 — Fall 2026"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={isCurrent}
              onChange={(e) => setIsCurrent(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-violet-600 focus:ring-violet-500"
            />
            Set as current active semester
          </label>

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
              {saving ? 'Saving...' : editingSemester ? 'Save Changes' : 'Create Semester'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={`Delete "${deleteTarget?.name}"?`}
        description="Deleting a semester permanently removes all subjects, attendance logs, marks, and faculty linked to it. This action cannot be undone."
        confirmLabel="Delete Semester"
        loading={deleting}
      >
        {deleteImpact && (
          <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            <p className="font-semibold">Records that will be deleted:</p>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              <li>{deleteImpact.subjects} subject(s)</li>
              <li>{deleteImpact.attendance} attendance record(s)</li>
              <li>{deleteImpact.marks} mark(s)</li>
              <li>{deleteImpact.faculty} faculty member(s)</li>
            </ul>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
};
