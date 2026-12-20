/**
 * Calendar-date helpers. Dates are ISO strings (YYYY-MM-DD) with no time or zone,
 * so a week never shifts by a day between server and browser.
 */

export const DAYS_PER_WEEK = 7;
/** Weeks run Monday to Friday. */
export const SCHOOL_DAYS_PER_WEEK = 5;
const MS_PER_DAY = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date in YYYY-MM-DD form. */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return toIsoDate(date) === value;
}

const toUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIsoDate = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(iso: string, days: number): string {
  return toIsoDate(new Date(toUtc(iso).getTime() + days * MS_PER_DAY));
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toUtc(toIso).getTime() - toUtc(fromIso).getTime()) / MS_PER_DAY);
}

/** The Monday of the week containing the date. */
export function mondayOf(iso: string): string {
  const weekday = (toUtc(iso).getUTCDay() + 6) % DAYS_PER_WEEK; // Monday = 0
  return addDays(iso, -weekday);
}

/** Today's date in a time zone, e.g. todayIn('Europe/Bratislava'). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Monday of week `weekNumber` (1-based) of a season starting on `seasonStart` (a Monday). */
export function weekStart(seasonStart: string, weekNumber: number): string {
  return addDays(seasonStart, (weekNumber - 1) * DAYS_PER_WEEK);
}

/** The school days (Monday-Friday) of the week starting on `monday`. */
export function schoolDays(monday: string): string[] {
  return Array.from({ length: SCHOOL_DAYS_PER_WEEK }, (_, i) => addDays(monday, i));
}

/**
 * How many weeks of a season are unlocked on `today`: each week unlocks on its Monday.
 * 0 before the season starts; never beyond the week containing `seasonEnd`.
 */
export function unlockedWeekCount(seasonStart: string, today: string, seasonEnd?: string | null): number {
  if (today < seasonStart) return 0;
  const current = Math.floor(daysBetween(seasonStart, today) / DAYS_PER_WEEK) + 1;
  if (!seasonEnd) return current;
  const last = Math.floor(daysBetween(seasonStart, seasonEnd) / DAYS_PER_WEEK) + 1;
  return Math.max(0, Math.min(current, last));
}

/** "2 h 45 min", "45 min", "3 h". */
export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes} min`;
  return minutes ? `${hours} h ${minutes} min` : `${hours} h`;
}
