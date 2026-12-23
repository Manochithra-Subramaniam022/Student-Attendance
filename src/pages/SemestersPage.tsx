import React, { useState } from 'react';
import {
  Plus,
  CheckCircle2,
  Archive,
  ArchiveRestore,
  Pencil,
  Trash2,
  Layers,
  Calendar,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { academicService } from '../services/academicService';
import type { Semester } from '../types/models';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';

interface SemestersPageProps {
  semesters: Semester[];
}

export const SemestersPage: React.FC<SemestersPageProps> = ({ semesters }) => {
  const { activeSemesterId, setActiveSemesterId, showToast } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSemester, setEditingSemester] = useState<Semester | null>(null);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isCurrent, setIsCurrent] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Semester | null>(null);
  const [deleteImpact, setDeleteImpact] = useState<{
    subjects: number;
    faculty: number;
    attendance: number;
    marks: number;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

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
        if (isCurrent || semesters.length === 0) {
          setActiveSemesterId(newId);
        }
        showToast('Semester created.');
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
      showToast(`Deleted ${deleteTarget.name} and its associated records.`);
      setDeleteTarget(null);
      setDeleteImpact(null);
    } finally {
      setDeleting(false);
    }
  };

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
            Organize your academic terms. Switching semesters isolates subjects, attendance, faculty, and marks.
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
          description="Create your first semester (e.g., Fall 2026 or Semester 4) to start adding subjects and tracking attendance."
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
                    className={`flex flex-col justify-between rounded-xl border bg-white p-4 transition-all dark:bg-zinc-900 ${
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
                        <div className="flex flex-wrap gap-1">
                          {sem.isCurrent && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Current
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                      <div className="flex items-center gap-1.5">
                        {!isViewing ? (
                          <button
                            type="button"
                            onClick={() => sem.id && setActiveSemesterId(sem.id)}
                            className="rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                          >
                            Switch
                          </button>
                        ) : (
                          <span className="px-1 text-[11px] font-medium text-violet-600 dark:text-violet-400">
                            Viewing
                          </span>
                        )}
                        {!sem.isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleSetCurrent(sem)}
                            className="rounded-md px-2 py-1 text-xs font-medium text-violet-600 transition-colors hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-950/40"
                          >
                            Set Current
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(sem)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                          title="Edit semester"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchive(sem)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                          title="Archive semester"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(sem)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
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
                        onClick={() => sem.id && setActiveSemesterId(sem.id)}
                        className="rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        View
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

      {/* Create / Edit Modal */}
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
        description="Deleting a semester permanently removes all subjects, attendance logs, external marks, and faculty linked to it. This action cannot be undone."
        confirmLabel="Delete Semester"
        loading={deleting}
      >
        {deleteImpact && (
          <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            <p className="font-semibold">Records that will be deleted:</p>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              <li>{deleteImpact.subjects} subject(s)</li>
              <li>{deleteImpact.attendance} attendance record(s)</li>
              <li>{deleteImpact.marks} external mark(s)</li>
              <li>{deleteImpact.faculty} faculty member(s)</li>
            </ul>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
};
