import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { AttendanceRecord, Faculty, MarkRecord, Semester, Subject } from '../types/models';
import {
  calculateAttendancePercentage,
  computeSubjectAttendance,
  type AttendanceStats,
} from '../utils/attendanceCalculations';

export interface SubjectWithStats {
  subject: Subject;
  stats: AttendanceStats;
  faculty?: Faculty;
  marks: MarkRecord[];
  attendanceRecords: AttendanceRecord[];
}

export function useAcademicData() {
  const { activeSemesterId, setActiveSemesterId, settings } = useApp();

  const semesters = useLiveQuery(
    () => db.semesters.orderBy('createdAt').reverse().toArray(),
    [],
    [] as Semester[]
  );

  // Sync activeSemesterId with current semester or first available semester
  useEffect(() => {
    if (semesters.length === 0) {
      if (activeSemesterId !== null) setActiveSemesterId(null);
      return;
    }
    const stillExists = semesters.some((s) => s.id === activeSemesterId);
    if (!stillExists) {
      const current = semesters.find((s) => s.isCurrent && !s.isArchived);
      const firstActive = semesters.find((s) => !s.isArchived);
      const fallback = current ?? firstActive ?? semesters[0];
      if (fallback?.id) setActiveSemesterId(fallback.id);
    }
  }, [semesters, activeSemesterId, setActiveSemesterId]);

  const activeSemester = useMemo(
    () => semesters.find((s) => s.id === activeSemesterId) ?? null,
    [semesters, activeSemesterId]
  );

  const subjects = useLiveQuery(
    async () => {
      if (!activeSemesterId) return [] as Subject[];
      return db.subjects.where('semesterId').equals(activeSemesterId).toArray();
    },
    [activeSemesterId],
    [] as Subject[]
  );

  const facultyList = useLiveQuery(
    async () => {
      if (!activeSemesterId) return [] as Faculty[];
      return db.faculty.where('semesterId').equals(activeSemesterId).toArray();
    },
    [activeSemesterId],
    [] as Faculty[]
  );

  const subjectIds = useMemo(
    () => subjects.map((s) => s.id!).filter((id): id is number => typeof id === 'number'),
    [subjects]
  );

  const attendanceRecords = useLiveQuery(
    async () => {
      if (subjectIds.length === 0) return [] as AttendanceRecord[];
      return db.attendance.where('subjectId').anyOf(subjectIds).toArray();
    },
    [subjectIds.join(',')],
    [] as AttendanceRecord[]
  );

  const marksRecords = useLiveQuery(
    async () => {
      if (subjectIds.length === 0) return [] as MarkRecord[];
      return db.marks.where('subjectId').anyOf(subjectIds).toArray();
    },
    [subjectIds.join(',')],
    [] as MarkRecord[]
  );

  const subjectsWithStats: SubjectWithStats[] = useMemo(() => {
    const facultyMap = new Map<number, Faculty>();
    for (const f of facultyList) {
      if (f.id !== undefined) facultyMap.set(f.id, f);
    }

    const attBySubject = new Map<number, AttendanceRecord[]>();
    for (const a of attendanceRecords) {
      const list = attBySubject.get(a.subjectId) ?? [];
      list.push(a);
      attBySubject.set(a.subjectId, list);
    }

    const marksBySubject = new Map<number, MarkRecord[]>();
    for (const m of marksRecords) {
      const list = marksBySubject.get(m.subjectId) ?? [];
      list.push(m);
      marksBySubject.set(m.subjectId, list);
    }

    return subjects.map((subject) => {
      const sid = subject.id!;
      const subAttendance = (attBySubject.get(sid) ?? []).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      const subMarks = (marksBySubject.get(sid) ?? []).sort((a, b) =>
        b.examDate.localeCompare(a.examDate)
      );
      const stats = computeSubjectAttendance(subject, subAttendance, settings.attendanceTarget);

      return {
        subject,
        stats,
        faculty: subject.facultyId ? facultyMap.get(subject.facultyId) : undefined,
        marks: subMarks,
        attendanceRecords: subAttendance,
      };
    });
  }, [subjects, facultyList, attendanceRecords, marksRecords, settings.attendanceTarget]);

  const dashboardSummary = useMemo(() => {
    let totalAttended = 0;
    let totalAbsent = 0;
    let subjectsBelowTarget = 0;

    for (const item of subjectsWithStats) {
      totalAttended += item.stats.totalAttended;
      totalAbsent += item.stats.totalAbsent;
      if (item.stats.totalConducted > 0 && item.stats.percentage < settings.attendanceTarget) {
        subjectsBelowTarget += 1;
      }
    }

    const totalConducted = totalAttended + totalAbsent;
    const overallPercentage = calculateAttendancePercentage(totalAttended, totalConducted);

    return {
      overallPercentage,
      totalConducted,
      totalAttended,
      totalAbsent,
      totalSubjects: subjectsWithStats.length,
      subjectsBelowTarget,
    };
  }, [subjectsWithStats, settings.attendanceTarget]);

  return {
    semesters,
    activeSemester,
    subjects,
    facultyList,
    attendanceRecords,
    marksRecords,
    subjectsWithStats,
    dashboardSummary,
  };
}
