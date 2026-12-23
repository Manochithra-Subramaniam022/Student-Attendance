import { db } from '../db/database';
import type {
  AppSettings,
  AttendanceRecord,
  AttendanceStatus,
  BackupPayload,
  Faculty,
  MarkRecord,
  Semester,
  Subject,
} from '../types/models';
import { sanitizeCount } from '../utils/attendanceCalculations';

export const academicService = {
  // ---------------- SEMESTERS ----------------
  async createSemester(input: Omit<Semester, 'id' | 'createdAt'>): Promise<number> {
    return db.transaction('rw', db.semesters, async () => {
      if (input.isCurrent) {
        await db.semesters.toCollection().modify({ isCurrent: false });
      }
      return db.semesters.add({
        ...input,
        name: input.name.trim(),
        createdAt: new Date().toISOString(),
      });
    });
  },

  async updateSemester(id: number, updates: Partial<Omit<Semester, 'id' | 'createdAt'>>): Promise<void> {
    await db.transaction('rw', db.semesters, async () => {
      if (updates.isCurrent) {
        await db.semesters.toCollection().modify({ isCurrent: false });
      }
      await db.semesters.update(id, {
        ...updates,
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
      });
    });
  },

  async setCurrentSemester(id: number): Promise<void> {
    await db.transaction('rw', db.semesters, async () => {
      await db.semesters.toCollection().modify({ isCurrent: false });
      await db.semesters.update(id, { isCurrent: true, isArchived: false });
    });
  },

  async getSemesterImpactCounts(semesterId: number): Promise<{
    subjects: number;
    faculty: number;
    attendance: number;
    marks: number;
  }> {
    const subjects = await db.subjects.where('semesterId').equals(semesterId).toArray();
    const subjectIds = subjects.map((s) => s.id!).filter(Boolean);
    const facultyCount = await db.faculty.where('semesterId').equals(semesterId).count();

    let attendanceCount = 0;
    let marksCount = 0;
    if (subjectIds.length > 0) {
      attendanceCount = await db.attendance.where('subjectId').anyOf(subjectIds).count();
      marksCount = await db.marks.where('subjectId').anyOf(subjectIds).count();
    }

    return {
      subjects: subjects.length,
      faculty: facultyCount,
      attendance: attendanceCount,
      marks: marksCount,
    };
  },

  async deleteSemester(semesterId: number): Promise<void> {
    await db.transaction('rw', [db.semesters, db.subjects, db.faculty, db.attendance, db.marks], async () => {
      const subjects = await db.subjects.where('semesterId').equals(semesterId).toArray();
      const subjectIds = subjects.map((s) => s.id!).filter(Boolean);

      if (subjectIds.length > 0) {
        await db.attendance.where('subjectId').anyOf(subjectIds).delete();
        await db.marks.where('subjectId').anyOf(subjectIds).delete();
      }
      await db.subjects.where('semesterId').equals(semesterId).delete();
      await db.faculty.where('semesterId').equals(semesterId).delete();

      const deletedSem = await db.semesters.get(semesterId);
      await db.semesters.delete(semesterId);

      // If we deleted the current semester, promote another non-archived semester if available
      if (deletedSem?.isCurrent) {
        const remaining = await db.semesters.filter((s) => !s.isArchived).first();
        if (remaining?.id) {
          await db.semesters.update(remaining.id, { isCurrent: true });
        }
      }
    });
  },

  // ---------------- SUBJECTS ----------------
  async createSubject(input: Omit<Subject, 'id' | 'createdAt'>): Promise<number> {
    return db.subjects.add({
      ...input,
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      description: input.description.trim(),
      manualAttended: sanitizeCount(input.manualAttended),
      manualAbsent: sanitizeCount(input.manualAbsent),
      createdAt: new Date().toISOString(),
    });
  },

  async updateSubject(id: number, updates: Partial<Omit<Subject, 'id' | 'createdAt'>>): Promise<void> {
    const clean: Partial<Subject> = { ...updates };
    if (clean.name !== undefined) clean.name = clean.name.trim();
    if (clean.code !== undefined) clean.code = clean.code.trim().toUpperCase();
    if (clean.description !== undefined) clean.description = clean.description.trim();
    if (clean.manualAttended !== undefined) clean.manualAttended = sanitizeCount(clean.manualAttended);
    if (clean.manualAbsent !== undefined) clean.manualAbsent = sanitizeCount(clean.manualAbsent);
    await db.subjects.update(id, clean);
  },

  async deleteSubject(subjectId: number): Promise<void> {
    await db.transaction('rw', [db.subjects, db.attendance, db.marks], async () => {
      await db.attendance.where('subjectId').equals(subjectId).delete();
      await db.marks.where('subjectId').equals(subjectId).delete();
      await db.subjects.delete(subjectId);
    });
  },

  // ---------------- FACULTY ----------------
  async createFaculty(input: Omit<Faculty, 'id' | 'createdAt'>): Promise<number> {
    return db.faculty.add({
      ...input,
      name: input.name.trim(),
      designation: input.designation.trim(),
      email: input.email.trim(),
      notes: input.notes.trim(),
      createdAt: new Date().toISOString(),
    });
  },

  async updateFaculty(id: number, updates: Partial<Omit<Faculty, 'id' | 'createdAt'>>): Promise<void> {
    const clean: Partial<Faculty> = { ...updates };
    if (clean.name !== undefined) clean.name = clean.name.trim();
    if (clean.designation !== undefined) clean.designation = clean.designation.trim();
    if (clean.email !== undefined) clean.email = clean.email.trim();
    if (clean.notes !== undefined) clean.notes = clean.notes.trim();
    await db.faculty.update(id, clean);
  },

  async deleteFaculty(facultyId: number): Promise<void> {
    await db.transaction('rw', [db.faculty, db.subjects], async () => {
      await db.subjects.where('facultyId').equals(facultyId).modify({ facultyId: null });
      await db.faculty.delete(facultyId);
    });
  },

  // ---------------- ATTENDANCE ----------------
  async findAttendanceBySubjectAndDate(
    subjectId: number,
    date: string
  ): Promise<AttendanceRecord | undefined> {
    return db.attendance.where('[subjectId+date]').equals([subjectId, date]).first();
  },

  async createAttendance(input: {
    subjectId: number;
    date: string;
    status: AttendanceStatus;
    note?: string;
  }): Promise<number> {
    const existing = await this.findAttendanceBySubjectAndDate(input.subjectId, input.date);
    if (existing) {
      throw new Error('DUPLICATE_ATTENDANCE_DATE');
    }
    return db.attendance.add({
      subjectId: input.subjectId,
      date: input.date,
      status: input.status,
      note: (input.note ?? '').trim(),
      createdAt: new Date().toISOString(),
    });
  },

  async updateAttendance(
    id: number,
    updates: Partial<Omit<AttendanceRecord, 'id' | 'createdAt'>>
  ): Promise<void> {
    const current = await db.attendance.get(id);
    if (!current) throw new Error('Attendance record not found.');

    const nextSubjectId = updates.subjectId ?? current.subjectId;
    const nextDate = updates.date ?? current.date;

    if (nextSubjectId !== current.subjectId || nextDate !== current.date) {
      const conflict = await this.findAttendanceBySubjectAndDate(nextSubjectId, nextDate);
      if (conflict && conflict.id !== id) {
        throw new Error('DUPLICATE_ATTENDANCE_DATE');
      }
    }

    await db.attendance.update(id, {
      ...updates,
      ...(updates.note !== undefined ? { note: updates.note.trim() } : {}),
    });
  },

  async deleteAttendance(id: number): Promise<void> {
    await db.attendance.delete(id);
  },

  // ---------------- EXTERNAL MARKS ----------------
  async createMark(input: Omit<MarkRecord, 'id' | 'createdAt'>): Promise<number> {
    return db.marks.add({
      ...input,
      examName: input.examName.trim(),
      remarks: input.remarks.trim(),
      createdAt: new Date().toISOString(),
    });
  },

  async updateMark(id: number, updates: Partial<Omit<MarkRecord, 'id' | 'createdAt'>>): Promise<void> {
    const clean: Partial<MarkRecord> = { ...updates };
    if (clean.examName !== undefined) clean.examName = clean.examName.trim();
    if (clean.remarks !== undefined) clean.remarks = clean.remarks.trim();
    await db.marks.update(id, clean);
  },

  async deleteMark(id: number): Promise<void> {
    await db.marks.delete(id);
  },

  // ---------------- BACKUP & RESTORE ----------------
  async exportBackup(settings?: AppSettings): Promise<BackupPayload> {
    const [semesters, subjects, faculty, attendance, marks] = await Promise.all([
      db.semesters.toArray(),
      db.subjects.toArray(),
      db.faculty.toArray(),
      db.attendance.toArray(),
      db.marks.toArray(),
    ]);

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      data: {
        semesters,
        subjects,
        faculty,
        attendance,
        marks,
      },
    };
  },

  async importBackup(payload: BackupPayload): Promise<void> {
    await db.transaction(
      'rw',
      [db.semesters, db.subjects, db.faculty, db.attendance, db.marks],
      async () => {
        await Promise.all([
          db.semesters.clear(),
          db.subjects.clear(),
          db.faculty.clear(),
          db.attendance.clear(),
          db.marks.clear(),
        ]);

        if (payload.data.semesters.length) {
          await db.semesters.bulkPut(payload.data.semesters);
        }
        if (payload.data.faculty.length) {
          await db.faculty.bulkPut(payload.data.faculty);
        }
        if (payload.data.subjects.length) {
          await db.subjects.bulkPut(payload.data.subjects);
        }
        if (payload.data.attendance.length) {
          await db.attendance.bulkPut(payload.data.attendance);
        }
        if (payload.data.marks.length) {
          await db.marks.bulkPut(payload.data.marks);
        }
      }
    );
  },

  async clearAllData(): Promise<void> {
    await db.transaction(
      'rw',
      [db.semesters, db.subjects, db.faculty, db.attendance, db.marks],
      async () => {
        await Promise.all([
          db.semesters.clear(),
          db.subjects.clear(),
          db.faculty.clear(),
          db.attendance.clear(),
          db.marks.clear(),
        ]);
      }
    );
  },
};
