import { Schema, Types, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { WeekStatus } from '@repa/shared';

/** Statuses that are actually stored (NotStarted means "no document"). */
const STORED_STATUSES = [WeekStatus.Draft, WeekStatus.Submitted, WeekStatus.Approved, WeekStatus.Returned];

const entrySchema = new Schema({
  subject: { type: String, required: true },
  description: { type: String, required: true },
  minutes: { type: Number, required: true },
});

const reviewSchema = new Schema(
  {
    comment: { type: String, default: null },
    reviewedAt: { type: Date, required: true },
    reviewerId: { type: Types.ObjectId, ref: 'User', required: true },
    reviewerName: { type: String, required: true },
  },
  { _id: false },
);

const attendanceWeekSchema = new Schema(
  {
    seasonId: { type: Types.ObjectId, ref: 'Season', required: true },
    userId: { type: Types.ObjectId, ref: 'User', required: true },
    weekNumber: { type: Number, required: true, min: 1 },
    status: { type: String, enum: STORED_STATUSES, required: true, default: WeekStatus.Draft },
    entries: { type: [entrySchema], default: [] },
    submittedAt: { type: Date, default: null },
    review: { type: reviewSchema, default: null },
  },
  { timestamps: true },
);

attendanceWeekSchema.index({ seasonId: 1, userId: 1, weekNumber: 1 }, { unique: true });
attendanceWeekSchema.index({ seasonId: 1, weekNumber: 1 });

export type AttendanceWeekDoc = HydratedDocument<InferSchemaType<typeof attendanceWeekSchema>>;

export const AttendanceWeekModel = model('AttendanceWeek', attendanceWeekSchema);
