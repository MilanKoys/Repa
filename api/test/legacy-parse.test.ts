import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WeekStatus } from '@repa/shared';
import { LegacyStatus } from '../src/legacy/legacy-types.js';
import {
  DisableReason,
  TimeProblem,
  UNKNOWN_LAST_NAME,
  cleanEntryText,
  leastFinished,
  mapLegacyStatus,
  parseLegacyClass,
  parseLegacyMinutes,
  parseLegacyName,
  schoolYearSeason,
} from '../src/legacy/parse.js';

const FALLBACK_CLASS = 7;

describe('parseLegacyMinutes', () => {
  const minutes: Array<[time: string, expected: number]> = [
    ['2', 120],
    ['6.5', 390],
    ['3,5', 210],
    [' 0.5 ', 30],
    ['2h', 120],
    ['7H', 420],
    ['8:00-9:35', 95],
    ['10:50 - 12:25', 95],
    ['08:00 - 09:35', 95],
    ['14-15', 60],
    ['13:00 15:00', 120],
    ['9:45:10:30', 45],
    ['13;30-16:00', 150],
    ['12:00-16:0', 240],
    ['9:45-11:30, 12:00-14:30', 255],
    ['12:35 - 2:15', 100],
    ['11:45-1', 75],
  ];
  for (const [time, expected] of minutes) {
    it(`reads ${JSON.stringify(time)} as ${expected} min`, () => {
      assert.deepEqual(parseLegacyMinutes(time), { minutes: expected });
    });
  }

  const problems: Array<[time: string | null | undefined, problem: TimeProblem]> = [
    ['', TimeProblem.Blank],
    ['   ', TimeProblem.Blank],
    [null, TimeProblem.Blank],
    [undefined, TimeProblem.Blank],
    ['0', TimeProblem.Zero],
    ['ad.', TimeProblem.Unreadable],
    ['*', TimeProblem.Unreadable],
    ['9:00', TimeProblem.Unreadable],
    ['8:00 -', TimeProblem.Unreadable],
    ['14:30-16:001', TimeProblem.Unreadable],
    ['30', TimeProblem.Unreadable], // 30 hours is more than a day
    ['11:40-11:35', TimeProblem.Unreadable],
  ];
  for (const [time, problem] of problems) {
    it(`rejects ${JSON.stringify(time)} as ${problem}`, () => {
      assert.deepEqual(parseLegacyMinutes(time), { problem });
    });
  }
});

describe('parseLegacyClass', () => {
  it('imports plain classes as active accounts', () => {
    for (const value of ['1.V', '2.v.', '3.V.', ' 4. V ']) {
      assert.equal(parseLegacyClass(value, FALLBACK_CLASS).disableReason, null, value);
    }
    assert.equal(parseLegacyClass('3.V.', FALLBACK_CLASS).classNumber, 3);
  });

  it('disables classes with extra text, keeping a leading number', () => {
    assert.deepEqual(parseLegacyClass('4.V.2026', FALLBACK_CLASS), { classNumber: 4, disableReason: DisableReason.ExtraClassText });
    assert.deepEqual(parseLegacyClass('Old', FALLBACK_CLASS), { classNumber: FALLBACK_CLASS, disableReason: DisableReason.ExtraClassText });
    assert.deepEqual(parseLegacyClass('PDM', FALLBACK_CLASS), { classNumber: FALLBACK_CLASS, disableReason: DisableReason.ExtraClassText });
  });

  it('disables accounts without a class', () => {
    assert.deepEqual(parseLegacyClass(undefined, FALLBACK_CLASS), { classNumber: FALLBACK_CLASS, disableReason: DisableReason.NoClass });
    assert.deepEqual(parseLegacyClass('  ', FALLBACK_CLASS), { classNumber: FALLBACK_CLASS, disableReason: DisableReason.NoClass });
  });
});

describe('parseLegacyName', () => {
  it('keeps given names', () => {
    assert.deepEqual(parseLegacyName(' Ada ', 'Lovelace', 'ada'), { firstName: 'Ada', lastName: 'Lovelace' });
  });

  it('splits a missing name out of the username', () => {
    assert.deepEqual(parseLegacyName(undefined, null, 'jan.novak'), { firstName: 'Jan', lastName: 'Novak' });
    assert.deepEqual(parseLegacyName('', '', 'peter'), { firstName: 'Peter', lastName: UNKNOWN_LAST_NAME });
  });

  it('fills a missing last name from a two-word first name', () => {
    assert.deepEqual(parseLegacyName('Mária Kováčová', null, 'mk'), { firstName: 'Mária', lastName: 'Kováčová' });
  });

  it('never leaves a name empty', () => {
    assert.deepEqual(parseLegacyName(undefined, undefined, undefined), { firstName: UNKNOWN_LAST_NAME, lastName: UNKNOWN_LAST_NAME });
  });
});

describe('statuses', () => {
  it('maps old numbers to week statuses, unknown ones to draft', () => {
    assert.equal(mapLegacyStatus(LegacyStatus.Draft), WeekStatus.Draft);
    assert.equal(mapLegacyStatus(LegacyStatus.Submitted), WeekStatus.Submitted);
    assert.equal(mapLegacyStatus(LegacyStatus.Returned), WeekStatus.Returned);
    assert.equal(mapLegacyStatus(LegacyStatus.Approved), WeekStatus.Approved);
    assert.equal(mapLegacyStatus(99), WeekStatus.Draft);
    assert.equal(mapLegacyStatus(null), WeekStatus.Draft);
  });

  it('gives a week the least finished status of its days', () => {
    assert.equal(leastFinished(WeekStatus.Approved, WeekStatus.Submitted), WeekStatus.Submitted);
    assert.equal(leastFinished(WeekStatus.Submitted, WeekStatus.Returned), WeekStatus.Returned);
    assert.equal(leastFinished(WeekStatus.Returned, WeekStatus.Draft), WeekStatus.Draft);
    assert.equal(leastFinished(WeekStatus.Approved, WeekStatus.Approved), WeekStatus.Approved);
  });
});

describe('cleanEntryText', () => {
  const placeholders = { subject: 'OTHER', description: '—' };

  it('fills blanks and cuts text to the new limits', () => {
    assert.deepEqual(cleanEntryText(' ', '', placeholders), placeholders);
    const long = cleanEntryText('A'.repeat(30), 'b'.repeat(600), placeholders);
    assert.equal(long.subject.length, 20);
    assert.equal(long.description.length, 500);
  });
});

describe('schoolYearSeason', () => {
  it('starts on the Monday of the week holding 1 September and ends before the next one', () => {
    assert.deepEqual(schoolYearSeason('2023-05-22'), { name: '2022/2023', startDate: '2022-08-29', endDate: '2023-08-27' });
    assert.deepEqual(schoolYearSeason('2025-09-01'), { name: '2025/2026', startDate: '2025-09-01', endDate: '2026-08-30' });
  });

  it('puts late-August days of the first school week in the new year', () => {
    assert.equal(schoolYearSeason('2023-08-28').name, '2023/2024');
    assert.equal(schoolYearSeason('2023-08-27').name, '2022/2023');
  });
});
