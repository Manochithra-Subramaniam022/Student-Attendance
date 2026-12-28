import React, { useMemo, useState } from 'react';
import {
  Plus,
  Wallet,
  Pencil,
  Trash2,
  Download,
  Search,
  Utensils,
  Shirt,
  GraduationCap,
  Users,
  User,
  Fuel,
  Tag,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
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
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';

interface ExpensesPageProps {
  expenses: ExpenseRecord[];
}

interface CategoryConfig {
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  barColor: string;
  badgeBg: string;
  badgeText: string;
}

const CATEGORY_CONFIGS: CategoryConfig[] = [
  {
    name: 'Food',
    icon: Utensils,
    barColor: 'bg-amber-500',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-600',
  },
  {
    name: 'Dress',
    icon: Shirt,
    barColor: 'bg-pink-500',
    badgeBg: 'bg-pink-50',
    badgeText: 'text-pink-600',
  },
  {
    name: 'Academic',
    icon: GraduationCap,
    barColor: 'bg-indigo-500',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-600',
  },
  {
    name: 'Family',
    icon: Users,
    barColor: 'bg-emerald-500',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-600',
  },
  {
    name: 'Personal',
    icon: User,
    barColor: 'bg-violet-500',
    badgeBg: 'bg-violet-50',
    badgeText: 'text-violet-600',
  },
  {
    name: 'Petrol',
    icon: Fuel,
    barColor: 'bg-sky-500',
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-600',
  },
  {
    name: 'Other',
    icon: Tag,
    barColor: 'bg-zinc-500',
    badgeBg: 'bg-zinc-100',
    badgeText: 'text-zinc-600',
  },
];

function getCategoryConfig(name: string): CategoryConfig {
  return (
    CATEGORY_CONFIGS.find((c) => c.name.toLowerCase() === name.toLowerCase()) ??
    CATEGORY_CONFIGS[CATEGORY_CONFIGS.length - 1]
  );
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const ExpensesPage: React.FC<ExpensesPageProps> = ({ expenses }) => {
  const { showToast } = useApp();
  const [view, setView] = useState<'overview' | 'weekly' | 'monthly'>('overview');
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

  const todayStr = getTodayDateString();
  const currentMonthLabel = new Date().toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const overview = useMemo(
    () => calculateExpenseOverview(expenses, todayStr),
    [expenses, todayStr]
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

    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFormError('Please enter a valid amount greater than 0.');
      return;
    }
    const finalTitle = title.trim() || category;
    if (!date) {
      setFormError('Date is required.');
      return;
    }

    setSaving(true);
    try {
      if (editing?.id) {
        await academicService.updateExpense(editing.id, {
          title: finalTitle,
          amount: numAmount,
          category,
          date,
          note,
        });
        showToast('Expense updated.');
      } else {
        await academicService.createExpense({
          title: finalTitle,
          amount: numAmount,
          category,
          date,
          note,
        });
        showToast('Expense saved.');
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
    downloadTextFile(`manch-expenses-${todayStr}.csv`, csv, 'text/csv');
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
    <div className="space-y-5">
      {/* Indigo/Violet Hero Card (inspired by reference) */}
      <div className="rounded-3xl bg-gradient-to-br from-indigo-500 via-violet-500 to-indigo-600 p-5 text-white shadow-md">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-medium backdrop-blur-xs">
            {currentMonthLabel}
          </span>
          <div className="flex items-center gap-1.5">
            {expenses.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xs transition-colors hover:bg-white/25"
                title="Export CSV"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            )}
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-indigo-700 shadow-xs transition-transform active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Expense
            </button>
          </div>
        </div>

        <div className="mt-5 text-center">
          <p className="text-xs font-medium text-indigo-100">Spent this month</p>
          <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums">
            {formatCurrency(overview.monthTotal)}
          </p>
          <p className="mt-1 text-[11px] text-indigo-100/90">
            Today: {formatCurrency(overview.todayTotal)} · {overview.monthCount} transaction
            {overview.monthCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-white/15 p-2.5 text-center backdrop-blur-xs">
            <p className="text-[10px] text-indigo-100">Daily Avg</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums">
              {formatCurrency(overview.dailyAverageMonth)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 p-2.5 text-center backdrop-blur-xs">
            <p className="text-[10px] text-indigo-100">This Week</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums">
              {formatCurrency(overview.weekTotal)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 p-2.5 text-center backdrop-blur-xs">
            <p className="text-[10px] text-indigo-100">Largest</p>
            <p className="mt-0.5 truncate text-sm font-bold tabular-nums">
              {overview.largestExpense ? formatCurrency(overview.largestExpense.amount) : '₹0'}
            </p>
          </div>
        </div>
      </div>

      {expenses.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No expenses recorded yet"
          description="Tap Add Expense above to log your daily spending and see weekly, monthly, and category breakdowns."
          actionLabel="Add First Expense"
          onAction={openCreate}
        />
      ) : (
        <>
          {/* Segmented View Switcher: Daily / Weekly / Monthly */}
          <div className="grid grid-cols-3 gap-1 rounded-2xl border border-zinc-200/80 bg-zinc-100/80 p-1 sm:inline-grid">
            {(
              [
                { id: 'overview', label: 'Daily & Insights' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={`rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                  view === tab.id
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {view === 'overview' && (
            <div className="space-y-5">
              {/* Spending Trend Area Chart */}
              {overview.dailyTrend.length > 0 && (
                <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-zinc-900">Spending Trend</h2>
                    <span className="text-[11px] font-medium text-indigo-600">
                      This Month
                    </span>
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={overview.dailyTrend}
                        margin={{ top: 6, right: 6, left: -20, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="expenseAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#a1a1aa' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: '#a1a1aa' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          formatter={(val: number) => [formatCurrency(val), 'Spent']}
                          contentStyle={{ borderRadius: '0.75rem', fontSize: '12px' }}
                        />
                        <Area
                          type="monotone"
                          dataKey="total"
                          stroke="#6366f1"
                          strokeWidth={2.2}
                          fill="url(#expenseAreaGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Category Breakdown */}
              {overview.categoryBreakdown.length > 0 && (
                <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:p-5">
                  <h2 className="mb-3.5 text-sm font-semibold text-zinc-900">
                    Category Breakdown
                  </h2>
                  <div className="space-y-3">
                    {overview.categoryBreakdown.map((item) => {
                      const cfg = getCategoryConfig(item.category);
                      const Icon = cfg.icon;
                      return (
                        <div key={item.category} className="flex items-center gap-3">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${cfg.badgeBg} ${cfg.badgeText}`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-zinc-800">{item.category}</span>
                              <span className="font-semibold text-zinc-900 tabular-nums">
                                {formatCurrency(item.total)}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                              <div
                                className={`h-full rounded-full ${cfg.barColor}`}
                                style={{ width: `${Math.min(100, item.percentage)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Latest Transactions + Search */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-900">Latest Expenses</h2>
                  <div className="flex flex-1 items-center gap-2 sm:flex-initial">
                    <div className="relative flex-1 sm:w-48">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search..."
                        className="w-full rounded-xl border border-zinc-200 bg-white py-1.5 pr-2.5 pl-8 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="all">All</option>
                      {CATEGORY_CONFIGS.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {filteredExpenses.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-400">
                    No expenses match your filter.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {filteredExpenses.map((exp) => {
                      const cfg = getCategoryConfig(exp.category);
                      const Icon = cfg.icon;
                      return (
                        <div
                          key={exp.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${cfg.badgeBg} ${cfg.badgeText}`}
                            >
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-zinc-900">
                                {exp.title}
                              </p>
                              <p className="text-[11px] text-zinc-500">
                                {exp.category} · {exp.date}
                                {exp.note ? ` · ${exp.note}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-sm font-bold text-zinc-900 tabular-nums">
                              {formatCurrency(exp.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => openEdit(exp)}
                              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                              title="Edit expense"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(exp)}
                              className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                              title="Delete expense"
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
          )}

          {view === 'weekly' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:p-5">
                <h2 className="mb-4 text-sm font-semibold text-zinc-900">Weekly Spending</h2>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={weeklyChartData}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#71717a' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                      <Tooltip
                        formatter={(val: number) => [formatCurrency(val), 'Spent']}
                        contentStyle={{ borderRadius: '0.75rem', fontSize: '12px' }}
                      />
                      <Bar dataKey="total" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2">
                {overview.weeklyBreakdown.map((wk) => (
                  <div
                    key={wk.key}
                    className="flex items-center justify-between rounded-2xl border border-zinc-200/80 bg-white px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-zinc-900">{wk.label}</p>
                      <p className="text-[11px] text-zinc-400">
                        {wk.count} expense{wk.count === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-indigo-600 tabular-nums">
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
                <h2 className="mb-4 text-sm font-semibold text-zinc-900">Monthly Spending</h2>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={monthlyChartData}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                      <Tooltip
                        formatter={(val: number) => [formatCurrency(val), 'Spent']}
                        contentStyle={{ borderRadius: '0.75rem', fontSize: '12px' }}
                      />
                      <Bar dataKey="total" fill="#7c3aed" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2">
                {overview.monthlyBreakdown.map((mo) => (
                  <div
                    key={mo.key}
                    className="flex items-center justify-between rounded-2xl border border-zinc-200/80 bg-white px-4 py-3 text-xs"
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

      {/* Custom Add / Edit Expense Sheet Modal (matching reference screen 3) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSave}>
              {/* Top Indigo Header with Big Amount Input */}
              <div className="bg-gradient-to-br from-indigo-500 via-violet-500 to-indigo-600 px-5 pt-4 pb-6 text-white">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25"
                    aria-label="Close"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <span className="text-sm font-semibold">
                    {editing ? 'Edit Expense' : 'Add Expense'}
                  </span>
                  <div className="w-7" />
                </div>

                <div className="mt-4 text-center">
                  <p className="text-xs text-indigo-100">Enter Amount</p>
                  <div className="mt-1 flex items-center justify-center gap-1">
                    <span className="text-2xl font-bold text-indigo-100">₹</span>
                    <input
                      type="number"
                      step="any"
                      min={0.01}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0"
                      className="w-40 bg-transparent text-center text-4xl font-bold text-white placeholder-indigo-200/70 focus:outline-none tabular-nums"
                      required
                      autoFocus
                    />
                  </div>
                </div>
              </div>

              {/* White Form Body */}
              <div className="max-h-[65vh] space-y-4 overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                {formError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {formError}
                  </div>
                )}

                {/* Category Icon Grid */}
                <div>
                  <label className="mb-2 block text-xs font-semibold text-zinc-800">
                    Category
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {CATEGORY_CONFIGS.map((cat) => {
                      const Icon = cat.icon;
                      const selected = category === cat.name;
                      return (
                        <button
                          key={cat.name}
                          type="button"
                          onClick={() => setCategory(cat.name)}
                          className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-2.5 text-[11px] font-medium transition-all ${
                            selected
                              ? 'border-indigo-500 bg-indigo-50/80 text-indigo-700 ring-1 ring-indigo-500/30'
                              : 'border-zinc-200/80 bg-zinc-50/50 text-zinc-600 hover:bg-zinc-100'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span>{cat.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-600">
                      Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={category}
                      className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-600">
                      Date *
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Lunch, fuel refill, textbook..."
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-full bg-indigo-600 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : `Save Expense${
                        amount && Number(amount) > 0
                          ? ` • ${formatCurrency(Number(amount))}`
                          : ''
                      }`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
