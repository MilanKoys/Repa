import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import type { Season } from '@repa/shared';

const seasonSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    /** Monday of week 1, YYYY-MM-DD. */
    startDate: { type: String, required: true },
    /** Optional last day, YYYY-MM-DD. */
    endDate: { type: String, default: null },
    active: { type: Boolean, required: true, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// At most one active season.
seasonSchema.index({ active: 1 }, { unique: true, partialFilterExpression: { active: true } });

export type SeasonDoc = HydratedDocument<InferSchemaType<typeof seasonSchema>>;

export const SeasonModel = model('Season', seasonSchema);

export function toSeasonDto(doc: SeasonDoc): Season {
  return {
    id: doc.id as string,
    name: doc.name,
    startDate: doc.startDate,
    endDate: doc.endDate ?? null,
    active: doc.active,
    createdAt: doc.createdAt.toISOString(),
  };
}
