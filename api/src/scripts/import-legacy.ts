/**
 * Import users and attendance from an old Repa mongodump.
 *
 * Usage: npm run import-legacy -w api -- <dump-folder> [options]
 *   --dry-run                 Show what would be imported; write nothing.
 *   --fallback-class <n>      Class for disabled accounts whose old class has no number (default 1).
 *   --default-subject <text>  Subject for entries that had none (default OTHER).
 *
 * <dump-folder> is the mongodump output; either the folder holding users.bson and
 * attendances.bson or its parent (e.g. dump/ or dump/repa/).
 */
import { parseArgs } from 'node:util';
import { CLASS_MAX, CLASS_MIN, WeekStatus } from '@repa/shared';
import { connectDb, disconnectDb } from '../config/db.js';
import { env } from '../config/env.js';
import { importLegacyDump, type ImportReport } from '../legacy/import.js';
import { readLegacyDump } from '../legacy/read-dump.js';
import { AttendanceWeekModel } from '../models/attendance-week.model.js';
import { SeasonModel } from '../models/season.model.js';
import { UserModel } from '../models/user.model.js';

const USAGE = 'Usage: npm run import-legacy -w api -- <dump-folder> [--dry-run] [--fallback-class <n>] [--default-subject <text>]';
const DEFAULT_FALLBACK_CLASS = CLASS_MIN;
const DEFAULT_SUBJECT = 'OTHER';
/** Description for entries that had none. */
const DEFAULT_DESCRIPTION = '—';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'dry-run': { type: 'boolean', default: false },
    'fallback-class': { type: 'string' },
    'default-subject': { type: 'string' },
  },
});

const folder = positionals[0];
const fallbackClass = values['fallback-class'] === undefined ? DEFAULT_FALLBACK_CLASS : Number(values['fallback-class']);
const defaultSubject = values['default-subject']?.trim() || DEFAULT_SUBJECT;
if (!folder || !Number.isInteger(fallbackClass) || fallbackClass < CLASS_MIN || fallbackClass > CLASS_MAX) {
  console.error(USAGE);
  process.exit(1);
}

const dump = readLegacyDump(folder);
console.log(`Reading ${dump.folder}: ${dump.users.length} users, ${dump.attendances.length} attendance days`);

await connectDb();
await Promise.all([UserModel.syncIndexes(), SeasonModel.syncIndexes(), AttendanceWeekModel.syncIndexes()]);
try {
  const report = await importLegacyDump(dump, {
    timeZone: env.APP_TIMEZONE,
    fallbackClass,
    defaultSubject,
    defaultDescription: DEFAULT_DESCRIPTION,
    dryRun: values['dry-run'],
  });
  printReport(report, values['dry-run']);
} finally {
  await disconnectDb();
}

function printReport(r: ImportReport, dryRun: boolean): void {
  const line = (label: string, value: unknown) => console.log(`  ${label.padEnd(38)} ${value}`);
  console.log(dryRun ? '\nDry run: nothing was written. This is what an import would do:' : '\nImport finished:');

  console.log('\nUsers');
  line('created', r.usersCreated);
  line('  of them admins (kept active)', r.adminsCreated);
  for (const [reason, count] of Object.entries(r.disabled)) line(`  disabled: ${reason}`, count);
  line('already in the new app (left as is)', r.usersAlreadyThere);
  line('duplicate email, merged', r.usersMergedDuplicateEmail);
  line('skipped: invalid email', r.usersSkippedInvalidEmail);

  console.log('\nSeasons');
  line('created (inactive)', r.seasonsCreated.length ? r.seasonsCreated.join(', ') : 'none');

  console.log('\nWeeks');
  line('created', r.weeksCreated);
  for (const status of [WeekStatus.Approved, WeekStatus.Submitted, WeekStatus.Returned, WeekStatus.Draft]) {
    line(`  ${status}`, r.weeksByStatus[status]);
  }
  line('already in the new app (left as is)', r.weeksAlreadyThere);
  line('skipped: no readable entries', r.weeksWithoutEntries);
  line('days skipped: owner not in the dump', r.daysWithoutOwner);
  line('days skipped: no date', r.daysWithoutDate);

  console.log('\nEntries');
  line('imported', r.entriesImported);
  for (const [problem, count] of Object.entries(r.entriesSkipped)) line(`skipped: time ${problem}`, count);
  line('cut: over 200 in one week', r.entriesCutOver200);
  line(`class filled in as "${defaultSubject}"`, r.subjectsFilledIn);
  line(`description filled in as "${DEFAULT_DESCRIPTION}"`, r.descriptionsFilledIn);
  if (r.unreadableTimes.length) {
    console.log('\nMost common unreadable times');
    for (const [time, count] of r.unreadableTimes) line(JSON.stringify(time), count);
  }
  if (!dryRun && r.usersCreated) {
    console.log('\nImported users have no usable password: they set one with "Forgot password" on the sign-in page.');
  }
}
