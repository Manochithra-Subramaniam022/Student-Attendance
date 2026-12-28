import initSqlJs, { type Database, type SqlValue } from 'sql.js';

const IDB_NAME = 'ManosTrackerSQLiteStorage';
const IDB_STORE = 'sqlite_binary';
const IDB_KEY = 'main_db';

type ChangeListener = () => void;

const listeners = new Set<ChangeListener>();
let dbInstance: Database | null = null;
let initPromise: Promise<Database> | null = null;

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(IDB_STORE)) {
        idb.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadBinaryFromIdb(): Promise<Uint8Array | null> {
  if (typeof indexedDB === 'undefined') return null;
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.get(IDB_KEY);
    req.onsuccess = () => {
      const val = req.result;
      resolve(val instanceof Uint8Array ? val : null);
    };
    req.onerror = () => reject(req.error);
  });
}

async function saveBinaryToIdb(bytes: Uint8Array): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.put(bytes, IDB_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

const SCHEMA_SQL = `
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS semesters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    startDate TEXT NOT NULL DEFAULT '',
    endDate TEXT NOT NULL DEFAULT '',
    isCurrent INTEGER NOT NULL DEFAULT 0,
    isArchived INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS faculty (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    semesterId INTEGER NOT NULL,
    name TEXT NOT NULL,
    designation TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    FOREIGN KEY (semesterId) REFERENCES semesters(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    semesterId INTEGER NOT NULL,
    name TEXT NOT NULL,
    code TEXT NOT NULL DEFAULT '',
    facultyId INTEGER,
    description TEXT NOT NULL DEFAULT '',
    manualAttended INTEGER NOT NULL DEFAULT 0,
    manualAbsent INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL,
    FOREIGN KEY (semesterId) REFERENCES semesters(id) ON DELETE CASCADE,
    FOREIGN KEY (facultyId) REFERENCES faculty(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subjectId INTEGER NOT NULL,
    date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('present', 'absent')),
    note TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    UNIQUE(subjectId, date),
    FOREIGN KEY (subjectId) REFERENCES subjects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS marks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subjectId INTEGER NOT NULL,
    examType TEXT NOT NULL DEFAULT 'external',
    examName TEXT NOT NULL,
    examDate TEXT NOT NULL DEFAULT '',
    score REAL NOT NULL,
    maxScore REAL NOT NULL,
    remarks TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    FOREIGN KEY (subjectId) REFERENCES subjects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    amount REAL NOT NULL,
    category TEXT NOT NULL DEFAULT 'Other',
    date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_subjects_semester ON subjects(semesterId);
  CREATE INDEX IF NOT EXISTS idx_faculty_semester ON faculty(semesterId);
  CREATE INDEX IF NOT EXISTS idx_attendance_subject ON attendance(subjectId);
  CREATE INDEX IF NOT EXISTS idx_marks_subject ON marks(subjectId);
  CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
`;

export async function getSqliteDb(): Promise<Database> {
  if (dbInstance) return dbInstance;
  if (!initPromise) {
    initPromise = (async () => {
      const SQL = await initSqlJs({
        locateFile: () => '/sql-wasm.wasm',
      });
      const existingBytes = await loadBinaryFromIdb();
      const db = existingBytes ? new SQL.Database(existingBytes) : new SQL.Database();
      db.run(SCHEMA_SQL);
      // Ensure examType column exists on older persisted SQLite databases
      const markCols = db.exec('PRAGMA table_info(marks);');
      const hasExamType = markCols[0]?.values.some((row) => row[1] === 'examType') ?? false;
      if (!hasExamType) {
        db.run("ALTER TABLE marks ADD COLUMN examType TEXT NOT NULL DEFAULT 'external';");
      }
      dbInstance = db;
      if (!existingBytes) {
        await saveBinaryToIdb(db.export());
      }
      return db;
    })();
  }
  return initPromise;
}

export async function persistSqliteDb(): Promise<void> {
  if (!dbInstance) return;
  const bytes = dbInstance.export();
  await saveBinaryToIdb(bytes);
}

export function notifySqliteChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeSqliteChanges(listener: ChangeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function queryAll<T extends Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = []
): Promise<T[]> {
  const db = await getSqliteDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export async function queryOne<T extends Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = []
): Promise<T | undefined> {
  const rows = await queryAll<T>(sql, params);
  return rows[0];
}

export async function executeSql(
  sql: string,
  params: SqlValue[] = [],
  skipPersist = false
): Promise<{ lastInsertRowId: number }> {
  const db = await getSqliteDb();
  db.run(sql, params);
  const row = db.exec('SELECT last_insert_rowid() AS id');
  const lastId = Number(row[0]?.values[0]?.[0] ?? 0);
  if (!skipPersist) {
    await persistSqliteDb();
    notifySqliteChange();
  }
  return { lastInsertRowId: lastId };
}

export async function runSqliteTransaction<T>(fn: (db: Database) => Promise<T> | T): Promise<T> {
  const db = await getSqliteDb();
  db.run('BEGIN TRANSACTION;');
  try {
    const result = await fn(db);
    db.run('COMMIT;');
    await persistSqliteDb();
    notifySqliteChange();
    return result;
  } catch (err) {
    try {
      db.run('ROLLBACK;');
    } catch {
      // ignore rollback error if transaction already closed
    }
    throw err;
  }
}

export async function exportRawSqliteBytes(): Promise<Uint8Array> {
  const db = await getSqliteDb();
  return db.export();
}
