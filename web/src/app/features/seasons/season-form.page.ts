import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormField, form, submit, validate, validateStandardSchema } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { isIsoDate, isoDateSchema, mondayOf, type Season } from '@repa/shared';
import { z } from 'zod';
import { apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { SeasonsService } from '../../core/attendance/attendance.service';
import { Icon, IconComponent } from '../../core/ui/icon.component';
import { ToastService } from '../../core/ui/toast.service';

interface SeasonFormModel {
  name: string;
  startDate: string;
  /** Empty for "no end date". */
  endDate: string;
}

const END_BEFORE_START_KIND = 'endBeforeStart';

const seasonFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  startDate: isoDateSchema,
  endDate: z.string().refine((value) => value === '' || isIsoDate(value), 'Enter a valid date'),
});

/** Create (/seasons/new) or edit (/seasons/:id) a season. */
@Component({
  selector: 'app-season-form-page',
  imports: [FormField, RouterLink, DatePipe, IconComponent],
  templateUrl: './season-form.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeasonFormPage implements OnInit {
  private readonly seasonsService = inject(SeasonsService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Bound from the `:id` route parameter; undefined when creating. */
  readonly id = input<string>();

  protected readonly Icon = Icon;
  protected readonly listUrl = routeUrl(AppRoute.Seasons);
  protected readonly isEdit = computed(() => this.id() !== undefined);

  protected readonly original = signal<Season | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);

  protected readonly model = signal<SeasonFormModel>({ name: '', startDate: '', endDate: '' });
  protected readonly seasonForm = form(this.model, (path) => {
    validateStandardSchema(path, seasonFormSchema);
    validate(path.endDate, ({ value, valueOf }) =>
      value() && valueOf(path.startDate) && value() < valueOf(path.startDate)
        ? { kind: END_BEFORE_START_KIND, message: 'End date must be on or after the start date' }
        : undefined,
    );
  });

  /** The Monday week 1 will start on, shown as the admin picks a date. */
  protected readonly weekOneMonday = computed(() => {
    const start = this.model().startDate;
    return isIsoDate(start) ? mondayOf(start) : null;
  });

  ngOnInit(): void {
    const id = this.id();
    if (!id) return;
    this.loading.set(true);
    this.seasonsService.get(id).subscribe({
      next: (season) => {
        this.original.set(season);
        this.model.set({ name: season.name, startDate: season.startDate, endDate: season.endDate ?? '' });
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.serverError.set(null);
    await submit(this.seasonForm, async () => {
      const { name, startDate, endDate } = this.model();
      try {
        const id = this.id();
        const saved = id
          ? await firstValueFrom(this.seasonsService.update(id, { name, startDate, endDate: endDate || null }))
          : await firstValueFrom(this.seasonsService.create({ name, startDate, endDate: endDate || null }));
        this.toast.success(
          id ? `Saved ${saved.name}.` : saved.active ? `${saved.name} was created and is now active.` : `${saved.name} was created.`,
        );
        await this.router.navigateByUrl(this.listUrl);
      } catch (error) {
        this.serverError.set(apiErrorMessage(error));
      }
      return undefined;
    });
  }
}
