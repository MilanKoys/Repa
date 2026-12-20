import { z } from 'zod';
import { ENTRIES_PER_WEEK_MAX, attendanceEntrySchema } from './attendance.schema.js';
import { isoDateSchema } from './season.schema.js';

/** Marks a file as a Repa week export, so other JSON files are recognised and refused. */
export enum ExportFormat {
  Week = 'repa.week',
}

/** Bumped when the file shape changes in a way older readers can't follow. */
export const WEEK_EXPORT_VERSION = 1;

/**
 * A week's entries as a file students share with each other. Only the entries are
 * read back; the week number and dates are there for people opening the file.
 * Unknown extra fields are ignored so later versions can add some.
 */
export const weekExportSchema = z.object({
  format: z.literal(ExportFormat.Week),
  version: z.literal(WEEK_EXPORT_VERSION),
  weekNumber: z.number().int().positive().optional(),
  startDate: isoDateSchema.optional(),
  entries: z
    .array(attendanceEntrySchema)
    .min(1, 'The file has no entries')
    .max(ENTRIES_PER_WEEK_MAX, `At most ${ENTRIES_PER_WEEK_MAX} entries per week`),
});

export type WeekExport = z.input<typeof weekExportSchema>;
