import { describe, expect, it } from 'vitest';
import { validateBackupPayload } from './exportUtils';

describe('validateBackupPayload', () => {
  it('accepts a valid backup payload', () => {
    const res = validateBackupPayload({
      version: 1,
      exportedAt: '2026-12-23T00:00:00Z',
      data: {
        semesters: [
          {
            id: 1,
            name: 'Fall 2026',
            startDate: '2026-08-01',
            endDate: '2026-12-20',
            isCurrent: true,
            isArchived: false,
            createdAt: '2026-08-01T00:00:00Z',
          },
        ],
        subjects: [],
        faculty: [],
        attendance: [],
        marks: [],
      },
    });
    expect(res.valid).toBe(true);
    expect(res.summary?.semesters).toBe(1);
  });

  it('rejects invalid backup files', () => {
    expect(validateBackupPayload(null).valid).toBe(false);
    expect(validateBackupPayload({ version: 1, data: {} }).valid).toBe(false);
    expect(
      validateBackupPayload({
        version: 1,
        data: {
          semesters: [],
          subjects: [],
          faculty: [],
          attendance: [],
          marks: [{ subjectId: 1, examName: 'Mid', score: 10, maxScore: 0 }],
        },
      }).valid
    ).toBe(false);
  });
});
