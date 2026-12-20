import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiErrorCode, ApiPath, ExportFormat, WEEK_EXPORT_VERSION, WeekStatus, buildApiPath, type AttendanceWeek } from '@repa/shared';
import { testWeek } from '../../../testing/attendance-fixtures';
import { TEST_USER, storeSession } from '../../../testing/auth-fixtures';
import { click, query, queryAll, settle, submitForm, text, typeInto } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { AttendanceWeekPage } from './attendance-week.page';

const WEEK_URL = buildApiPath(ApiPath.AttendanceWeek, { weekNumber: '1' });
const ENTRIES_URL = buildApiPath(ApiPath.AttendanceWeekEntries, { weekNumber: '1' });
const SUBMIT_URL = buildApiPath(ApiPath.AttendanceWeekSubmit, { weekNumber: '1' });

describe('AttendanceWeekPage', () => {
  let fixture: ComponentFixture<AttendanceWeekPage>;
  let http: HttpTestingController;

  async function setup(week: AttendanceWeek): Promise<void> {
    storeSession({ user: TEST_USER });
    TestBed.configureTestingModule({
      imports: [AttendanceWeekPage],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AttendanceWeekPage);
    fixture.componentRef.setInput('weekNumber', '1');
    await fixture.whenStable();
    http.expectOne(WEEK_URL).flush({ data: week });
    await fixture.whenStable();
  }

  async function pressEnter(selector: string): Promise<void> {
    query(fixture, selector)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle(fixture);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('shows the week as a band, a total and one row per entry', async () => {
    await setup(testWeek());
    expect(query(fixture, 'app-week-band')).not.toBeNull();
    expect(text(fixture, '[data-testid=week-total]')).toContain('45 min');
    const rows = queryAll(fixture, '[data-testid=entry-block]');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain('ETC');
    expect(rows[0]!.textContent).toContain('Soldering');
    expect(queryAll(fixture, '[data-testid=entry-editor]')).toHaveLength(0);
  });

  it('opens an entry for editing and closes it back into a row', async () => {
    await setup(testWeek());
    await click(fixture, '[data-testid=entry-block]');
    expect(query<HTMLInputElement>(fixture, '#subject-0')!.value).toBe('ETC');
    expect(query<HTMLInputElement>(fixture, '#minutes-0')!.value).toBe('45');
    await typeInto(fixture, '#subject-0', 'ZWL');
    await click(fixture, '[data-testid=entry-done]');
    expect(queryAll(fixture, '[data-testid=entry-editor]')).toHaveLength(0);
    expect(text(fixture, '[data-testid=entry-block]')).toContain('ZWL');
    expect(query(fixture, '[data-testid=unsaved]')).not.toBeNull();
  });

  it('previews the entry being written as the row it will become', async () => {
    await setup(testWeek());
    expect(text(fixture, '.composer__ghost')).toBe('What you did appears here');
    await typeInto(fixture, '#new-subject', 'ZWL');
    await typeInto(fixture, '#new-description', 'Welding');
    await typeInto(fixture, '#new-minutes', '90');
    expect(text(fixture, '.composer__tile')).toBe('ZWL');
    expect(text(fixture, '.composer__ghost')).toBe('Welding');
    expect(text(fixture, '.composer__min')).toBe('1 h 30 min');
  });

  it('adds entries from the composer with Enter and saves them in order', async () => {
    await setup(testWeek());
    await typeInto(fixture, '#new-subject', 'ZWL');
    await typeInto(fixture, '#new-description', 'Welding');
    await click(fixture, '[data-testid=quick-minutes]:nth-child(2)');
    await pressEnter('#new-description');
    expect(queryAll(fixture, '[data-testid=entry-block]')).toHaveLength(2);
    // The composer is empty again, ready for the next entry.
    expect(query<HTMLInputElement>(fixture, '#new-subject')!.value).toBe('');
    expect(text(fixture, '[data-testid=week-total]')).toContain('2 h 15 min');

    await submitForm(fixture);
    const req = http.expectOne(ENTRIES_URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      entries: [
        { subject: 'ETC', description: 'Soldering', minutes: 45 },
        { subject: 'ZWL', description: 'Welding', minutes: 90 },
      ],
    });
    req.flush({ data: testWeek() });
    await settle(fixture);
  });

  it('shows the composer errors and adds nothing when the new entry is incomplete', async () => {
    await setup(testWeek({ entries: [], entryCount: 0, totalMinutes: 0 }));
    await typeInto(fixture, '#new-subject', 'ETC');
    await click(fixture, '[data-testid=add-entry]');
    await settle(fixture);
    expect(queryAll(fixture, '[data-testid=entry-block]')).toHaveLength(0);
    expect(text(fixture, '#new-description-error')).toBe('Description is required');
    expect(text(fixture, '#new-minutes-error')).toBe('Duration is required');
  });

  it('adds a finished new entry when saving instead of dropping it', async () => {
    await setup(testWeek({ entries: [], entryCount: 0, totalMinutes: 0 }));
    await typeInto(fixture, '#new-subject', 'SJL');
    await typeInto(fixture, '#new-description', 'Essay');
    await typeInto(fixture, '#new-minutes', '45');
    await submitForm(fixture);
    const req = http.expectOne(ENTRIES_URL);
    expect(req.request.body).toEqual({ entries: [{ subject: 'SJL', description: 'Essay', minutes: 45 }] });
    req.flush({ data: testWeek() });
    await settle(fixture);
  });

  it('will not save while the new entry is half filled in', async () => {
    await setup(testWeek());
    await typeInto(fixture, '#new-subject', 'MAT');
    await submitForm(fixture);
    await settle(fixture);
    expect(text(fixture, '[data-testid=server-error]')).toContain('Finish the new entry');
    http.expectNone(ENTRIES_URL);
  });

  it('removes an entry', async () => {
    await setup(testWeek());
    await click(fixture, '[data-testid=entry-block]');
    await click(fixture, '.entry__remove');
    expect(queryAll(fixture, '[data-testid=entry-block]')).toHaveLength(0);
    expect(queryAll(fixture, '[data-testid=entry-editor]')).toHaveLength(0);
  });

  it('saves then submits after confirmation', async () => {
    await setup(testWeek());
    await click(fixture, '[data-testid=submit]');
    await settle(fixture);
    expect(text(fixture, '.dialog, [role=alertdialog], [role=dialog]')).toContain('Submit this week?');

    await click(fixture, '[data-testid=confirm]');
    http.expectOne(ENTRIES_URL).flush({ data: testWeek() });
    await settle(fixture);
    http.expectOne(SUBMIT_URL).flush({
      data: testWeek({ status: WeekStatus.Submitted, editable: false, submittedAt: '2026-09-18T12:00:00.000Z' }),
    });
    await settle(fixture);
    expect(query(fixture, 'form')).toBeNull();
    expect(query(fixture, 'app-week-entries')).not.toBeNull();
    expect(text(fixture, 'app-week-status-badge')).toBe('Submitted');
  });

  it('will not submit an empty week', async () => {
    await setup(testWeek({ entries: [], entryCount: 0 }));
    await click(fixture, '[data-testid=submit]');
    await settle(fixture);
    expect(text(fixture, '[data-testid=server-error]')).toContain('at least one entry');
  });

  it('shows the admin comment on a returned week and keeps it editable', async () => {
    await setup(
      testWeek({
        status: WeekStatus.Returned,
        review: { comment: 'Wednesday is missing', reviewedAt: '2026-09-19T09:00:00.000Z', reviewerName: 'Grace Hopper' },
      }),
    );
    expect(text(fixture, '[data-testid=returned-note]')).toContain('Wednesday is missing');
    expect(text(fixture, '[data-testid=returned-note]')).toContain('Grace Hopper');
    expect(query(fixture, 'form')).not.toBeNull();
  });

  it('is read-only when approved', async () => {
    await setup(testWeek({ status: WeekStatus.Approved, editable: false }));
    expect(query(fixture, 'form')).toBeNull();
    expect(queryAll(fixture, 'app-week-entries [data-testid=entry]')).toHaveLength(1);
  });

  it('shows the API error when saving fails', async () => {
    await setup(testWeek());
    await submitForm(fixture);
    http.expectOne(ENTRIES_URL).flush(
      { error: { code: ApiErrorCode.WeekLocked, message: 'locked' } },
      { status: 409, statusText: 'Conflict' },
    );
    await settle(fixture);
    expect(text(fixture, '[data-testid=server-error]')).toContain('can no longer be changed');
  });

  describe('sharing a week as a file', () => {
    const SHARED = [
      { subject: 'ZWL', description: 'Welding', minutes: 90 },
      { subject: 'SJL', description: 'Essay', minutes: 45 },
    ];
    const sharedFile = (body: unknown, name = 'repa-week-1.json') =>
      new File([typeof body === 'string' ? body : JSON.stringify(body)], name, { type: 'application/json' });

    async function importFile(file: File): Promise<void> {
      const input = query<HTMLInputElement>(fixture, '[data-testid=import-file]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
      await settle(fixture);
      await new Promise((resolve) => setTimeout(resolve));
      await settle(fixture);
    }

    it('downloads the week as a JSON file', async () => {
      await setup(testWeek());
      let saved: Blob | undefined;
      const createUrl = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => ((saved = blob as Blob), 'blob:week'));
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe('repa-week-1.json');
      });
      await click(fixture, '[data-testid=export-week]');
      expect(createUrl).toHaveBeenCalledOnce();
      expect(clicked).toHaveBeenCalledOnce();
      const file = JSON.parse(await saved!.text());
      expect(file).toMatchObject({ format: ExportFormat.Week, version: WEEK_EXPORT_VERSION, weekNumber: 1 });
      expect(file.entries).toEqual([{ subject: 'ETC', description: 'Soldering', minutes: 45 }]);
      vi.restoreAllMocks();
    });

    it('adds imported entries after the existing ones, unsaved', async () => {
      await setup(testWeek());
      await importFile(sharedFile({ format: ExportFormat.Week, version: WEEK_EXPORT_VERSION, entries: SHARED }));
      const rows = queryAll(fixture, '[data-testid=entry-block]');
      expect(rows.map((row) => row.textContent)).toEqual([
        expect.stringContaining('Soldering'),
        expect.stringContaining('Welding'),
        expect.stringContaining('Essay'),
      ]);
      expect(query(fixture, '[data-testid=unsaved]')).not.toBeNull();
      expect(query(fixture, '[data-testid=server-error]')).toBeNull();
    });

    it('refuses a file that is not a Repa week', async () => {
      await setup(testWeek());
      await importFile(sharedFile({ hello: 'world' }, 'other.json'));
      expect(text(fixture, '[data-testid=server-error]')).toContain("isn't a Repa week");
      expect(queryAll(fixture, '[data-testid=entry-block]')).toHaveLength(1);
    });

    it('offers export but not import on a locked week', async () => {
      await setup(testWeek({ status: WeekStatus.Approved, editable: false }));
      expect(query(fixture, '[data-testid=export-week]')).not.toBeNull();
      expect(query(fixture, '[data-testid=import-week]')).toBeNull();
    });
  });
});
