import { z } from 'zod';
import {
  descriptionSchema,
  minutesSchema,
  subjectSchema,
  type AttendanceEntry,
  type SaveWeekEntriesRequest,
} from '@repa/shared';

export interface EntryFormModel {
  subject: string;
  description: string;
  /** Null until a number is entered. */
  minutes: number | null;
}

/** A week is one list of entries, in the order the student wrote them. */
export interface WeekFormModel {
  entries: EntryFormModel[];
}

/** Same field rules as the API (shared schemas). */
export const entryFormSchema = z.object({ subject: subjectSchema, description: descriptionSchema, minutes: minutesSchema });
export const weekFormSchema = z.object({ entries: z.array(entryFormSchema) });

export const emptyEntry = (): EntryFormModel => ({ subject: '', description: '', minutes: null });

/** True when the student has typed anything into an entry. */
export const hasContent = (entry: EntryFormModel) =>
  entry.subject.trim() !== '' || entry.description.trim() !== '' || entry.minutes !== null;

export function toWeekForm(entries: AttendanceEntry[]): WeekFormModel {
  return { entries: entries.map(({ subject, description, minutes }) => ({ subject, description, minutes })) };
}

/** The API's entry list. Call only on a valid form. */
export function toSaveRequest(model: WeekFormModel): SaveWeekEntriesRequest {
  return {
    entries: model.entries.map((entry) => ({ subject: entry.subject, description: entry.description, minutes: entry.minutes! })),
  };
}

export const minutesOf = (entries: EntryFormModel[]) =>
  entries.reduce((sum, entry) => sum + (Number.isFinite(entry.minutes) ? (entry.minutes ?? 0) : 0), 0);

/** One-tap durations: one, two and three 45-minute lessons. */
export const QUICK_MINUTES = [45, 90, 135] as const;
