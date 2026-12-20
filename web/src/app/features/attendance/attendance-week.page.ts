import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormField, form, submit, validateStandardSchema } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ENTRIES_PER_WEEK_MAX, WeekStatus, formatMinutes, type AttendanceWeek } from '@repa/shared';
import { apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { AttendanceService } from '../../core/attendance/attendance.service';
import { subjectClass } from '../../core/attendance/subject-color';
import { WeekBandComponent, WeekBandSize } from '../../core/attendance/week-band.component';
import { WeekEntriesComponent } from '../../core/attendance/week-entries.component';
import { WeekStatusBadgeComponent } from '../../core/attendance/week-status-badge.component';
import {
  WEEK_FILE_ACCEPT,
  WEEK_FILE_MAX_BYTES,
  downloadText,
  fitsInWeek,
  parseWeekImport,
  weekExportFileName,
  weekExportJson,
} from '../../core/attendance/week-transfer';
import { ConfirmDialogComponent } from '../../core/ui/confirm-dialog.component';
import { Icon, IconComponent } from '../../core/ui/icon.component';
import { ToastService } from '../../core/ui/toast.service';
import {
  QUICK_MINUTES,
  emptyEntry,
  entryFormSchema,
  hasContent,
  minutesOf,
  toSaveRequest,
  toWeekForm,
  weekFormSchema,
  type EntryFormModel,
  type WeekFormModel,
} from './week-form';

/** Element ids the page moves focus between. */
const COMPOSER_SUBJECT_ID = 'new-subject';
const entrySubjectId = (index: number) => `subject-${index}`;
const entryRowId = (index: number) => `entry-${index}`;

/** One week: an editor while it's editable, a read-only summary otherwise. */
@Component({
  selector: 'app-attendance-week-page',
  imports: [
    FormField,
    RouterLink,
    DatePipe,
    IconComponent,
    WeekStatusBadgeComponent,
    WeekEntriesComponent,
    WeekBandComponent,
    ConfirmDialogComponent,
  ],
  templateUrl: './attendance-week.page.html',
  styleUrl: './attendance-week.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceWeekPage implements OnInit {
  private readonly attendance = inject(AttendanceService);
  private readonly toast = inject(ToastService);

  /** Bound from the `:weekNumber` route parameter. */
  readonly weekNumber = input.required<string>();

  protected readonly Icon = Icon;
  protected readonly WeekStatus = WeekStatus;
  protected readonly QUICK_MINUTES = QUICK_MINUTES;
  protected readonly formatMinutes = formatMinutes;
  protected readonly subjectClass = subjectClass;
  protected readonly WeekBandSize = WeekBandSize;
  protected readonly weeksUrl = routeUrl(AppRoute.Attendance);
  protected readonly WEEK_FILE_ACCEPT = WEEK_FILE_ACCEPT;
  private readonly importInput = viewChild<ElementRef<HTMLInputElement>>('importInput');

  protected readonly week = signal<AttendanceWeek | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmingSubmit = signal(false);
  protected readonly submitting = signal(false);

  /** The week's entries, in the order written. */
  protected readonly model = signal<WeekFormModel>({ entries: [] });
  protected readonly weekForm = form(this.model, (path) => validateStandardSchema(path, () => weekFormSchema));
  /** JSON of the last saved model, to detect unsaved changes. */
  private readonly savedSnapshot = signal('');
  protected readonly hasUnsavedChanges = computed(() => JSON.stringify(this.model()) !== this.savedSnapshot());

  /** The new-entry row at the foot of the list. */
  protected readonly draft = signal<EntryFormModel>(emptyEntry());
  protected readonly draftForm = form(this.draft, (path) => validateStandardSchema(path, () => entryFormSchema));
  protected readonly draftHasContent = computed(() => hasContent(this.draft()));

  /** Index of the entry open for editing; every other entry shows as a row. */
  protected readonly openIndex = signal<number | null>(null);

  protected readonly entryCount = computed(() => this.model().entries.length);
  protected readonly totalMinutes = computed(() => minutesOf(this.model().entries));
  /** Classes already used this week, offered as suggestions while typing. */
  protected readonly subjectOptions = computed(() => [
    ...new Set(this.model().entries.map((entry) => entry.subject.trim()).filter(Boolean)),
  ]);

  private get number(): number {
    return Number(this.weekNumber());
  }

  ngOnInit(): void {
    this.attendance.week(this.number).subscribe({
      next: (week) => {
        this.applyWeek(week);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  /** Entries to share: what's on screen in the editor, the saved ones otherwise. */
  protected readonly exportableEntries = computed(() =>
    this.week()?.editable ? this.model().entries : (this.week()?.entries ?? []),
  );

  /** Downloads the week as a JSON file another student can import. */
  protected exportWeek(): void {
    const week = this.week();
    const entries = this.exportableEntries();
    if (!week || entries.length === 0) return;
    if (entries.some((entry) => entry.minutes === null)) {
      this.serverError.set('Give every entry a duration before exporting.');
      return;
    }
    const complete = entries.map((entry) => ({ ...entry, minutes: entry.minutes! }));
    downloadText(weekExportFileName(week.weekNumber), weekExportJson(week.weekNumber, week.startDate, complete));
  }

  protected chooseImportFile(): void {
    this.importInput()?.nativeElement.click();
  }

  /** Adds the entries from a shared file to this week, unsaved, so the student can check them first. */
  protected async onImportFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.serverError.set(null);
    if (file.size > WEEK_FILE_MAX_BYTES) {
      this.serverError.set("This file is too big to be a Repa week.");
      return;
    }
    const result = parseWeekImport(await file.text());
    if ('error' in result) {
      this.serverError.set(result.error);
      return;
    }
    if (!fitsInWeek(this.entryCount(), result.entries.length)) {
      this.serverError.set(`The file has ${result.entries.length} entries, which won't fit: a week holds at most ${ENTRIES_PER_WEEK_MAX}.`);
      return;
    }
    this.openIndex.set(null);
    this.model.update((model) => ({ entries: [...model.entries, ...result.entries.map((entry) => ({ ...entry }))] }));
    const count = result.entries.length;
    this.toast.success(`Added ${count} ${count === 1 ? 'entry' : 'entries'} from ${file.name}. Check them, then save.`);
  }

  /** Adds the new entry to the week when it is complete; shows its errors otherwise. */
  protected async addDraft(event?: Event): Promise<boolean> {
    event?.preventDefault();
    let added = false;
    await submit(this.draftForm, async () => {
      const entry = { ...this.draft() };
      this.model.update((model) => ({ entries: [...model.entries, entry] }));
      this.clearDraft();
      added = true;
      return undefined;
    });
    if (!added) focusSoon(COMPOSER_SUBJECT_ID);
    return added;
  }

  protected clearDraft(): void {
    this.draft.set(emptyEntry());
    this.draftForm().reset();
    focusSoon(COMPOSER_SUBJECT_ID);
  }

  protected setDraftMinutes(minutes: number): void {
    this.draft.update((draft) => ({ ...draft, minutes }));
  }

  protected setEntryMinutes(index: number, minutes: number): void {
    this.model.update((model) => ({
      entries: model.entries.map((entry, i) => (i === index ? { ...entry, minutes } : entry)),
    }));
  }

  protected openEntry(index: number): void {
    this.openIndex.set(index);
    focusSoon(entrySubjectId(index));
  }

  protected closeEntry(index: number): void {
    this.openIndex.set(null);
    focusSoon(entryRowId(index));
  }

  protected removeEntry(index: number): void {
    this.openIndex.set(null);
    this.model.update((model) => ({ entries: model.entries.filter((_, i) => i !== index) }));
    focusSoon(COMPOSER_SUBJECT_ID);
  }

  protected async save(event?: Event): Promise<void> {
    event?.preventDefault();
    this.serverError.set(null);
    if (!(await this.takeDraft())) return;
    await submit(this.weekForm, async () => {
      try {
        const week = await firstValueFrom(this.attendance.save(this.number, toSaveRequest(this.model())));
        this.applyWeek(week);
        this.toast.success('Draft saved.');
      } catch (error) {
        this.serverError.set(apiErrorMessage(error));
      }
      return undefined;
    });
    if (this.weekForm().invalid()) this.openFirstInvalid();
  }

  /** Validates first, then asks for confirmation. */
  protected async requestSubmit(): Promise<void> {
    this.serverError.set(null);
    if (!(await this.takeDraft())) return;
    let valid = false;
    await submit(this.weekForm, async () => {
      valid = true;
      return undefined;
    });
    if (!valid) {
      this.openFirstInvalid();
      return;
    }
    if (this.entryCount() === 0) {
      this.serverError.set('Add at least one entry before submitting.');
      focusSoon(COMPOSER_SUBJECT_ID);
      return;
    }
    this.confirmingSubmit.set(true);
  }

  protected async confirmSubmit(): Promise<void> {
    this.submitting.set(true);
    try {
      await firstValueFrom(this.attendance.save(this.number, toSaveRequest(this.model())));
      const week = await firstValueFrom(this.attendance.submit(this.number));
      this.applyWeek(week);
      this.toast.success(`Week ${week.weekNumber} was submitted for review.`);
    } catch (error) {
      this.serverError.set(apiErrorMessage(error));
    } finally {
      this.submitting.set(false);
      this.confirmingSubmit.set(false);
    }
  }

  /**
   * A half-typed new entry is never silently dropped on save: a complete one is
   * added to the week, an incomplete one stops the save and shows what's missing.
   */
  private async takeDraft(): Promise<boolean> {
    if (!this.draftHasContent()) return true;
    if (await this.addDraft()) return true;
    this.serverError.set('Finish the new entry or clear it before saving.');
    return false;
  }

  /** Opens the first entry with errors so the student lands on what to fix. */
  private openFirstInvalid(): void {
    const index = this.model().entries.findIndex((_, i) => this.weekForm.entries[i]!().invalid());
    if (index >= 0) this.openEntry(index);
  }

  private applyWeek(week: AttendanceWeek): void {
    this.week.set(week);
    this.openIndex.set(null);
    const model = toWeekForm(week.entries);
    this.model.set(model);
    this.savedSnapshot.set(JSON.stringify(model));
  }
}

/** Focuses an element once the view has rendered it. */
function focusSoon(id: string): void {
  setTimeout(() => document.getElementById(id)?.focus());
}
