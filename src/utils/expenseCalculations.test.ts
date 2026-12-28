import { describe, expect, it } from 'vitest';
import { calculateExpenseOverview, getWeekStartKey } from './expenseCalculations';
import type { ExpenseRecord } from '../types/models';

describe('expenseCalculations', () => {
  it('computes Monday week start key accurately', () => {
    // 2026-12-28 is a Monday
    expect(getWeekStartKey('2026-12-28')).toBe('2026-12-28');
    // 2026-12-30 is a Wednesday -> Monday is 2026-12-28
    expect(getWeekStartKey('2026-12-30')).toBe('2026-12-28');
    // 2026-12-27 is a Sunday -> Monday is 2026-12-21
    expect(getWeekStartKey('2026-12-27')).toBe('2026-12-21');
  });

  it('calculates today, weekly, and monthly expense totals', () => {
    const records: ExpenseRecord[] = [
      { id: 1, title: 'Lunch', amount: 120, category: 'Food', date: '2026-12-28', note: '', createdAt: '' },
      { id: 2, title: 'Bus', amount: 40, category: 'Travel', date: '2026-12-29', note: '', createdAt: '' },
      { id: 3, title: 'Book', amount: 300, category: 'Books & Study', date: '2026-12-15', note: '', createdAt: '' },
      { id: 4, title: 'Snacks', amount: 80, category: 'Food', date: '2026-11-25', note: '', createdAt: '' },
    ];

    const overview = calculateExpenseOverview(records, '2026-12-28');
    expect(overview.todayTotal).toBe(120);
    // Week of 2026-12-28 includes 2026-12-28 (120) + 2026-12-29 (40) = 160
    expect(overview.weekTotal).toBe(160);
    // Month 2026-12 includes 120 + 40 + 300 = 460
    expect(overview.monthTotal).toBe(460);
    expect(overview.allTimeTotal).toBe(540);
    expect(overview.weeklyBreakdown.length).toBe(3);
    expect(overview.monthlyBreakdown.length).toBe(2);
  });
});
