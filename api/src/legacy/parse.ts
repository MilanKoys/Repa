/**
 * Pure helpers that turn messy old values into the new data shape.
 * Nothing here touches the database, so every rule is unit-tested on its own.
 */
import {
  CLASS_MAX,
  CLASS_MIN,
  DESCRIPTION_MAX_LENGTH,
  ENTRY_MINUTES_MAX,
  NAME_MAX_LENGTH,
  SUBJECT_MAX_LENGTH,
  WeekStatus,
  addDays,
  mondayOf,
} from '@repa/shared';
import { LegacyStatus } from './legacy-types.js';

const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const NOON = 12 * MINUTES_PER_HOUR;
/** An end time before this is an afternoon hour on a 12-hour clock: school never ends before 8:00. */
const EARLIEST_SCHOOL_END = 8 * MINUTES_PER_HOUR;

/** Why an entry's time could not be turned into minutes. */
export enum TimeProblem {
  Blank = 'blank',
  Zero = 'zero',
  Unreadable = 'unreadable',
}

export type MinutesResult = { minutes: number } | { problem: TimeProblem };

/** "2", "6.5", "3,5", "2h", "7 H": hours. */
const HOURS = /^(\d+(?:[.,]\d+)?)\s*h?$/i;
/** One clock time: "8", "8:00", "08.30", "16:0" (a single minute digit means tens: 16:3 = 16:30). */
const CLOCK = String.raw`(\d{1,2})(?:[:.](\d{1,2}))?`;
/** "8:00-9:35", "8:00 - 9:35", "14-15", "13:00 15:00". */
const RANGE = new RegExp(String.raw`^${CLOCK}\s*(?:[-–—]|\s)\s*${CLOCK}$`);
/** "9:45:10:30": a range typed with a colon instead of a dash. */
const COLON_RANGE = /^(\d{1,2}):(\d{2}):(\d{1,2}):(\d{2})$/;

function clockMinutes(hours: string, minutes: string | undefined): number | null {
  const h = Number(hours);
  const m = minutes === undefined ? 0 : minutes.length === 1 ? Number(minutes) * 10 : Number(minutes);
  if (h > HOURS_PER_DAY || m >= MINUTES_PER_HOUR) return null;
  return h * MINUTES_PER_HOUR + m;
}

function rangeMinutes(text: string): number | null {
  const match = RANGE.exec(text) ?? COLON_RANGE.exec(text);
  if (!match) return null;
  const start = clockMinutes(match[1]!, match[2]);
  let end = clockMinutes(match[3]!, match[4]);
  if (start === null || end === null) return null;
  // "12:35 - 2:15", "11:45-1": an afternoon end written on a 12-hour clock.
  if (end <= start && end < EARLIEST_SCHOOL_END) end += NOON;
  if (end <= start) return null;
  return end - start;
}

/**
 * Minutes of an old entry's `time`. Bare numbers are hours (the old app's unit);
 * clock ranges become their real length; several ranges separated by commas add up.
 */
export function parseLegacyMinutes(time: string | null | undefined): MinutesResult {
  const text = (time ?? '').trim().replace(/;/g, ':');
  if (!text) return { problem: TimeProblem.Blank };

  let minutes: number | null = null;
  const hours = HOURS.exec(text);
  if (hours) {
    minutes = Math.round(Number(hours[1]!.replace(',', '.')) * MINUTES_PER_HOUR);
  } else if (/[-–—]/.test(text) && text.includes(',')) {
    const parts = text.split(',').map((part) => rangeMinutes(part.trim()));
    minutes = parts.every((part) => part !== null) ? parts.reduce<number>((sum, part) => sum + part!, 0) : null;
  } else {
    minutes = rangeMinutes(text);
  }

  if (minutes === null || minutes > ENTRY_MINUTES_MAX) return { problem: TimeProblem.Unreadable };
  if (minutes === 0) return { problem: TimeProblem.Zero };
  return { minutes };
}

/** Why an imported account starts disabled. */
export enum DisableReason {
  ExtraClassText = 'class has extra text',
  NoClass = 'no class',
  Deleted = 'deleted in the old app',
}

export interface ClassResult {
  /** The class number to store (the fallback when the old class has none). */
  classNumber: number;
  /** Set when the account should start disabled. */
  disableReason: DisableReason | null;
}

/** "3.V.", "3.v", "3. V" — a plain class: number, V, nothing else. */
const CLEAN_CLASS = /^\s*(\d{1,4})\s*\.\s*v\s*\.?\s*$/i;
const LEADING_NUMBER = /^\s*(\d{1,4})/;

const inClassRange = (value: number) => value >= CLASS_MIN && value <= CLASS_MAX;

/**
 * "1.V" style classes import as active accounts. Anything with extra text ("4.V.2026",
 * "Old", "PDM") or no class at all imports disabled, keeping a leading number if there is one.
 */
export function parseLegacyClass(value: string | null | undefined, fallbackClass: number): ClassResult {
  const text = value?.trim() ?? '';
  const clean = CLEAN_CLASS.exec(text);
  if (clean && inClassRange(Number(clean[1]))) return { classNumber: Number(clean[1]), disableReason: null };

  const leading = LEADING_NUMBER.exec(text);
  const classNumber = leading && inClassRange(Number(leading[1])) ? Number(leading[1]) : fallbackClass;
  return { classNumber, disableReason: text ? DisableReason.ExtraClassText : DisableReason.NoClass };
}

/** Last name used when the old record has none and the username cannot be split. */
export const UNKNOWN_LAST_NAME = '—';

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const clip = (text: string, max: number) => text.trim().slice(0, max).trim();

/**
 * First and last name. Missing names come from the username ("jan.novak" -> Jan Novak);
 * a first name holding two words fills a missing last name.
 */
export function parseLegacyName(
  firstname: string | null | undefined,
  surname: string | null | undefined,
  username: string | null | undefined,
): { firstName: string; lastName: string } {
  let first = firstname?.trim() ?? '';
  let last = surname?.trim() ?? '';

  if (!first && !last) {
    const parts = (username ?? '').trim().split(/[\s._-]+/).filter(Boolean).map(capitalize);
    first = parts[0] ?? '';
    last = parts.slice(1).join(' ');
  } else if (!last && /\s/.test(first)) {
    const words = first.split(/\s+/);
    last = words.pop()!;
    first = words.join(' ');
  }

  return {
    firstName: clip(first || (username ?? '').trim() || UNKNOWN_LAST_NAME, NAME_MAX_LENGTH),
    lastName: clip(last || UNKNOWN_LAST_NAME, NAME_MAX_LENGTH),
  };
}

const LEGACY_STATUS: Record<LegacyStatus, WeekStatus> = {
  [LegacyStatus.Draft]: WeekStatus.Draft,
  [LegacyStatus.Submitted]: WeekStatus.Submitted,
  [LegacyStatus.Returned]: WeekStatus.Returned,
  [LegacyStatus.Approved]: WeekStatus.Approved,
};

/** Old numeric status; anything unknown counts as a draft, so nothing gets locked by mistake. */
export function mapLegacyStatus(status: number | null | undefined): WeekStatus {
  return LEGACY_STATUS[status as LegacyStatus] ?? WeekStatus.Draft;
}

/** From least to most finished: a week takes the least finished status among its days. */
const STATUS_RANK = [WeekStatus.Draft, WeekStatus.Returned, WeekStatus.Submitted, WeekStatus.Approved];

export function leastFinished(a: WeekStatus, b: WeekStatus): WeekStatus {
  return STATUS_RANK.indexOf(a) <= STATUS_RANK.indexOf(b) ? a : b;
}

/** Subject and description cut to the new limits; blanks get the given placeholders. */
export function cleanEntryText(
  subject: string | null | undefined,
  description: string | null | undefined,
  placeholders: { subject: string; description: string },
): { subject: string; description: string } {
  return {
    subject: clip(subject ?? '', SUBJECT_MAX_LENGTH) || placeholders.subject,
    description: clip(description ?? '', DESCRIPTION_MAX_LENGTH) || placeholders.description,
  };
}

/** First month of a school year (September). */
const SCHOOL_YEAR_START_MONTH = 9;

/** Monday of the week holding 1 September of `year`: the first day of that school year. */
const schoolYearStart = (year: number) => mondayOf(`${year}-${String(SCHOOL_YEAR_START_MONTH).padStart(2, '0')}-01`);

/**
 * The school year a date falls in, as a season. A school year starts on the Monday of the
 * week holding 1 September and ends the day before the next one starts, so seasons never
 * overlap and late-August days of that week already belong to the new year.
 */
export function schoolYearSeason(isoDate: string): { name: string; startDate: string; endDate: string } {
  const year = Number(isoDate.slice(0, 4));
  const startYear = isoDate >= schoolYearStart(year) ? year : year - 1;
  return {
    name: `${startYear}/${startYear + 1}`,
    startDate: schoolYearStart(startYear),
    endDate: addDays(schoolYearStart(startYear + 1), -1),
  };
}
