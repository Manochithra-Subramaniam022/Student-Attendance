import { describe, expect, it } from 'vitest';
import {
  calculateAttendancePercentage,
  calculateClassesNeeded,
  calculateMaxMissable,
  computeSubjectAttendance,
  getAttendanceStatusLevel,
} from './attendanceCalculations';
import type { AttendanceRecord } from '../types/models';

describe('attendanceCalculations', () => {
  it('handles zero classes safely', () => {
    expect(calculateAttendancePercentage(0, 0)).toBe(0);
    expect(calculateClassesNeeded(0, 0, 75)).toBe(0);
    expect(calculateMaxMissable(0, 0, 75)).toBe(0);
    expect(getAttendanceStatusLevel(0, 0, 75)).toBe('empty');
  });

  it('calculates consecutive classes needed for 36/50 = 72% to reach 75%', () => {
    // (36 + 6) / (50 + 6) = 42 / 56 = 75%
    expect(calculateClassesNeeded(36, 50, 75)).toBe(6);
  });

  it('returns 0 classes needed when already at or above target', () => {
    expect(calculateClassesNeeded(38, 50, 75)).toBe(0);
    expect(calculateClassesNeeded(75, 100, 75)).toBe(0);
  });

  it('returns null when 100% target is unreachable due to absences', () => {
    expect(calculateClassesNeeded(9, 10, 100)).toBeNull();
  });

  it('calculates maximum missable classes accurately', () => {
    // 45 / 50 = 90%; 45 / (50 + 10) = 75%
    expect(calculateMaxMissable(45, 50, 75)).toBe(10);
    // Below target cannot miss any
    expect(calculateMaxMissable(36, 50, 75)).toBe(0);
  });

  it('supports custom target percentages', () => {
    // 30/40 = 75%, target 80%: (30 + 10)/(40 + 10) = 40/50 = 80%
    expect(calculateClassesNeeded(30, 40, 80)).toBe(10);
    // 45/50 = 90%, target 80%: 45/(50+6) = 80.35%, 45/(50+7) = 78.9% -> 6
    expect(calculateMaxMissable(45, 50, 80)).toBe(6);
  });

  it('combines manual baseline and tracked logs without double counting', () => {
    const records: AttendanceRecord[] = [
      { id: 1, subjectId: 1, date: '2026-09-01', status: 'present', note: '', createdAt: '' },
      { id: 2, subjectId: 1, date: '2026-09-02', status: 'present', note: '', createdAt: '' },
      { id: 3, subjectId: 1, date: '2026-09-03', status: 'absent', note: '', createdAt: '' },
    ];
    const stats = computeSubjectAttendance(
      { manualAttended: 10, manualAbsent: 2 },
      records,
      75
    );
    expect(stats.manualAttended).toBe(10);
    expect(stats.manualAbsent).toBe(2);
    expect(stats.trackedAttended).toBe(2);
    expect(stats.trackedAbsent).toBe(1);
    expect(stats.totalAttended).toBe(12);
    expect(stats.totalAbsent).toBe(3);
    expect(stats.totalConducted).toBe(15);
    expect(stats.percentage).toBe(80);
    expect(stats.statusLevel).toBe('warning');
  });

  it('classifies status levels properly', () => {
    expect(getAttendanceStatusLevel(74.9, 50, 75)).toBe('danger');
    expect(getAttendanceStatusLevel(75, 50, 75)).toBe('warning');
    expect(getAttendanceStatusLevel(84.9, 50, 75)).toBe('warning');
    expect(getAttendanceStatusLevel(85, 50, 75)).toBe('safe');
  });
});
