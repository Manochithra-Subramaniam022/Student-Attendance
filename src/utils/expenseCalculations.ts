import type { ExpenseRecord } from '../types/models';

export interface PeriodSummary {
  key: string; // YYYY-MM-DD (week start) or YYYY-MM
  label: string;
  total: number;
  count: number;
}

export interface CategorySummary {
  category: string;
  total: number;
  count: number;
  percentage: number;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  total: number;
}

export interface ExpenseOverview {
  todayTotal: number;
  weekTotal: number;
  monthTotal: number;
  allTimeTotal: number;
  monthCount: number;
  dailyAverageMonth: number;
  largestExpense: ExpenseRecord | null;
  weeklyBreakdown: PeriodSummary[];
  monthlyBreakdown: PeriodSummary[];
  categoryBreakdown: CategorySummary[];
  dailyTrend: DailyTrendPoint[];
}

function parseLocalDate(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const dt = new Date(y, m, d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function formatDateKey(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the Monday (YYYY-MM-DD) of the week containing `dateStr`.
 */
export function getWeekStartKey(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  if (!dt) return dateStr;
  const day = dt.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + diffToMonday);
  return formatDateKey(monday);
}

export function formatWeekLabel(weekStartKey: string): string {
  const dt = parseLocalDate(weekStartKey);
  if (!dt) return weekStartKey;
  const end = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 6);
  const startLabel = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endLabel = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${startLabel} – ${endLabel}`;
}

export function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function formatCurrency(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function calculateExpenseOverview(
  expenses: ExpenseRecord[],
  referenceDateStr: string = formatDateKey(new Date())
): ExpenseOverview {
  const currentWeekKey = getWeekStartKey(referenceDateStr);
  const currentMonthKey = referenceDateStr.slice(0, 7);

  let todayTotal = 0;
  let weekTotal = 0;
  let monthTotal = 0;
  let allTimeTotal = 0;
  let monthCount = 0;
  let largestExpense: ExpenseRecord | null = null;

  const weekMap = new Map<string, { total: number; count: number }>();
  const monthMap = new Map<string, { total: number; count: number }>();
  const categoryMap = new Map<string, { total: number; count: number }>();
  const dailyMap = new Map<string, number>();

  for (const exp of expenses) {
    const amt = typeof exp.amount === 'number' && Number.isFinite(exp.amount) ? exp.amount : 0;
    allTimeTotal += amt;

    if (exp.date === referenceDateStr) {
      todayTotal += amt;
    }

    const wk = getWeekStartKey(exp.date);
    if (wk === currentWeekKey) {
      weekTotal += amt;
    }
    const prevWk = weekMap.get(wk) ?? { total: 0, count: 0 };
    weekMap.set(wk, { total: prevWk.total + amt, count: prevWk.count + 1 });

    const mk = exp.date.slice(0, 7);
    if (mk === currentMonthKey) {
      monthTotal += amt;
      monthCount += 1;
      if (!largestExpense || amt > largestExpense.amount) {
        largestExpense = exp;
      }
      const cat = exp.category || 'Other';
      const prevCat = categoryMap.get(cat) ?? { total: 0, count: 0 };
      categoryMap.set(cat, { total: prevCat.total + amt, count: prevCat.count + 1 });
      dailyMap.set(exp.date, (dailyMap.get(exp.date) ?? 0) + amt);
    }
    const prevMk = monthMap.get(mk) ?? { total: 0, count: 0 };
    monthMap.set(mk, { total: prevMk.total + amt, count: prevMk.count + 1 });
  }

  const refDate = parseLocalDate(referenceDateStr) ?? new Date();
  const daysElapsedInMonth = Math.max(1, refDate.getDate());
  const dailyAverageMonth = monthTotal / daysElapsedInMonth;

  const categoryBreakdown: CategorySummary[] = Array.from(categoryMap.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .map(([category, val]) => ({
      category,
      total: val.total,
      count: val.count,
      percentage: monthTotal > 0 ? (val.total / monthTotal) * 100 : 0,
    }));

  const dailyTrend: DailyTrendPoint[] = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, total]) => {
      const dt = parseLocalDate(date);
      return {
        date,
        label: dt ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : date,
        total,
      };
    });

  const weeklyBreakdown: PeriodSummary[] = Array.from(weekMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, val]) => ({
      key,
      label: formatWeekLabel(key),
      total: val.total,
      count: val.count,
    }));

  const monthlyBreakdown: PeriodSummary[] = Array.from(monthMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, val]) => ({
      key,
      label: formatMonthLabel(key),
      total: val.total,
      count: val.count,
    }));

  return {
    todayTotal,
    weekTotal,
    monthTotal,
    allTimeTotal,
    monthCount,
    dailyAverageMonth,
    largestExpense,
    weeklyBreakdown,
    monthlyBreakdown,
    categoryBreakdown,
    dailyTrend,
  };
}
