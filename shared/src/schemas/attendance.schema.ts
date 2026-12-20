import { z } from 'zod';

export const SUBJECT_MAX_LENGTH = 20;
export const DESCRIPTION_MAX_LENGTH = 500;
export const ENTRY_MINUTES_MIN = 1;
/** One entry can't exceed a full day. */
export const ENTRY_MINUTES_MAX = 24 * 60;
export const ENTRIES_PER_WEEK_MAX = 200;
export const RETURN_COMMENT_MAX_LENGTH = 1000;

export const subjectSchema = z
  .string()
  .trim()
  .min(1, 'Class is required')
  .max(SUBJECT_MAX_LENGTH, `Class must be at most ${SUBJECT_MAX_LENGTH} characters`);

export const descriptionSchema = z
  .string()
  .trim()
  .min(1, 'Description is required')
  .max(DESCRIPTION_MAX_LENGTH, `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters`);

export const minutesSchema = z
  .number({ error: 'Duration is required' })
  .int('Duration must be whole minutes')
  .min(ENTRY_MINUTES_MIN, 'Duration must be at least 1 minute')
  .max(ENTRY_MINUTES_MAX, 'Duration cannot exceed 24 hours');

/** One attendance entry: a class (e.g. ETC), what was done, and how long it took. */
export const attendanceEntrySchema = z.strictObject({
  subject: subjectSchema,
  description: descriptionSchema,
  minutes: minutesSchema,
});

/** Body of PUT /api/attendance/weeks/:weekNumber/entries: replaces all entries of the week. */
export const saveWeekEntriesSchema = z.strictObject({
  entries: z.array(attendanceEntrySchema).max(ENTRIES_PER_WEEK_MAX, `At most ${ENTRIES_PER_WEEK_MAX} entries per week`),
});

/** Body of POST /api/review/weeks/:id/return. */
export const returnWeekSchema = z.strictObject({
  comment: z
    .string()
    .trim()
    .min(1, 'Tell the student what to fix')
    .max(RETURN_COMMENT_MAX_LENGTH, `Comment must be at most ${RETURN_COMMENT_MAX_LENGTH} characters`),
});

export type AttendanceEntryInput = z.input<typeof attendanceEntrySchema>;
export type SaveWeekEntriesRequest = z.input<typeof saveWeekEntriesSchema>;
export type SaveWeekEntriesInput = z.output<typeof saveWeekEntriesSchema>;
export type ReturnWeekRequest = z.input<typeof returnWeekSchema>;
