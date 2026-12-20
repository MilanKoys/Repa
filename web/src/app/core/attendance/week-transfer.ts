import {
  ENTRIES_PER_WEEK_MAX,
  ExportFormat,
  WEEK_EXPORT_VERSION,
  weekExportSchema,
  type AttendanceEntryInput,
  type WeekExport,
} from '@repa/shared';

/** Bigger files can't be a week of entries; refuse them before reading. */
export const WEEK_FILE_MAX_BYTES = 1024 * 1024;
export const WEEK_FILE_TYPE = 'application/json';
/** What the file picker offers. */
export const WEEK_FILE_ACCEPT = `${WEEK_FILE_TYPE},.json`;

export type WeekImportResult = { entries: AttendanceEntryInput[] } | { error: string };

/** The file a student downloads: pretty-printed so it can be read and checked by eye. */
export function weekExportJson(weekNumber: number, startDate: string, entries: AttendanceEntryInput[]): string {
  const file: WeekExport = {
    format: ExportFormat.Week,
    version: WEEK_EXPORT_VERSION,
    weekNumber,
    startDate,
    entries: entries.map(({ subject, description, minutes }) => ({ subject, description, minutes })),
  };
  return JSON.stringify(file, null, 2);
}

export const weekExportFileName = (weekNumber: number) => `repa-week-${weekNumber}.json`;

/** Reads a shared file back into entries, or says in plain words why it can't. */
export function parseWeekImport(text: string): WeekImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: "This file isn't valid JSON. Choose a file exported from Repa." };
  }
  if (!isObject(data) || data['format'] !== ExportFormat.Week) {
    return { error: "This file isn't a Repa week. Choose a file exported with “Export week”." };
  }
  if (data['version'] !== WEEK_EXPORT_VERSION) {
    return { error: 'This file comes from a newer version of Repa and can’t be read here.' };
  }
  const parsed = weekExportSchema.safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    const [, index] = issue.path;
    const where = typeof index === 'number' ? `Entry ${index + 1}: ` : '';
    return { error: `The file can't be imported. ${where}${issue.message}.` };
  }
  return { entries: parsed.data.entries };
}

/** Whether adding `adding` entries to a week holding `existing` stays within the limit. */
export const fitsInWeek = (existing: number, adding: number) => existing + adding <= ENTRIES_PER_WEEK_MAX;

/** Saves text as a file through the browser's download. */
export function downloadText(fileName: string, text: string, type = WEEK_FILE_TYPE): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
