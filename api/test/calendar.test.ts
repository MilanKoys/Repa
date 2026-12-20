import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  formatMinutes,
  isIsoDate,
  mondayOf,
  schoolDays,
  todayIn,
  unlockedWeekCount,
  weekStart,
} from '@repa/shared';

describe('calendar helpers', () => {
  it('validates ISO dates', () => {
    assert.equal(isIsoDate('2026-09-14'), true);
    assert.equal(isIsoDate('2024-02-29'), true);
    for (const bad of ['2026-02-30', '2026-9-14', '14.09.2026', '', '2026-13-01']) assert.equal(isIsoDate(bad), false, bad);
  });

  it('adds days across months and DST changes', () => {
    assert.equal(addDays('2026-10-24', 7), '2026-10-31'); // EU DST ends 2026-10-25
    assert.equal(addDays('2026-12-28', 7), '2027-01-04');
    assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  });

  it('finds the Monday of any day', () => {
    assert.equal(mondayOf('2026-09-14'), '2026-09-14'); // Monday
    assert.equal(mondayOf('2026-09-16'), '2026-09-14'); // Wednesday
    assert.equal(mondayOf('2026-09-20'), '2026-09-14'); // Sunday
  });

  it('lists the school days of a week', () => {
    assert.deepEqual(schoolDays('2026-09-14'), ['2026-09-14', '2026-09-15', '2026-09-16', '2026-09-17', '2026-09-18']);
  });

  it('computes week starts', () => {
    assert.equal(weekStart('2026-09-14', 1), '2026-09-14');
    assert.equal(weekStart('2026-09-14', 3), '2026-09-28');
  });

  it('unlocks each week on its Monday', () => {
    const start = '2026-09-14';
    assert.equal(unlockedWeekCount(start, '2026-09-13'), 0);
    assert.equal(unlockedWeekCount(start, '2026-09-14'), 1);
    assert.equal(unlockedWeekCount(start, '2026-09-20'), 1); // Sunday of week 1
    assert.equal(unlockedWeekCount(start, '2026-09-21'), 2);
  });

  it('stops unlocking after the season end', () => {
    assert.equal(unlockedWeekCount('2026-09-14', '2027-03-01', '2026-09-30'), 3);
    assert.equal(unlockedWeekCount('2026-09-14', '2026-09-22', '2026-09-30'), 2);
  });

  it('knows today in a time zone', () => {
    // 23:30 UTC on Sunday is already Monday in Bratislava (UTC+2 in September).
    const now = new Date('2026-09-13T23:30:00Z');
    assert.equal(todayIn('UTC', now), '2026-09-13');
    assert.equal(todayIn('Europe/Bratislava', now), '2026-09-14');
  });

  it('formats durations', () => {
    assert.equal(formatMinutes(45), '45 min');
    assert.equal(formatMinutes(120), '2 h');
    assert.equal(formatMinutes(165), '2 h 45 min');
    assert.equal(formatMinutes(0), '0 min');
  });
});
