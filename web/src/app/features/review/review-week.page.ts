import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormField, form, submit, validateStandardSchema } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { WeekStatus, formatMinutes, returnWeekSchema, type ReturnWeekRequest, type ReviewWeekDetail } from '@repa/shared';
import { apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { ReviewService } from '../../core/attendance/attendance.service';
import { WeekEntriesComponent } from '../../core/attendance/week-entries.component';
import { WeekStatusBadgeComponent } from '../../core/attendance/week-status-badge.component';
import { Icon, IconComponent } from '../../core/ui/icon.component';
import { ToastService } from '../../core/ui/toast.service';
import { ReviewFilters } from './review-list.page';

/** An admin looking at one student's week: approve it or send it back with a comment. */
@Component({
  selector: 'app-review-week-page',
  imports: [FormField, RouterLink, DatePipe, IconComponent, WeekStatusBadgeComponent, WeekEntriesComponent],
  templateUrl: './review-week.page.html',
  styleUrl: './review-week.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewWeekPage {
  private readonly review = inject(ReviewService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly filters = inject(ReviewFilters);

  /** Bound from the `:id` route parameter. */
  readonly id = input.required<string>();

  protected readonly Icon = Icon;
  protected readonly WeekStatus = WeekStatus;
  protected readonly formatMinutes = formatMinutes;
  protected readonly listUrl = routeUrl(AppRoute.Review);

  protected readonly week = signal<ReviewWeekDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly approving = signal(false);
  protected readonly sendingBack = signal(false);

  protected readonly canApprove = computed(() => this.week()?.status === WeekStatus.Submitted);
  protected readonly canSendBack = computed(() =>
    [WeekStatus.Submitted, WeekStatus.Approved].includes(this.week()?.status ?? WeekStatus.NotStarted),
  );

  /** The next week still waiting for review in the list the admin came from. */
  protected readonly nextWaiting = computed(() => {
    const queue = this.filters.queue();
    const index = queue.findIndex((row) => row.id === this.id());
    return [...queue.slice(index + 1), ...queue.slice(0, Math.max(index, 0))].find(
      (row) => row.status === WeekStatus.Submitted && row.id !== this.id(),
    ) ?? null;
  });
  protected readonly nextUrl = computed(() => {
    const next = this.nextWaiting();
    return next?.id ? routeUrl(AppRoute.Review, next.id) : null;
  });

  protected readonly comment = signal<ReturnWeekRequest>({ comment: '' });
  protected readonly commentForm = form(this.comment, (path) => validateStandardSchema(path, returnWeekSchema));

  constructor() {
    // Load on arrival and again when "next" reuses this page for another week.
    effect(() => {
      this.id();
      untracked(() => this.load());
    });
  }

  /** Opens the next waiting week; the component is reused, so reload by hand. */
  protected async goToNext(): Promise<void> {
    const url = this.nextUrl();
    if (!url) return;
    await this.router.navigateByUrl(url);
  }

  private load(): void {
    this.loading.set(true);
    this.week.set(null);
    this.sendingBack.set(false);
    this.actionError.set(null);
    this.review.get(this.id()).subscribe({
      next: (week) => {
        this.week.set(week);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  protected async approve(): Promise<void> {
    this.actionError.set(null);
    this.approving.set(true);
    try {
      const week = await firstValueFrom(this.review.approve(this.id()));
      this.week.set(week);
      this.markReviewed(week.status);
      this.toast.success(`Approved week ${week.weekNumber} for ${week.student.firstName} ${week.student.lastName}.`);
    } catch (error) {
      this.actionError.set(apiErrorMessage(error));
    } finally {
      this.approving.set(false);
    }
  }

  protected openSendBack(): void {
    this.actionError.set(null);
    this.comment.set({ comment: '' });
    this.sendingBack.set(true);
    setTimeout(() => document.getElementById('return-comment')?.focus());
  }

  protected async sendBack(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.commentForm, async () => {
      try {
        const week = await firstValueFrom(this.review.sendBack(this.id(), this.comment()));
        this.week.set(week);
        this.markReviewed(week.status);
        this.sendingBack.set(false);
        this.toast.success(`Sent week ${week.weekNumber} back to ${week.student.firstName} ${week.student.lastName}.`);
      } catch (error) {
        this.actionError.set(apiErrorMessage(error));
      }
      return undefined;
    });
  }

  /** Keeps the remembered list in step, so "next" skips weeks already handled. */
  private markReviewed(status: WeekStatus): void {
    this.filters.queue.update((queue) => queue.map((row) => (row.id === this.id() ? { ...row, status } : row)));
  }
}
