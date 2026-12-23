import type { AttendanceRecord, Subject } from '../types/models';

export type AttendanceStatusLevel = 'danger' | 'warning' | 'safe' | 'empty';

export interface AttendanceStats {
  manualAttended: number;
  manualAbsent: number;
  trackedAttended: number;
  trackedAbsent: number;
  totalAttended: number;
  totalAbsent: number;
  totalConducted: number;
  percentage: number;
  classesNeeded: number | null; // null if impossible (e.g. target = 100% with absences)
  maxMissable: number;
  statusLevel: AttendanceStatusLevel;
}

/**
 * Safely clamp an integer count to >= 0.
 */
export function sanitizeCount(value: number | undefined | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

/**
 * Calculate attendance percentage safely. Returns 0 when totalConducted is 0.
 */
export function calculateAttendancePercentage(
  attended: number,
  totalConducted: number
): number {
  const a = sanitizeCount(attended);
  const t = sanitizeCount(totalConducted);
  if (t === 0) return 0;
  const clampedAttended = Math.min(a, t);
  return (clampedAttended / t) * 100;
}

/**
 * Smallest non-negative integer n such that:
 *   ((attended + n) / (total + n)) * 100 >= targetPercentage
 *
 * Returns 0 if already meeting target or if total === 0 (no classes held yet).
 * Returns null if target is 100% and there is at least 1 absence (mathematically unreachable).
 */
export function calculateClassesNeeded(
  attended: number,
  totalConducted: number,
  targetPercentage: number = 75
): number | null {
  const a = sanitizeCount(attended);
  const t = sanitizeCount(totalConducted);
  const target = Math.min(100, Math.max(0, Number.isFinite(targetPercentage) ? targetPercentage : 75));

  if (t === 0 || target <= 0) return 0;

  const currentPct = calculateAttendancePercentage(a, t);
  if (currentPct >= target) return 0;

  if (target >= 100) {
    // Since currentPct < 100 and t > 0, a < t, so 100% can never be reached.
    return null;
  }

  const ratio = target / 100;
  let n = Math.ceil((ratio * t - a) / (1 - ratio));
  if (n < 0) n = 0;

  // Guard against floating-point edge cases
  while (((a + n) / (t + n)) * 100 < target) {
    n += 1;
  }
  while (n > 0 && ((a + n - 1) / (t + n - 1)) * 100 >= target) {
    n -= 1;
  }

  return n;
}

/**
 * Maximum non-negative integer n such that:
 *   (attended / (total + n)) * 100 >= targetPercentage
 *
 * Returns 0 if currently below target or if total === 0.
 */
export function calculateMaxMissable(
  attended: number,
  totalConducted: number,
  targetPercentage: number = 75
): number {
  const a = sanitizeCount(attended);
  const t = sanitizeCount(totalConducted);
  const target = Math.min(100, Math.max(0, Number.isFinite(targetPercentage) ? targetPercentage : 75));

  if (t === 0 || target <= 0) return 0;

  const currentPct = calculateAttendancePercentage(a, t);
  if (currentPct < target) return 0;

  const ratio = target / 100;
  let n = Math.floor((a - ratio * t) / ratio);
  if (n < 0) n = 0;

  // Guard against floating-point edge cases
  while ((a / (t + n + 1)) * 100 >= target) {
    n += 1;
  }
  while (n > 0 && (a / (t + n)) * 100 < target) {
    n -= 1;
  }

  return n;
}

/**
 * Classify attendance status:
 * - empty: 0 classes conducted
 * - danger: below target (default 75%)
 * - warning: between target and 84.99% (or target + 10% if target >= 85%)
 * - safe: >= 85% (and >= target)
 */
export function getAttendanceStatusLevel(
  percentage: number,
  totalConducted: number,
  targetPercentage: number = 75
): AttendanceStatusLevel {
  if (totalConducted === 0) return 'empty';
  if (percentage < targetPercentage) return 'danger';
  const greenThreshold = Math.max(85, targetPercentage);
  if (percentage >= greenThreshold) return 'safe';
  return 'warning';
}

/**
 * Compute full attendance statistics for a subject by combining its
 * manual baseline counts with its individual attendance records.
 * Manual counts and individual logs are kept distinct to prevent double counting.
 */
export function computeSubjectAttendance(
  subject: Pick<Subject, 'manualAttended' | 'manualAbsent'>,
  records: AttendanceRecord[],
  targetPercentage: number = 75
): AttendanceStats {
  const manualAttended = sanitizeCount(subject.manualAttended);
  const manualAbsent = sanitizeCount(subject.manualAbsent);

  let trackedAttended = 0;
  let trackedAbsent = 0;

  for (const r of records) {
    if (r.status === 'present') trackedAttended += 1;
    else if (r.status === 'absent') trackedAbsent += 1;
  }

  const totalAttended = manualAttended + trackedAttended;
  const totalAbsent = manualAbsent + trackedAbsent;
  const totalConducted = totalAttended + totalAbsent;
  const percentage = calculateAttendancePercentage(totalAttended, totalConducted);

  return {
    manualAttended,
    manualAbsent,
    trackedAttended,
    trackedAbsent,
    totalAttended,
    totalAbsent,
    totalConducted,
    percentage,
    classesNeeded: calculateClassesNeeded(totalAttended, totalConducted, targetPercentage),
    maxMissable: calculateMaxMissable(totalAttended, totalConducted, targetPercentage),
    statusLevel: getAttendanceStatusLevel(percentage, totalConducted, targetPercentage),
  };
}
