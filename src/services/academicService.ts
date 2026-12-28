import {
  executeSql,
  queryAll,
  queryOne,
  runSqliteTransaction,
} from '../db/sqliteStore';
import type {
  AppSettings,
  AttendanceRecord,
  AttendanceStatus,
  BackupPayload,
  ExpenseRecord,
  Faculty,
  MarkRecord,
  Semester,
  Subject,
} from '../types/models';
import { sanitizeCount } from '../utils/attendanceCalculations';

interface RawSemesterRow {
  [key: string]: unknown;
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: number;
  isArchived: number;
  createdAt: string;
}

function mapSemester(row: RawSemesterRow): Semester {
  return {
    id: Number(row.id),
    name: String(row.name),
    startDate: String(row.startDate ?? ''),
    endDate: String(row.endDate ?? ''),
    isCurrent: Boolean(row.isCurrent),
    isArchived: Boolean(row.isArchived),
    createdAt: String(row.createdAt),
  };
}

export const academicService = {
  // ---------------- SEMESTERS ----------------
  async listSemesters(): Promise<Semester[]> {
    const rows = await queryAll<RawSemesterRow>(
      'SELECT * FROM semesters ORDER BY createdAt DESC'
    );
    return rows.map(mapSemester);
  },

  async createSemester(input: Omit<Semester, 'id' | 'createdAt'>): Promise<number> {
    const createdAt = new Date().toISOString();
    return runSqliteTransaction((db) => {
      if (input.isCurrent) {
        db.run('UPDATE semesters SET isCurrent = 0');
      }
      db.run(
        `INSERT INTO semesters (name, startDate, endDate, isCurrent, isArchived, createdAt)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          input.name.trim(),
          input.startDate,
          input.endDate,
          input.isCurrent ? 1 : 0,
          input.isArchived ? 1 : 0,
          createdAt,
        ]
      );
      const res = db.exec('SELECT last_insert_rowid() AS id');
      return Number(res[0]?.values[0]?.[0] ?? 0);
    });
  },

  async updateSemester(
    id: number,
    updates: Partial<Omit<Semester, 'id' | 'createdAt'>>
  ): Promise<void> {
    await runSqliteTransaction((db) => {
      if (updates.isCurrent) {
        db.run('UPDATE semesters SET isCurrent = 0');
      }
      const fields: string[] = [];
      const values: (string | number)[] = [];

      if (updates.name !== undefined) {
        fields.push('name = ?');
        values.push(updates.name.trim());
      }
      if (updates.startDate !== undefined) {
        fields.push('startDate = ?');
        values.push(updates.startDate);
      }
      if (updates.endDate !== undefined) {
        fields.push('endDate = ?');
        values.push(updates.endDate);
      }
      if (updates.isCurrent !== undefined) {
        fields.push('isCurrent = ?');
        values.push(updates.isCurrent ? 1 : 0);
      }
      if (updates.isArchived !== undefined) {
        fields.push('isArchived = ?');
        values.push(updates.isArchived ? 1 : 0);
      }

      if (fields.length > 0) {
        values.push(id);
        db.run(`UPDATE semesters SET ${fields.join(', ')} WHERE id = ?`, values);
      }
    });
  },

  async setCurrentSemester(id: number): Promise<void> {
    await runSqliteTransaction((db) => {
      db.run('UPDATE semesters SET isCurrent = 0');
      db.run('UPDATE semesters SET isCurrent = 1, isArchived = 0 WHERE id = ?', [id]);
    });
  },

  async getSemesterImpactCounts(semesterId: number): Promise<{
    subjects: number;
    faculty: number;
    attendance: number;
    marks: number;
  }> {
    const subCountRow = await queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM subjects WHERE semesterId = ?',
      [semesterId]
    );
    const facCountRow = await queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM faculty WHERE semesterId = ?',
      [semesterId]
    );
    const attCountRow = await queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM attendance
       WHERE subjectId IN (SELECT id FROM subjects WHERE semesterId = ?)`,
      [semesterId]
    );
    const marksCountRow = await queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM marks
       WHERE subjectId IN (SELECT id FROM subjects WHERE semesterId = ?)`,
      [semesterId]
    );

    return {
      subjects: Number(subCountRow?.cnt ?? 0),
      faculty: Number(facCountRow?.cnt ?? 0),
      attendance: Number(attCountRow?.cnt ?? 0),
      marks: Number(marksCountRow?.cnt ?? 0),
    };
  },

  async deleteSemester(semesterId: number): Promise<void> {
    await runSqliteTransaction((db) => {
      const currentCheck = db.exec('SELECT isCurrent FROM semesters WHERE id = ?', [semesterId]);
      const wasCurrent = Number(currentCheck[0]?.values[0]?.[0] ?? 0) === 1;

      db.run('DELETE FROM semesters WHERE id = ?', [semesterId]);

      if (wasCurrent) {
        const nextRow = db.exec(
          'SELECT id FROM semesters WHERE isArchived = 0 ORDER BY createdAt DESC LIMIT 1'
        );
        const nextId = nextRow[0]?.values[0]?.[0];
        if (nextId !== undefined) {
          db.run('UPDATE semesters SET isCurrent = 1 WHERE id = ?', [Number(nextId)]);
        }
      }
    });
  },

  // ---------------- SUBJECTS ----------------
  async listSubjectsBySemester(semesterId: number): Promise<Subject[]> {
    return queryAll<Subject & Record<string, unknown>>(
      'SELECT * FROM subjects WHERE semesterId = ? ORDER BY createdAt ASC',
      [semesterId]
    );
  },

  async createSubject(input: Omit<Subject, 'id' | 'createdAt'>): Promise<number> {
    const { lastInsertRowId } = await executeSql(
      `INSERT INTO subjects (semesterId, name, code, facultyId, description, manualAttended, manualAbsent, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.semesterId,
        input.name.trim(),
        input.code.trim().toUpperCase(),
        input.facultyId ?? null,
        input.description.trim(),
        sanitizeCount(input.manualAttended),
        sanitizeCount(input.manualAbsent),
        new Date().toISOString(),
      ]
    );
    return lastInsertRowId;
  },

  async updateSubject(
    id: number,
    updates: Partial<Omit<Subject, 'id' | 'createdAt'>>
  ): Promise<void> {
    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name.trim());
    }
    if (updates.code !== undefined) {
      fields.push('code = ?');
      values.push(updates.code.trim().toUpperCase());
    }
    if (updates.facultyId !== undefined) {
      fields.push('facultyId = ?');
      values.push(updates.facultyId ?? null);
    }
    if (updates.description !== undefined) {
      fields.push('description = ?');
      values.push(updates.description.trim());
    }
    if (updates.manualAttended !== undefined) {
      fields.push('manualAttended = ?');
      values.push(sanitizeCount(updates.manualAttended));
    }
    if (updates.manualAbsent !== undefined) {
      fields.push('manualAbsent = ?');
      values.push(sanitizeCount(updates.manualAbsent));
    }

    if (fields.length > 0) {
      values.push(id);
      await executeSql(`UPDATE subjects SET ${fields.join(', ')} WHERE id = ?`, values);
    }
  },

  async deleteSubject(subjectId: number): Promise<void> {
    await executeSql('DELETE FROM subjects WHERE id = ?', [subjectId]);
  },

  // ---------------- FACULTY ----------------
  async listFacultyBySemester(semesterId: number): Promise<Faculty[]> {
    return queryAll<Faculty & Record<string, unknown>>(
      'SELECT * FROM faculty WHERE semesterId = ? ORDER BY name ASC',
      [semesterId]
    );
  },

  async createFaculty(input: Omit<Faculty, 'id' | 'createdAt'>): Promise<number> {
    const { lastInsertRowId } = await executeSql(
      `INSERT INTO faculty (semesterId, name, designation, email, notes, createdAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.semesterId,
        input.name.trim(),
        input.designation.trim(),
        input.email.trim(),
        input.notes.trim(),
        new Date().toISOString(),
      ]
    );
    return lastInsertRowId;
  },

  async updateFaculty(
    id: number,
    updates: Partial<Omit<Faculty, 'id' | 'createdAt'>>
  ): Promise<void> {
    const fields: string[] = [];
    const values: (string | number)[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name.trim());
    }
    if (updates.designation !== undefined) {
      fields.push('designation = ?');
      values.push(updates.designation.trim());
    }
    if (updates.email !== undefined) {
      fields.push('email = ?');
      values.push(updates.email.trim());
    }
    if (updates.notes !== undefined) {
      fields.push('notes = ?');
      values.push(updates.notes.trim());
    }

    if (fields.length > 0) {
      values.push(id);
      await executeSql(`UPDATE faculty SET ${fields.join(', ')} WHERE id = ?`, values);
    }
  },

  async deleteFaculty(facultyId: number): Promise<void> {
    await executeSql('DELETE FROM faculty WHERE id = ?', [facultyId]);
  },

  async resolveFacultyByName(semesterId: number, rawName: string): Promise<number | null> {
    const trimmed = rawName.trim();
    if (!trimmed) return null;
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM faculty WHERE semesterId = ? AND LOWER(name) = LOWER(?) LIMIT 1',
      [semesterId, trimmed]
    );
    if (existing?.id) return Number(existing.id);
    return this.createFaculty({
      semesterId,
      name: trimmed,
      designation: 'Faculty',
      email: '',
      notes: '',
    });
  },

  // ---------------- ATTENDANCE ----------------
  async listAttendanceBySemester(semesterId: number): Promise<AttendanceRecord[]> {
    return queryAll<AttendanceRecord & Record<string, unknown>>(
      `SELECT a.* FROM attendance a
       INNER JOIN subjects s ON a.subjectId = s.id
       WHERE s.semesterId = ?
       ORDER BY a.date DESC`,
      [semesterId]
    );
  },

  async findAttendanceBySubjectAndDate(
    subjectId: number,
    date: string
  ): Promise<AttendanceRecord | undefined> {
    return queryOne<AttendanceRecord & Record<string, unknown>>(
      'SELECT * FROM attendance WHERE subjectId = ? AND date = ?',
      [subjectId, date]
    );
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
    const { lastInsertRowId } = await executeSql(
      `INSERT INTO attendance (subjectId, date, status, note, createdAt)
       VALUES (?, ?, ?, ?, ?)`,
      [
        input.subjectId,
        input.date,
        input.status,
        (input.note ?? '').trim(),
        new Date().toISOString(),
      ]
    );
    return lastInsertRowId;
  },

  async updateAttendance(
    id: number,
    updates: Partial<Omit<AttendanceRecord, 'id' | 'createdAt'>>
  ): Promise<void> {
    const current = await queryOne<AttendanceRecord & Record<string, unknown>>(
      'SELECT * FROM attendance WHERE id = ?',
      [id]
    );
    if (!current) throw new Error('Attendance record not found.');

    const nextSubjectId = updates.subjectId ?? current.subjectId;
    const nextDate = updates.date ?? current.date;

    if (nextSubjectId !== current.subjectId || nextDate !== current.date) {
      const conflict = await this.findAttendanceBySubjectAndDate(nextSubjectId, nextDate);
      if (conflict && conflict.id !== id) {
        throw new Error('DUPLICATE_ATTENDANCE_DATE');
      }
    }

    const fields: string[] = [];
    const values: (string | number)[] = [];

    if (updates.subjectId !== undefined) {
      fields.push('subjectId = ?');
      values.push(updates.subjectId);
    }
    if (updates.date !== undefined) {
      fields.push('date = ?');
      values.push(updates.date);
    }
    if (updates.status !== undefined) {
      fields.push('status = ?');
      values.push(updates.status);
    }
    if (updates.note !== undefined) {
      fields.push('note = ?');
      values.push(updates.note.trim());
    }

    if (fields.length > 0) {
      values.push(id);
      await executeSql(`UPDATE attendance SET ${fields.join(', ')} WHERE id = ?`, values);
    }
  },

  async deleteAttendance(id: number): Promise<void> {
    await executeSql('DELETE FROM attendance WHERE id = ?', [id]);
  },

  // ---------------- EXTERNAL MARKS ----------------
  async listMarksBySemester(semesterId: number): Promise<MarkRecord[]> {
    return queryAll<MarkRecord & Record<string, unknown>>(
      `SELECT m.* FROM marks m
       INNER JOIN subjects s ON m.subjectId = s.id
       WHERE s.semesterId = ?
       ORDER BY m.examDate DESC`,
      [semesterId]
    );
  },

  async createMark(input: Omit<MarkRecord, 'id' | 'createdAt'>): Promise<number> {
    const { lastInsertRowId } = await executeSql(
      `INSERT INTO marks (subjectId, examType, examName, examDate, score, maxScore, remarks, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.subjectId,
        input.examType ?? 'external',
        input.examName.trim(),
        input.examDate,
        input.score,
        input.maxScore,
        input.remarks.trim(),
        new Date().toISOString(),
      ]
    );
    return lastInsertRowId;
  },

  async updateMark(
    id: number,
    updates: Partial<Omit<MarkRecord, 'id' | 'createdAt'>>
  ): Promise<void> {
    const fields: string[] = [];
    const values: (string | number)[] = [];

    if (updates.subjectId !== undefined) {
      fields.push('subjectId = ?');
      values.push(updates.subjectId);
    }
    if (updates.examType !== undefined) {
      fields.push('examType = ?');
      values.push(updates.examType);
    }
    if (updates.examName !== undefined) {
      fields.push('examName = ?');
      values.push(updates.examName.trim());
    }
    if (updates.examDate !== undefined) {
      fields.push('examDate = ?');
      values.push(updates.examDate);
    }
    if (updates.score !== undefined) {
      fields.push('score = ?');
      values.push(updates.score);
    }
    if (updates.maxScore !== undefined) {
      fields.push('maxScore = ?');
      values.push(updates.maxScore);
    }
    if (updates.remarks !== undefined) {
      fields.push('remarks = ?');
      values.push(updates.remarks.trim());
    }

    if (fields.length > 0) {
      values.push(id);
      await executeSql(`UPDATE marks SET ${fields.join(', ')} WHERE id = ?`, values);
    }
  },

  async deleteMark(id: number): Promise<void> {
    await executeSql('DELETE FROM marks WHERE id = ?', [id]);
  },

  // ---------------- EXPENSES ----------------
  async listExpenses(): Promise<ExpenseRecord[]> {
    return queryAll<ExpenseRecord & Record<string, unknown>>(
      'SELECT * FROM expenses ORDER BY date DESC, createdAt DESC'
    );
  },

  async createExpense(input: Omit<ExpenseRecord, 'id' | 'createdAt'>): Promise<number> {
    const { lastInsertRowId } = await executeSql(
      `INSERT INTO expenses (title, amount, category, date, note, createdAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.title.trim(),
        input.amount,
        input.category.trim() || 'Other',
        input.date,
        input.note.trim(),
        new Date().toISOString(),
      ]
    );
    return lastInsertRowId;
  },

  async updateExpense(
    id: number,
    updates: Partial<Omit<ExpenseRecord, 'id' | 'createdAt'>>
  ): Promise<void> {
    const fields: string[] = [];
    const values: (string | number)[] = [];

    if (updates.title !== undefined) {
      fields.push('title = ?');
      values.push(updates.title.trim());
    }
    if (updates.amount !== undefined) {
      fields.push('amount = ?');
      values.push(updates.amount);
    }
    if (updates.category !== undefined) {
      fields.push('category = ?');
      values.push(updates.category.trim() || 'Other');
    }
    if (updates.date !== undefined) {
      fields.push('date = ?');
      values.push(updates.date);
    }
    if (updates.note !== undefined) {
      fields.push('note = ?');
      values.push(updates.note.trim());
    }

    if (fields.length > 0) {
      values.push(id);
      await executeSql(`UPDATE expenses SET ${fields.join(', ')} WHERE id = ?`, values);
    }
  },

  async deleteExpense(id: number): Promise<void> {
    await executeSql('DELETE FROM expenses WHERE id = ?', [id]);
  },

  // ---------------- CSV & BACKUP & RESTORE ----------------
  async getAllForCsv(): Promise<{
    semesters: Semester[];
    subjects: Subject[];
    attendance: AttendanceRecord[];
    marks: MarkRecord[];
  }> {
    const [semRows, subjects, attendance, marks] = await Promise.all([
      queryAll<RawSemesterRow>('SELECT * FROM semesters'),
      queryAll<Subject & Record<string, unknown>>('SELECT * FROM subjects'),
      queryAll<AttendanceRecord & Record<string, unknown>>('SELECT * FROM attendance'),
      queryAll<MarkRecord & Record<string, unknown>>('SELECT * FROM marks'),
    ]);
    return {
      semesters: semRows.map(mapSemester),
      subjects,
      attendance,
      marks,
    };
  },

  async exportBackup(settings?: AppSettings): Promise<BackupPayload> {
    const [semRows, subjects, faculty, attendance, marks, expenses] = await Promise.all([
      queryAll<RawSemesterRow>('SELECT * FROM semesters'),
      queryAll<Subject & Record<string, unknown>>('SELECT * FROM subjects'),
      queryAll<Faculty & Record<string, unknown>>('SELECT * FROM faculty'),
      queryAll<AttendanceRecord & Record<string, unknown>>('SELECT * FROM attendance'),
      queryAll<MarkRecord & Record<string, unknown>>('SELECT * FROM marks'),
      queryAll<ExpenseRecord & Record<string, unknown>>('SELECT * FROM expenses'),
    ]);

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      data: {
        semesters: semRows.map(mapSemester),
        subjects,
        faculty,
        attendance,
        marks,
        expenses,
      },
    };
  },

  async importBackup(payload: BackupPayload): Promise<void> {
    await runSqliteTransaction((db) => {
      db.run('DELETE FROM expenses;');
      db.run('DELETE FROM marks;');
      db.run('DELETE FROM attendance;');
      db.run('DELETE FROM subjects;');
      db.run('DELETE FROM faculty;');
      db.run('DELETE FROM semesters;');

      for (const s of payload.data.semesters) {
        db.run(
          `INSERT INTO semesters (id, name, startDate, endDate, isCurrent, isArchived, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            s.id ?? null,
            s.name,
            s.startDate ?? '',
            s.endDate ?? '',
            s.isCurrent ? 1 : 0,
            s.isArchived ? 1 : 0,
            s.createdAt ?? new Date().toISOString(),
          ]
        );
      }

      for (const f of payload.data.faculty) {
        db.run(
          `INSERT INTO faculty (id, semesterId, name, designation, email, notes, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            f.id ?? null,
            f.semesterId,
            f.name,
            f.designation,
            f.email ?? '',
            f.notes ?? '',
            f.createdAt ?? new Date().toISOString(),
          ]
        );
      }

      for (const sub of payload.data.subjects) {
        db.run(
          `INSERT INTO subjects (id, semesterId, name, code, facultyId, description, manualAttended, manualAbsent, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            sub.id ?? null,
            sub.semesterId,
            sub.name,
            sub.code ?? '',
            sub.facultyId ?? null,
            sub.description ?? '',
            sanitizeCount(sub.manualAttended),
            sanitizeCount(sub.manualAbsent),
            sub.createdAt ?? new Date().toISOString(),
          ]
        );
      }

      for (const att of payload.data.attendance) {
        db.run(
          `INSERT INTO attendance (id, subjectId, date, status, note, createdAt)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            att.id ?? null,
            att.subjectId,
            att.date,
            att.status,
            att.note ?? '',
            att.createdAt ?? new Date().toISOString(),
          ]
        );
      }

      for (const m of payload.data.marks) {
        db.run(
          `INSERT INTO marks (id, subjectId, examType, examName, examDate, score, maxScore, remarks, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            m.id ?? null,
            m.subjectId,
            m.examType ?? 'external',
            m.examName,
            m.examDate ?? '',
            m.score,
            m.maxScore,
            m.remarks ?? '',
            m.createdAt ?? new Date().toISOString(),
          ]
        );
      }

      for (const exp of payload.data.expenses ?? []) {
        db.run(
          `INSERT INTO expenses (id, title, amount, category, date, note, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            exp.id ?? null,
            exp.title,
            exp.amount,
            exp.category ?? 'Other',
            exp.date,
            exp.note ?? '',
            exp.createdAt ?? new Date().toISOString(),
          ]
        );
      }
    });
  },

  async clearAllData(): Promise<void> {
    await runSqliteTransaction((db) => {
      db.run('DELETE FROM expenses;');
      db.run('DELETE FROM marks;');
      db.run('DELETE FROM attendance;');
      db.run('DELETE FROM subjects;');
      db.run('DELETE FROM faculty;');
      db.run('DELETE FROM semesters;');
    });
  },
};
