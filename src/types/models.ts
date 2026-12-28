export type AttendanceStatus = 'present' | 'absent';
export type MarkType = 'internal' | 'external';
export type ThemeMode = 'light' | 'dark' | 'system';

export type NavTab =
  | 'dashboard'
  | 'attendance'
  | 'subjects'
  | 'expenses'
  | 'marks'
  | 'faculty'
  | 'semesters'
  | 'settings';

export interface Semester {
  id?: number;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface Subject {
  id?: number;
  semesterId: number;
  name: string;
  code: string;
  facultyId?: number | null;
  description: string;
  manualAttended: number;
  manualAbsent: number;
  createdAt: string;
}

export interface Faculty {
  id?: number;
  semesterId: number;
  name: string;
  designation: string;
  email: string;
  notes: string;
  createdAt?: string;
}

export interface AttendanceRecord {
  id?: number;
  subjectId: number;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  note: string;
  createdAt: string;
}

export interface MarkRecord {
  id?: number;
  subjectId: number;
  examType?: MarkType;
  examName: string;
  examDate: string; // YYYY-MM-DD
  score: number;
  maxScore: number;
  remarks: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id?: number;
  title: string;
  amount: number;
  category: string;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: string;
}

export interface AppSettings {
  attendanceTarget: number;
  theme: ThemeMode;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  settings?: AppSettings;
  data: {
    semesters: Semester[];
    subjects: Subject[];
    faculty: Faculty[];
    attendance: AttendanceRecord[];
    marks: MarkRecord[];
    expenses?: ExpenseRecord[];
  };
}
