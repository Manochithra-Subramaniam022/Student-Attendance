import React, { useMemo, useState } from 'react';
import {
  Plus,
  Wallet,
  Pencil,
  Trash2,
  Download,
  Search,
} from 'lucide-react';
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
import type { ExpenseRecord } from '../types/models';
import {
  calculateExpenseOverview,
  formatCurrency,
} from '../utils/expenseCalculations';
import { buildCsv, downloadTextFile } from '../utils/exportUtils';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';

interface ExpensesPageProps {
  expenses: ExpenseRecord[];
}

const CATEGORIES = [
  'Food',
  'Travel',
  'Books & Study',
  'Hostel / Bills',
  'Personal',
  'Other',
];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const ExpensesPage: React.FC<ExpensesPageProps> = ({ expenses }) => {
  const { showToast } = useApp();
  const [view, setView] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [date, setDate] = useState(getTodayDateString());
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const overview = useMemo(
    () => calculateExpenseOverview(expenses, getTodayDateString()),
    [expenses]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((exp) => {
      const matchesCat = categoryFilter === 'all' || exp.category === categoryFilter;
      const matchesQuery =
        !q ||
        exp.title.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        exp.note.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [expenses, searchQuery, categoryFilter]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setAmount('');
    setCategory('Food');
    setDate(getTodayDateString());
    setNote('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (exp: ExpenseRecord) => {
    setEditing(exp);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setCategory(exp.category || 'Other');
    setDate(exp.date);
    setNote(exp.note);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const numAmount = Number(amount);

    if (!title.trim()) {
      setFormError('Expense title is required.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFormError('Amount must be greater than 0.');
      return;
    }
    if (!date) {
      setFormError('Date is required.');
      return;
    }

    setSaving(true);
    try {
      if (editing?.id) {
        await academicService.updateExpense(editing.id, {
          title,
          amount: numAmount,
          category,
          date,
          note,
        });
        showToast('Expense updated.');
      } else {
        await academicService.createExpense({
          title,
          amount: numAmount,
          category,
          date,
          note,
        });
        showToast('Expense added.');
      }
      setModalOpen(false);
    } catch {
      setFormError('Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await academicService.deleteExpense(deleteTarget.id);
      showToast('Expense deleted.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    const csv = buildCsv(
      ['Date', 'Title', 'Category', 'Amount', 'Note'],
      expenses.map((e) => [e.date, e.title, e.category, e.amount, e.note])
    );
    downloadTextFile(
      `manos-tracker-expenses-${getTodayDateString()}.csv`,
      csv,
      'text/csv'
    );
    showToast('Expenses CSV exported.');
  };

  const weeklyChartData = useMemo(
    () => [...overview.weeklyBreakdown].slice(0, 8).reverse(),
    [overview.weeklyBreakdown]
  );

  const monthlyChartData = useMemo(
    () => [...overview.monthlyBreakdown].slice(0, 8).reverse(),
    [overview.monthlyBreakdown]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">Expense</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Track everyday spending with automatic weekly and monthly totals.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {expenses.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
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
            Add Expense
          </button>
        </div>
      </div>

      {/* Summary Hero Cards: Today / This Week / This Month */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:p-4">
          <p className="text-[11px] font-medium text-zinc-500">Today</p>
          <p className="mt-1 text-lg font-bold text-zinc-900 tabular-nums sm:text-2xl">
            {formatCurrency(overview.todayTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:p-4">
          <p className="text-[11px] font-medium text-zinc-500">This Week</p>
          <p className="mt-1 text-lg font-bold text-violet-600 tabular-nums sm:text-2xl">
            {formatCurrency(overview.weekTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:p-4">
          <p className="text-[11px] font-medium text-zinc-500">This Month</p>
          <p className="mt-1 text-lg font-bold text-zinc-900 tabular-nums sm:text-2xl">
            {formatCurrency(overview.monthTotal)}
          </p>
        </div>
      </div>

      {expenses.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No expenses recorded yet"
          description="Log your daily expenses like food, travel, or books to see automatic weekly and monthly totals."
          actionLabel="Add First Expense"
          onAction={openCreate}
        />
      ) : (
        <>
          {/* Segmented Control */}
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-200/80 bg-zinc-100/80 p-1 sm:inline-grid">
            {(
              [
                { id: 'daily', label: 'Daily Log' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={`rounded-lg px-4 py-2 text-xs font-medium transition-all ${
                  view === tab.id
                    ? 'bg-white text-violet-700 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {view === 'daily' && (
            <div className="space-y-4">
              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search expenses..."
                    className="w-full rounded-lg border border-zinc-200 bg-white py-2 pr-3 pl-9 text-xs text-zinc-900 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 focus:border-violet-500 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Expense List */}
              {filteredExpenses.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-400">
                  No expenses match your filter.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-zinc-900">
                            {exp.title}
                          </span>
                          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700">
                            {exp.category}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          {exp.date}
                          {exp.note ? ` · ${exp.note}` : ''}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="text-sm font-bold text-zinc-900 tabular-nums">
                          {formatCurrency(exp.amount)}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openEdit(exp)}
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                            title="Edit expense"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(exp)}
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                            title="Delete expense"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {view === 'weekly' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:p-5">
                <h2 className="mb-4 text-sm font-semibold text-zinc-900">
                  Weekly Spending
                </h2>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#71717a' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                      <Tooltip
                        formatter={(val: number) => [formatCurrency(val), 'Spent']}
                        contentStyle={{ borderRadius: '0.5rem', fontSize: '12px' }}
                      />
                      <Bar dataKey="total" fill="#7c3aed" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2">
                {overview.weeklyBreakdown.map((wk) => (
                  <div
                    key={wk.key}
                    className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-white px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-zinc-900">{wk.label}</p>
                      <p className="text-[11px] text-zinc-400">
                        {wk.count} expense{wk.count === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-violet-700 tabular-nums">
                      {formatCurrency(wk.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {view === 'monthly' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:p-5">
                <h2 className="mb-4 text-sm font-semibold text-zinc-900">
                  Monthly Spending
                </h2>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                      <Tooltip
                        formatter={(val: number) => [formatCurrency(val), 'Spent']}
                        contentStyle={{ borderRadius: '0.5rem', fontSize: '12px' }}
                      />
                      <Bar dataKey="total" fill="#8b5cf6" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2">
                {overview.monthlyBreakdown.map((mo) => (
                  <div
                    key={mo.key}
                    className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-white px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-zinc-900">{mo.label}</p>
                      <p className="text-[11px] text-zinc-400">
                        {mo.count} expense{mo.count === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-zinc-900 tabular-nums">
                      {formatCurrency(mo.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Add / Edit Expense Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Expense' : 'Add Expense'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Lunch, Bus Ticket, Printout"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Amount (₹) *
              </label>
              <input
                type="number"
                step="any"
                min={0.01}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g., 120"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Date *
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional details..."
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Expense'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={`Delete "${deleteTarget?.title}"?`}
        description="This expense entry will be permanently removed."
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
};
