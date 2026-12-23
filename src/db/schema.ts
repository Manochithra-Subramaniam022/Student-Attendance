export const DB_NAME = 'MyAcademicsDB';
export const DB_VERSION = 1;

export const SCHEMA_V1 = {
  semesters: '++id, name, isCurrent, isArchived, createdAt',
  subjects: '++id, semesterId, name, code, facultyId, createdAt',
  faculty: '++id, semesterId, name, designation',
  attendance: '++id, subjectId, date, [subjectId+date], status, createdAt',
  marks: '++id, subjectId, examDate, createdAt',
};
