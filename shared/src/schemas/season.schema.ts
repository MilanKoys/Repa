import { z } from 'zod';
import { isIsoDate } from '../utils/calendar.js';

export const isoDateSchema = z.string().refine(isIsoDate, 'Enter a valid date');

const seasonFields = {
  name: z.string().trim().min(1, 'Name is required').max(100),
  /** Any day in the first week; the season starts on that week's Monday. */
  startDate: isoDateSchema,
  /** Optional last day; weeks after the one containing it never unlock. */
  endDate: isoDateSchema.nullable().optional(),
};

const endNotBeforeStart = (value: { startDate?: string; endDate?: string | null }) =>
  !value.startDate || !value.endDate || value.endDate >= value.startDate;
const END_BEFORE_START = { message: 'End date must be on or after the start date', path: ['endDate'] };

/** Body of POST /api/seasons. */
export const createSeasonSchema = z
  .strictObject({ ...seasonFields, active: z.boolean().default(false) })
  .refine(endNotBeforeStart, END_BEFORE_START);

/** Body of PATCH /api/seasons/:id. */
export const updateSeasonSchema = z
  .strictObject(seasonFields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update')
  .refine(endNotBeforeStart, END_BEFORE_START);

export type CreateSeasonRequest = z.input<typeof createSeasonSchema>;
export type CreateSeasonInput = z.output<typeof createSeasonSchema>;
export type UpdateSeasonRequest = z.input<typeof updateSeasonSchema>;
export type UpdateSeasonInput = z.output<typeof updateSeasonSchema>;
