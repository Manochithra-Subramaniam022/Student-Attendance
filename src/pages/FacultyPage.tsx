import React, { useState } from 'react';
import { Plus, Users, Mail, Pencil, Trash2, BookOpen } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { academicService } from '../services/academicService';
import type { Faculty, Semester, Subject } from '../types/models';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';

interface FacultyPageProps {
  activeSemester: Semester | null;
  facultyList: Faculty[];
  subjects: Subject[];
}

export const FacultyPage: React.FC<FacultyPageProps> = ({
  activeSemester,
  facultyList,
  subjects,
}) => {
  const { navigateTo, showToast } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Faculty | null>(null);
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [assignedSubjectId, setAssignedSubjectId] = useState<string>('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Faculty | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (!activeSemester?.id) {
    return (
      <EmptyState
        icon={Users}
        title="No active semester"
        description="Create or select a semester first to manage faculty members."
        actionLabel="Go to Semesters"
        onAction={() => navigateTo('semesters')}
      />
    );
  }

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDesignation('');
    setEmail('');
    setNotes('');
    setAssignedSubjectId('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (fac: Faculty) => {
    setEditing(fac);
    setName(fac.name);
    setDesignation(fac.designation);
    setEmail(fac.email);
    setNotes(fac.notes);
    const currentAssigned = subjects.find((s) => s.facultyId === fac.id);
    setAssignedSubjectId(currentAssigned?.id ? String(currentAssigned.id) : '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Faculty name is required.');
      return;
    }
    if (!designation.trim()) {
      setFormError('Designation is required.');
      return;
    }

    setSaving(true);
    try {
      let facultyId: number;
      if (editing?.id) {
        await academicService.updateFaculty(editing.id, {
          name,
          designation,
          email,
          notes,
        });
        facultyId = editing.id;
        showToast('Faculty updated.');
      } else {
        facultyId = await academicService.createFaculty({
          semesterId: activeSemester.id!,
          name,
          designation,
          email,
          notes,
        });
        showToast('Faculty member added.');
      }

      if (assignedSubjectId) {
        await academicService.updateSubject(Number(assignedSubjectId), { facultyId });
      }

      setModalOpen(false);
    } catch {
      setFormError('Failed to save faculty details.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await academicService.deleteFaculty(deleteTarget.id);
      showToast(`Removed ${deleteTarget.name}.`);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Faculty
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Manage instructors and subjects handled in {activeSemester.name}.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-violet-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Faculty
        </button>
      </div>

      {facultyList.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No faculty added yet"
          description="Keep track of your professors, their designations, contact emails, and office hour notes."
          actionLabel="Add Faculty"
          onAction={openCreate}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {facultyList.map((fac) => {
            const handledSubjects = subjects.filter((s) => s.facultyId === fac.id);
            return (
              <div
                key={fac.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {fac.name}
                      </h3>
                      <p className="text-xs text-violet-600 dark:text-violet-400">
                        {fac.designation}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(fac)}
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        title="Edit faculty"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(fac)}
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        title="Delete faculty"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {fac.email && (
                    <a
                      href={`mailto:${fac.email}`}
                      className="inline-flex items-center gap-1.5 text-xs text-zinc-600 hover:text-violet-600 dark:text-zinc-400 dark:hover:text-violet-400"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>{fac.email}</span>
                    </a>
                  )}

                  {fac.notes && (
                    <p className="rounded-lg bg-zinc-50 p-2.5 text-xs leading-relaxed text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300">
                      {fac.notes}
                    </p>
                  )}
                </div>

                <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <p className="mb-1.5 text-[11px] font-medium text-zinc-400">
                    Subjects Handled ({handledSubjects.length})
                  </p>
                  {handledSubjects.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {handledSubjects.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => navigateTo('subjects', sub.id!)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 hover:border-violet-300 hover:text-violet-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        >
                          <BookOpen className="h-3 w-3 text-violet-500" />
                          {sub.code || sub.name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-400">No subjects assigned yet.</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Faculty' : 'Add Faculty'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {formError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Faculty Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Dr. Ananya Sharma"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Designation *
            </label>
            <input
              type="text"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="e.g., Associate Professor"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Email (Optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g., ananya@university.edu"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          {subjects.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Assign Subject (Optional)
              </label>
              <select
                value={assignedSubjectId}
                onChange={(e) => setAssignedSubjectId(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="">None selected</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code ? `${sub.code} — ` : ''}
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Personal Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Office hours, cabin number, consultation preferences..."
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Faculty'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={`Remove ${deleteTarget?.name}?`}
        description="This will remove the faculty member and unlink them from any assigned subjects."
        confirmLabel="Remove"
        loading={deleting}
      />
    </div>
  );
};
