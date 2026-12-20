import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { UserRole, WeekStatus } from '@repa/shared';
import { importLegacyDump, type ImportOptions } from '../src/legacy/import.js';
import { LEGACY_ADMIN_ROLE, LegacyStatus, type LegacyAttendance, type LegacyUser } from '../src/legacy/legacy-types.js';
import { DisableReason, TimeProblem } from '../src/legacy/parse.js';
import { readLegacyDump } from '../src/legacy/read-dump.js';
import { AttendanceWeekModel } from '../src/models/attendance-week.model.js';
import { SeasonModel } from '../src/models/season.model.js';
import { UserModel } from '../src/models/user.model.js';
import { clearDatabase, createTestUser, startTestServer, type TestContext } from './helpers.js';

const OPTIONS: ImportOptions = {
  timeZone: 'Europe/Bratislava',
  fallbackClass: 9,
  defaultSubject: 'OTHER',
  defaultDescription: '—',
  dryRun: false,
};

/** Local midnight in Bratislava (summer time), stored as the old app did: 22:00 UTC the day before. */
const day = (iso: string) => new Date(`${iso}T00:00:00+02:00`);

const USERS: LegacyUser[] = [
  { id: 'u-ada', username: 'ada', email: 'Ada@Old.Local', firstname: 'Ada', surname: 'Lovelace', class: '3.V.', role: 'user' },
  { id: 'u-alan', username: 'alan.turing', email: 'alan@old.local', class: '4.V.2026' },
  { id: 'u-gone', username: 'gone', email: 'gone@old.local', firstname: 'Gone', surname: 'User', class: '2.V.', deleted: { by: 'x', stamp: new Date() } },
  { id: 'u-boss', username: 'boss', email: 'boss@old.local', firstname: 'Boss', surname: 'Admin', class: 'PDM', role: LEGACY_ADMIN_ROLE },
  { id: 'u-ada-2', username: 'ada2', email: 'ada@old.local', firstname: 'Ada', surname: 'Again', class: '3.V.' },
  { id: 'u-bad', username: 'bad', email: 'not-an-email', class: '1.V' },
];

const ATTENDANCES: LegacyAttendance[] = [
  // Ada, season week 1 (2026-09-14): two days, one approved and one submitted.
  { user: 'u-ada', date: day('2026-09-15'), status: LegacyStatus.Submitted, content: [{ class: 'ZWL', description: 'Welding', time: '8:00-9:30' }] },
  { user: 'u-ada', date: day('2026-09-14'), status: LegacyStatus.Approved, content: [
    { class: 'ETC', description: 'Soldering', time: '2' },
    { class: '', description: 'Workshop', time: '1,5' },
    { class: 'ETC', description: 'No time', time: '' },
  ] },
  // A day of the duplicate account lands in the same user.
  { user: 'u-ada-2', date: day('2026-09-16'), status: LegacyStatus.Approved, content: [{ class: 'APA', description: 'Merged', time: '1' }] },
  // Ada, week 2: only unreadable times, so no week is created.
  { user: 'u-ada', date: day('2026-09-21'), status: LegacyStatus.Draft, content: [{ class: 'ETC', description: 'x', time: 'ad.' }] },
  // Alan, before the existing season: goes to a new school-year season.
  { user: 'u-alan', date: day('2025-10-06'), status: LegacyStatus.Returned, content: [{ class: 'ODP', description: 'Report', time: '3' }] },
  // Owner unknown, or not a string.
  { user: 'someone-else', date: day('2026-09-14'), status: LegacyStatus.Approved, content: [{ class: 'X', description: 'y', time: '1' }] },
  { user: 53405856, date: day('2026-09-14'), status: LegacyStatus.Approved, content: [{ class: 'X', description: 'y', time: '1' }] },
];

describe('legacy import', () => {
  let ctx: TestContext;
  let dumpRoot: string;

  before(async () => {
    ctx = await startTestServer();
    dumpRoot = mkdtempSync(join(tmpdir(), 'repa-dump-'));
    const folder = join(dumpRoot, 'repa');
    mkdirSync(folder);
    const write = (file: string, docs: object[]) =>
      writeFileSync(join(folder, file), Buffer.concat(docs.map((doc) => mongoose.mongo.BSON.serialize(doc))));
    write('users.bson', USERS);
    write('attendances.bson', ATTENDANCES);
  });
  after(async () => {
    rmSync(dumpRoot, { recursive: true, force: true });
    await ctx.close();
  });
  beforeEach(async () => {
    await clearDatabase();
    await SeasonModel.create({ name: '2026/27', startDate: '2026-09-14', active: true });
  });

  const run = (options: Partial<ImportOptions> = {}) => importLegacyDump(readLegacyDump(dumpRoot), { ...OPTIONS, ...options });
  const user = (email: string) => UserModel.findOne({ email }).select('+passwordHash');

  it('imports users with clean classes as active and the rest disabled', async () => {
    const report = await run();
    assert.equal(report.usersCreated, 4);
    assert.equal(report.usersMergedDuplicateEmail, 1);
    assert.equal(report.usersSkippedInvalidEmail, 1);

    const ada = (await user('ada@old.local'))!;
    assert.deepEqual([ada.firstName, ada.lastName, ada.class, ada.disabled], ['Ada', 'Lovelace', 3, false]);
    assert.deepEqual([...ada.roles], [UserRole.User]);

    const alan = (await user('alan@old.local'))!;
    assert.deepEqual([alan.firstName, alan.lastName, alan.class, alan.disabled], ['Alan', 'Turing', 4, true]);

    assert.equal((await user('gone@old.local'))!.disabled, true);
    assert.deepEqual(report.disabled, { [DisableReason.ExtraClassText]: 1, [DisableReason.NoClass]: 0, [DisableReason.Deleted]: 1 });

    const boss = (await user('boss@old.local'))!;
    assert.deepEqual([boss.disabled, boss.class, [...boss.roles]], [false, OPTIONS.fallbackClass, [UserRole.Admin]]);
  });

  it('gives imported users a password nobody knows', async () => {
    await run();
    const ada = (await user('ada@old.local'))!;
    assert.ok(ada.passwordHash.length > 20);
    const login = await ctx.request('/api/auth/login', { method: 'POST', body: { email: 'ada@old.local', password: '' } });
    assert.equal(login.status, 400);
  });

  it('groups days into weeks of the season, in date order, with the least finished status', async () => {
    const report = await run();
    const ada = (await user('ada@old.local'))!;
    const season = (await SeasonModel.findOne({ active: true }))!;
    const weeks = await AttendanceWeekModel.find({ userId: ada._id }).lean();
    assert.equal(weeks.length, 1);
    const [week] = weeks;
    assert.equal(week!.seasonId.toString(), season.id);
    assert.equal(week!.weekNumber, 1);
    assert.equal(week!.status, WeekStatus.Submitted);
    assert.deepEqual(
      week!.entries.map(({ subject, description, minutes }) => [subject, description, minutes]),
      [
        ['ETC', 'Soldering', 120],
        ['OTHER', 'Workshop', 90],
        ['ZWL', 'Welding', 90],
        ['APA', 'Merged', 60],
      ],
    );
    assert.ok(week!.submittedAt instanceof Date);

    assert.equal(report.entriesSkipped[TimeProblem.Blank], 1);
    assert.equal(report.entriesSkipped[TimeProblem.Unreadable], 1);
    assert.deepEqual(report.unreadableTimes, [['ad.', 1]]);
    assert.equal(report.weeksWithoutEntries, 1);
    assert.equal(report.daysWithoutOwner, 2);
    assert.equal(report.subjectsFilledIn, 1);
  });

  it('creates an inactive school-year season for days no season covers', async () => {
    const report = await run();
    assert.deepEqual(report.seasonsCreated, ['2025/2026']);
    const created = (await SeasonModel.findOne({ name: '2025/2026' }))!;
    assert.deepEqual([created.startDate, created.endDate, created.active], ['2025-09-01', '2026-08-30', false]);

    const alan = (await user('alan@old.local'))!;
    const [week] = await AttendanceWeekModel.find({ userId: alan._id }).lean();
    assert.deepEqual([week!.seasonId.toString(), week!.weekNumber, week!.status], [created.id, 6, WeekStatus.Returned]);
    assert.equal(week!.submittedAt, null);
  });

  it('can run again without duplicating anything', async () => {
    await run();
    const again = await run();
    assert.equal(again.usersCreated, 0);
    assert.equal(again.usersAlreadyThere, 4);
    assert.equal(again.weeksCreated, 0);
    assert.equal(again.weeksAlreadyThere, 2);
    assert.deepEqual(again.seasonsCreated, []);
    assert.equal(await AttendanceWeekModel.countDocuments(), 2);
    assert.equal(await SeasonModel.countDocuments(), 2);
  });

  it('leaves users that already exist in the new app untouched', async () => {
    const { user: existing } = await createTestUser([UserRole.User], 'ada@old.local', 5);
    const report = await run();
    assert.equal(report.usersAlreadyThere, 1);
    const ada = (await UserModel.findById(existing._id))!;
    assert.deepEqual([ada.firstName, ada.class], ['Test', 5]);
    assert.equal(await AttendanceWeekModel.countDocuments({ userId: existing._id }), 1);
  });

  it('writes nothing on a dry run', async () => {
    const report = await run({ dryRun: true });
    assert.equal(report.usersCreated, 4);
    assert.equal(report.weeksCreated, 2);
    assert.equal(await UserModel.countDocuments(), 0);
    assert.equal(await AttendanceWeekModel.countDocuments(), 0);
    assert.equal(await SeasonModel.countDocuments(), 1);
  });
});
