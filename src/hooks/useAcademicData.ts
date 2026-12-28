import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { subscribeSqliteChanges } from '../db/sqliteStore';
import { academicService } from '../services/academicService';
import type {
  AttendanceRecord,
  ExpenseRecord,
  Faculty,
  MarkRecord,
  Semester,
  Subject,
} from '../types/models';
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

  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [facultyList, setFacultyList] = useState<Faculty[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [marksRecords, setMarksRecords] = useState<MarkRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    return subscribeSqliteChanges(() => {
      setVersion((v) => v + 1);
    });
  }, []);

  const loadSemesters = useCallback(async () => {
    const [list, expList] = await Promise.all([
      academicService.listSemesters(),
      academicService.listExpenses(),
    ]);
    setSemesters(list);
    setExpenses(expList);
  }, []);

  useEffect(() => {
    void loadSemesters();
  }, [loadSemesters, version]);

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

  useEffect(() => {
    let cancelled = false;
    async function loadSemesterData() {
      if (!activeSemesterId) {
        setSubjects([]);
        setFacultyList([]);
        setAttendanceRecords([]);
        setMarksRecords([]);
        return;
      }
      const [subs, facs, atts, marks] = await Promise.all([
        academicService.listSubjectsBySemester(activeSemesterId),
        academicService.listFacultyBySemester(activeSemesterId),
        academicService.listAttendanceBySemester(activeSemesterId),
        academicService.listMarksBySemester(activeSemesterId),
      ]);
      if (!cancelled) {
        setSubjects(subs);
        setFacultyList(facs);
        setAttendanceRecords(atts);
        setMarksRecords(marks);
      }
    }
    void loadSemesterData();
    return () => {
      cancelled = true;
    };
  }, [activeSemesterId, version]);

  const activeSemester = useMemo(
    () => semesters.find((s) => s.id === activeSemesterId) ?? null,
    [semesters, activeSemesterId]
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
    expenses,
    subjectsWithStats,
    dashboardSummary,
  };
}
