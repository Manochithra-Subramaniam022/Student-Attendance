import Dexie, { type Table } from 'dexie';
import type {
  AttendanceRecord,
  Faculty,
  MarkRecord,
  Semester,
  Subject,
} from '../types/models';
import { DB_NAME, DB_VERSION, SCHEMA_V1 } from './schema';

export class MyAcademicsDatabase extends Dexie {
  semesters!: Table<Semester, number>;
  subjects!: Table<Subject, number>;
  faculty!: Table<Faculty, number>;
  attendance!: Table<AttendanceRecord, number>;
  marks!: Table<MarkRecord, number>;

  constructor() {
    super(DB_NAME);
    this.version(DB_VERSION).stores(SCHEMA_V1);
  }
}

export const db = new MyAcademicsDatabase();
