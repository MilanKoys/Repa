/**
 * Imports users and their attendance from an old Repa dump into the new data shape:
 * old days are grouped into season weeks, entries keep their order, `place` is dropped.
 * Re-running is safe: users are matched by email and weeks that already exist are left alone.
 */
import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import {
  DAYS_PER_WEEK,
  ENTRIES_PER_WEEK_MAX,
  UserRole,
  WeekStatus,
  daysBetween,
  emailSchema,
  todayIn,
} from '@repa/shared';
import { hashPassword } from '../auth/password.js';
import { AttendanceWeekModel } from '../models/attendance-week.model.js';
import { SeasonModel } from '../models/season.model.js';
import { UserModel } from '../models/user.model.js';
import { LEGACY_ADMIN_ROLE, type LegacyAttendance, type LegacyUser } from './legacy-types.js';
import {
  DisableReason,
  TimeProblem,
  cleanEntryText,
  leastFinished,
  mapLegacyStatus,
  parseLegacyClass,
  parseLegacyMinutes,
  parseLegacyName,
  schoolYearSeason,
} from './parse.js';
import type { LegacyDump } from './read-dump.js';

export interface ImportOptions {
  /** Zone the old dates were written in; days are stored as local midnight. */
  timeZone: string;
  /** Class for accounts whose old class holds no number (they import disabled). */
  fallbackClass: number;
  /** Subject for entries that had none. */
  defaultSubject: string;
  /** Description for entries that had none. */
  defaultDescription: string;
  /** Plan and report only; write nothing. */
  dryRun: boolean;
}

/** How many of each thing happened, for the summary the script prints. */
export interface ImportReport {
  dumpUsers: number;
  dumpDays: number;
  usersCreated: number;
  usersAlreadyThere: number;
  usersSkippedInvalidEmail: number;
  usersMergedDuplicateEmail: number;
  adminsCreated: number;
  disabled: Record<DisableReason, number>;
  seasonsCreated: string[];
  daysWithoutOwner: number;
  daysWithoutDate: number;
  weeksCreated: number;
  weeksAlreadyThere: number;
  weeksWithoutEntries: number;
  weeksByStatus: Record<WeekStatus, number>;
  entriesImported: number;
  entriesSkipped: Record<TimeProblem, number>;
  entriesCutOver200: number;
  subjectsFilledIn: number;
  descriptionsFilledIn: number;
  /** Most common unreadable times, to judge whether the rules missed a pattern. */
  unreadableTimes: Array<[time: string, count: number]>;
}

interface SeasonRef {
  id: Types.ObjectId;
  name: string;
  startDate: string;
  endDate: string | null;
  isNew: boolean;
}

interface PlannedWeek {
  seasonId: Types.ObjectId;
  userId: Types.ObjectId;
  weekNumber: number;
  status: WeekStatus;
  entries: Array<{ subject: string; description: string; minutes: number }>;
  lastDay: Date;
}

const UNREADABLE_SAMPLES = 15;

function emptyReport(dump: LegacyDump): ImportReport {
  return {
    dumpUsers: dump.users.length,
    dumpDays: dump.attendances.length,
    usersCreated: 0,
    usersAlreadyThere: 0,
    usersSkippedInvalidEmail: 0,
    usersMergedDuplicateEmail: 0,
    adminsCreated: 0,
    disabled: { [DisableReason.ExtraClassText]: 0, [DisableReason.NoClass]: 0, [DisableReason.Deleted]: 0 },
    seasonsCreated: [],
    daysWithoutOwner: 0,
    daysWithoutDate: 0,
    weeksCreated: 0,
    weeksAlreadyThere: 0,
    weeksWithoutEntries: 0,
    weeksByStatus: {
      [WeekStatus.NotStarted]: 0,
      [WeekStatus.Draft]: 0,
      [WeekStatus.Submitted]: 0,
      [WeekStatus.Approved]: 0,
      [WeekStatus.Returned]: 0,
    },
    entriesImported: 0,
    entriesSkipped: { [TimeProblem.Blank]: 0, [TimeProblem.Zero]: 0, [TimeProblem.Unreadable]: 0 },
    entriesCutOver200: 0,
    subjectsFilledIn: 0,
    descriptionsFilledIn: 0,
    unreadableTimes: [],
  };
}

export async function importLegacyDump(dump: LegacyDump, options: ImportOptions): Promise<ImportReport> {
  const report = emptyReport(dump);

  // ---------- Users: matched by email; old ids map to new ones ----------
  const existingUsers = new Map(
    (await UserModel.find({}, { email: 1 }).lean()).map((user) => [user.email, user._id]),
  );
  const userIdByEmail = new Map<string, Types.ObjectId>();
  const userIdByLegacyId = new Map<string, Types.ObjectId>();
  const newUsers: Array<Record<string, unknown>> = [];

  // Live accounts first, so a duplicate email keeps the account that was still in use.
  const legacyUsers = [...dump.users].sort((a, b) => Number(Boolean(a.deleted)) - Number(Boolean(b.deleted)));
  for (const legacy of legacyUsers) {
    const email = emailSchema.safeParse(legacy.email ?? '');
    if (!email.success) {
      report.usersSkippedInvalidEmail++;
      continue;
    }
    let userId = userIdByEmail.get(email.data);
    if (userId) {
      report.usersMergedDuplicateEmail++;
    } else if (existingUsers.has(email.data)) {
      userId = existingUsers.get(email.data)!;
      report.usersAlreadyThere++;
    } else {
      userId = new Types.ObjectId();
      newUsers.push(toNewUser(legacy, userId, email.data, options, report));
    }
    userIdByEmail.set(email.data, userId);
    if (legacy.id) userIdByLegacyId.set(String(legacy.id), userId);
  }
  report.usersCreated = newUsers.length;

  // ---------- Seasons: the one covering each day, or a new school-year season ----------
  const seasons: SeasonRef[] = (await SeasonModel.find().lean()).map((season) => ({
    id: season._id,
    name: season.name,
    startDate: season.startDate,
    endDate: season.endDate ?? null,
    isNew: false,
  }));
  const seasonFor = (isoDate: string): SeasonRef => {
    const covering = seasons
      .filter((season) => season.startDate <= isoDate && (!season.endDate || season.endDate >= isoDate))
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    if (covering[0]) return covering[0];
    const created: SeasonRef = { id: new Types.ObjectId(), ...schoolYearSeason(isoDate), isNew: true };
    seasons.push(created);
    return created;
  };

  // ---------- Days grouped into weeks, in date order ----------
  const weeks = new Map<string, PlannedWeek>();
  const unreadable = new Map<string, number>();
  const days = dump.attendances
    .filter((day) => {
      if (!(day.date instanceof Date)) report.daysWithoutDate++;
      return day.date instanceof Date;
    })
    .sort((a, b) => a.date!.getTime() - b.date!.getTime());

  for (const day of days) {
    const userId = ownerOf(day, userIdByLegacyId);
    if (!userId) {
      report.daysWithoutOwner++;
      continue;
    }
    const isoDate = todayIn(options.timeZone, day.date!);
    const season = seasonFor(isoDate);
    const weekNumber = Math.floor(daysBetween(season.startDate, isoDate) / DAYS_PER_WEEK) + 1;
    const key = `${userId.toString()}|${season.id.toString()}|${weekNumber}`;
    const status = mapLegacyStatus(day.status);

    const week = weeks.get(key) ?? { seasonId: season.id, userId, weekNumber, status, entries: [], lastDay: day.date! };
    week.status = leastFinished(week.status, status);
    week.lastDay = day.date!;
    for (const entry of day.content ?? []) {
      const parsed = parseLegacyMinutes(entry.time);
      if ('problem' in parsed) {
        report.entriesSkipped[parsed.problem]++;
        if (parsed.problem === TimeProblem.Unreadable) {
          const time = (entry.time ?? '').trim();
          unreadable.set(time, (unreadable.get(time) ?? 0) + 1);
        }
        continue;
      }
      const text = cleanEntryText(entry.class, entry.description, {
        subject: options.defaultSubject,
        description: options.defaultDescription,
      });
      if (!entry.class?.trim()) report.subjectsFilledIn++;
      if (!entry.description?.trim()) report.descriptionsFilledIn++;
      week.entries.push({ ...text, minutes: parsed.minutes });
    }
    weeks.set(key, week);
  }
  report.unreadableTimes = [...unreadable].sort((a, b) => b[1] - a[1]).slice(0, UNREADABLE_SAMPLES);

  // ---------- Weeks to write: not empty, not already in the new app ----------
  const existingSeasonIds = seasons.filter((season) => !season.isNew).map((season) => season.id);
  const existingWeeks = new Set(
    (
      await AttendanceWeekModel.find({ seasonId: { $in: existingSeasonIds } }, { seasonId: 1, userId: 1, weekNumber: 1 }).lean()
    ).map((week) => `${week.userId.toString()}|${week.seasonId.toString()}|${week.weekNumber}`),
  );
  const newWeeks: PlannedWeek[] = [];
  for (const [key, week] of weeks) {
    if (week.entries.length === 0) {
      report.weeksWithoutEntries++;
      continue;
    }
    if (existingWeeks.has(key)) {
      report.weeksAlreadyThere++;
      continue;
    }
    if (week.entries.length > ENTRIES_PER_WEEK_MAX) {
      report.entriesCutOver200 += week.entries.length - ENTRIES_PER_WEEK_MAX;
      week.entries = week.entries.slice(0, ENTRIES_PER_WEEK_MAX);
    }
    report.entriesImported += week.entries.length;
    report.weeksByStatus[week.status]++;
    newWeeks.push(week);
  }
  report.weeksCreated = newWeeks.length;

  // Only seasons that ended up holding an imported week are created.
  const usedSeasonIds = new Set(newWeeks.map((week) => week.seasonId.toString()));
  const newSeasons = seasons.filter((season) => season.isNew && usedSeasonIds.has(season.id.toString()));
  report.seasonsCreated = newSeasons.map((season) => season.name).sort();

  if (options.dryRun) return report;

  // ---------- Write ----------
  if (newUsers.length) {
    // Nobody knows this password: imported users choose their own through "Forgot password".
    const unusableHash = await hashPassword(randomBytes(32).toString('base64url'));
    await UserModel.insertMany(
      newUsers.map((user) => ({ ...user, passwordHash: unusableHash })),
      { timestamps: false },
    );
  }
  if (newSeasons.length) {
    await SeasonModel.insertMany(
      newSeasons.map((season) => ({
        _id: season.id,
        name: season.name,
        startDate: season.startDate,
        endDate: season.endDate,
        active: false,
      })),
    );
  }
  const WRITE_BATCH = 1000;
  for (let i = 0; i < newWeeks.length; i += WRITE_BATCH) {
    await AttendanceWeekModel.insertMany(
      newWeeks.slice(i, i + WRITE_BATCH).map((week) => ({
        seasonId: week.seasonId,
        userId: week.userId,
        weekNumber: week.weekNumber,
        status: week.status,
        entries: week.entries,
        submittedAt: week.status === WeekStatus.Submitted || week.status === WeekStatus.Approved ? week.lastDay : null,
        review: null,
      })),
    );
  }
  return report;
}

function toNewUser(
  legacy: LegacyUser,
  userId: Types.ObjectId,
  email: string,
  options: ImportOptions,
  report: ImportReport,
): Record<string, unknown> {
  const isAdmin = legacy.role === LEGACY_ADMIN_ROLE;
  const { classNumber, disableReason } = parseLegacyClass(legacy.class, options.fallbackClass);
  // Admins keep access whatever their old class says ("PDM" for staff); deleted accounts never do.
  const reason = legacy.deleted ? DisableReason.Deleted : isAdmin ? null : disableReason;
  if (reason) report.disabled[reason]++;
  if (isAdmin) report.adminsCreated++;
  return {
    _id: userId,
    email,
    ...parseLegacyName(legacy.firstname, legacy.surname, legacy.username),
    class: classNumber,
    roles: [isAdmin ? UserRole.Admin : UserRole.User],
    disabled: reason !== null,
    createdAt: legacy.created instanceof Date ? legacy.created : new Date(),
  };
}

/** The new user id of an old day's owner; old data also holds numbers and nulls here. */
function ownerOf(day: LegacyAttendance, userIdByLegacyId: Map<string, Types.ObjectId>): Types.ObjectId | undefined {
  if (day.user === null || day.user === undefined) return undefined;
  return userIdByLegacyId.get(String(day.user));
}
