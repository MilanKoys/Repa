import {
  WeekStatus,
  schoolDays,
  type AttendanceWeek,
  type ReviewWeekDetail,
  type Season,
  type WeekStudent,
} from '@repa/shared';

export const TEST_SEASON: Season = {
  id: 'season-1',
  name: '2026/27',
  startDate: '2026-09-14',
  endDate: null,
  active: true,
  createdAt: '2026-09-01T08:00:00.000Z',
};

export const TEST_STUDENT: WeekStudent = {
  id: 'student-1',
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@test.local',
  class: 3,
};

/** Week 1 of TEST_SEASON with the given overrides. */
export function testWeek(overrides: Partial<AttendanceWeek> = {}): AttendanceWeek {
  const days = schoolDays(TEST_SEASON.startDate);
  return {
    id: 'week-1',
    seasonId: TEST_SEASON.id,
    weekNumber: 1,
    startDate: days[0]!,
    endDate: days[4]!,
    status: WeekStatus.Draft,
    entryCount: 1,
    totalMinutes: 45,
    entries: [{ id: 'e1', subject: 'ETC', description: 'Soldering', minutes: 45 }],
    submittedAt: null,
    review: null,
    editable: true,
    ...overrides,
  };
}

export function testReviewWeek(overrides: Partial<ReviewWeekDetail> = {}): ReviewWeekDetail {
  return {
    ...testWeek({ status: WeekStatus.Submitted, editable: false, submittedAt: '2026-09-18T15:00:00.000Z' }),
    id: 'week-1',
    student: TEST_STUDENT,
    seasonName: TEST_SEASON.name,
    ...overrides,
  };
}
