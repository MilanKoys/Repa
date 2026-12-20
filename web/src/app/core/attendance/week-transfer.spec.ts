import { ENTRIES_PER_WEEK_MAX, ExportFormat, WEEK_EXPORT_VERSION } from '@repa/shared';
import { fitsInWeek, parseWeekImport, weekExportFileName, weekExportJson } from './week-transfer';

const ENTRIES = [
  { subject: 'ETC', description: 'Soldering', minutes: 90 },
  { subject: 'ZWL', description: 'Welding', minutes: 45 },
];
const file = (overrides: object) => JSON.stringify({ format: ExportFormat.Week, version: WEEK_EXPORT_VERSION, entries: ENTRIES, ...overrides });

describe('week transfer', () => {
  it('round-trips a week through its JSON file', () => {
    const json = weekExportJson(3, '2026-09-21', ENTRIES);
    expect(JSON.parse(json)).toEqual({ format: ExportFormat.Week, version: WEEK_EXPORT_VERSION, weekNumber: 3, startDate: '2026-09-21', entries: ENTRIES });
    expect(parseWeekImport(json)).toEqual({ entries: ENTRIES });
    expect(weekExportFileName(3)).toBe('repa-week-3.json');
  });

  it('leaves out anything but the entry fields', () => {
    const json = weekExportJson(1, '2026-09-07', [{ ...ENTRIES[0]!, id: 'x' } as never]);
    expect(JSON.parse(json).entries[0]).toEqual(ENTRIES[0]);
  });

  it('accepts files without the optional week details', () => {
    expect(parseWeekImport(file({}))).toEqual({ entries: ENTRIES });
  });

  it('explains why a file is refused', () => {
    expect(parseWeekImport('not json')).toEqual({ error: expect.stringContaining("isn't valid JSON") });
    expect(parseWeekImport('[1, 2]')).toEqual({ error: expect.stringContaining("isn't a Repa week") });
    expect(parseWeekImport(file({ format: 'other' }))).toEqual({ error: expect.stringContaining("isn't a Repa week") });
    expect(parseWeekImport(file({ version: WEEK_EXPORT_VERSION + 1 }))).toEqual({ error: expect.stringContaining('newer version') });
    expect(parseWeekImport(file({ entries: [] }))).toEqual({ error: expect.stringContaining('no entries') });
    expect(parseWeekImport(file({ entries: [ENTRIES[0], { ...ENTRIES[1], minutes: 0 }] }))).toEqual({
      error: expect.stringMatching(/^The file can't be imported\. Entry 2: /),
    });
    expect(parseWeekImport(file({ entries: [{ ...ENTRIES[0], extra: true }] }))).toEqual({ error: expect.stringContaining('Entry 1') });
  });

  it('checks the week limit', () => {
    expect(fitsInWeek(ENTRIES_PER_WEEK_MAX - 2, 2)).toBe(true);
    expect(fitsInWeek(ENTRIES_PER_WEEK_MAX - 1, 2)).toBe(false);
  });
});
