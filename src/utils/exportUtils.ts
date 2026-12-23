import type {
  AttendanceRecord,
  BackupPayload,
  Faculty,
  MarkRecord,
  Semester,
  Subject,
} from '../types/models';

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  payload?: BackupPayload;
  summary?: {
    semesters: number;
    subjects: number;
    faculty: number;
    attendance: number;
    marks: number;
  };
}

/**
 * Validate a parsed JSON object against the mano's tracker backup schema.
 */
export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Backup file is not a valid JSON object.' };
  }

  const obj = raw as Record<string, unknown>;
  if (typeof obj.version !== 'number' || !obj.data || typeof obj.data !== 'object') {
    return { valid: false, error: 'Missing required backup metadata (version or data).' };
  }

  const data = obj.data as Record<string, unknown>;
  const requiredArrays = ['semesters', 'subjects', 'faculty', 'attendance', 'marks'] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(data[key])) {
      return { valid: false, error: `Invalid backup format: "${key}" must be an array.` };
    }
  }

  const semesters = data.semesters as Semester[];
  const subjects = data.subjects as Subject[];
  const faculty = data.faculty as Faculty[];
  const attendance = data.attendance as AttendanceRecord[];
  const marks = data.marks as MarkRecord[];

  for (const s of semesters) {
    if (typeof s.name !== 'string' || !s.name.trim()) {
      return { valid: false, error: 'Invalid semester record: missing semester name.' };
    }
  }

  for (const sub of subjects) {
    if (typeof sub.name !== 'string' || typeof sub.semesterId !== 'number') {
      return { valid: false, error: 'Invalid subject record: missing name or semesterId.' };
    }
  }

  for (const att of attendance) {
    if (
      typeof att.subjectId !== 'number' ||
      typeof att.date !== 'string' ||
      (att.status !== 'present' && att.status !== 'absent')
    ) {
      return { valid: false, error: 'Invalid attendance record detected.' };
    }
  }

  for (const m of marks) {
    if (
      typeof m.subjectId !== 'number' ||
      typeof m.examName !== 'string' ||
      typeof m.score !== 'number' ||
      typeof m.maxScore !== 'number' ||
      m.maxScore <= 0
    ) {
      return { valid: false, error: 'Invalid external mark record detected.' };
    }
  }

  return {
    valid: true,
    payload: obj as unknown as BackupPayload,
    summary: {
      semesters: semesters.length,
      subjects: subjects.length,
      faculty: faculty.length,
      attendance: attendance.length,
      marks: marks.length,
    },
  };
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value == null ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers: string[], rows: (string | number | undefined | null)[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
