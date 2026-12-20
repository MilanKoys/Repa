import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Injectable, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiErrorCode, WeekStatus, formatMinutes, type ReviewWeekRow, type ReviewWeeksResponse, type Season } from '@repa/shared';
import { apiErrorCode, apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { ReviewService, SeasonsService } from '../../core/attendance/attendance.service';
import { WEEK_STATUS_LABELS, WeekStatusBadgeComponent } from '../../core/attendance/week-status-badge.component';
import { Icon, IconComponent } from '../../core/ui/icon.component';

/** Value of the class and status filters that shows everything. */
const ALL = '';

/** Remembers the review filters while an admin opens weeks and comes back. */
@Injectable({ providedIn: 'root' })
export class ReviewFilters {
  readonly seasonId = signal<string | undefined>(undefined);
  readonly weekNumber = signal<number | undefined>(undefined);
  readonly classNumber = signal(ALL);
  readonly status = signal(ALL);
  /** Week ids from the last list, in order, so a review page can offer the next one. */
  readonly queue = signal<ReviewWeekRow[]>([]);
}

@Component({
  selector: 'app-review-list-page',
  imports: [RouterLink, DatePipe, IconComponent, WeekStatusBadgeComponent],
  templateUrl: './review-list.page.html',
  styleUrl: './review-list.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewListPage implements OnInit {
  private readonly review = inject(ReviewService);
  private readonly seasonsService = inject(SeasonsService);
  protected readonly filters = inject(ReviewFilters);

  protected readonly Icon = Icon;
  protected readonly ALL = ALL;
  protected readonly formatMinutes = formatMinutes;
  protected readonly statusOptions = Object.values(WeekStatus).map((status) => ({ status, label: WEEK_STATUS_LABELS[status] }));
  protected readonly seasonsUrl = routeUrl(AppRoute.Seasons);
  protected readonly openUrl = (row: ReviewWeekRow) => routeUrl(AppRoute.Review, row.id!);

  protected readonly seasons = signal<Season[]>([]);
  protected readonly data = signal<ReviewWeeksResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly noActiveSeason = signal(false);
  protected readonly loadError = signal<string | null>(null);

  protected readonly weekOptions = computed(() => {
    const count = this.data()?.weekCount ?? 0;
    return Array.from({ length: count }, (_, i) => count - i);
  });

  /** Rows after the client-side class and status filters. */
  protected readonly rows = computed(() => {
    const classFilter = this.filters.classNumber();
    const statusFilter = this.filters.status();
    return (this.data()?.rows ?? []).filter(
      (row) =>
        (classFilter === ALL || row.student.class === Number(classFilter)) &&
        (statusFilter === ALL || row.status === statusFilter),
    );
  });

  protected readonly classes = computed(() =>
    [...new Set((this.data()?.rows ?? []).map((row) => row.student.class))].sort((a, b) => a - b),
  );

  /** Status chips with counts for the selected class, e.g. "Submitted 3". */
  protected readonly counts = computed(() => {
    const classFilter = this.filters.classNumber();
    const rows = (this.data()?.rows ?? []).filter((row) => classFilter === ALL || row.student.class === Number(classFilter));
    return Object.values(WeekStatus).map((status) => ({
      status,
      label: WEEK_STATUS_LABELS[status],
      count: rows.filter((r) => r.status === status).length,
    }));
  });
  protected readonly classTotal = computed(() => this.counts().reduce((sum, entry) => sum + entry.count, 0));

  /** Submitted weeks in the selected class, whatever the status filter: the admin's to-do list. */
  protected readonly waiting = computed(() => {
    const classFilter = this.filters.classNumber();
    return (this.data()?.rows ?? []).filter(
      (row) => row.id && row.status === WeekStatus.Submitted && (classFilter === ALL || row.student.class === Number(classFilter)),
    );
  });

  ngOnInit(): void {
    this.seasonsService.list().subscribe({ next: (seasons) => this.seasons.set(seasons), error: () => undefined });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.noActiveSeason.set(false);
    this.review.list({ seasonId: this.filters.seasonId(), weekNumber: this.filters.weekNumber() }).subscribe({
      next: (data) => {
        this.data.set(data);
        this.filters.seasonId.set(data.season.id);
        this.filters.weekNumber.set(data.weekNumber ?? undefined);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (apiErrorCode(error) === ApiErrorCode.NoActiveSeason) this.noActiveSeason.set(true);
        else this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  protected onSeason(event: Event): void {
    this.filters.seasonId.set((event.target as HTMLSelectElement).value);
    this.filters.weekNumber.set(undefined);
    this.load();
  }

  protected onWeek(event: Event): void {
    this.filters.weekNumber.set(Number((event.target as HTMLSelectElement).value));
    this.load();
  }

  /** Steps one week back (-1) or forward (+1) within the season's unlocked weeks. */
  protected stepWeek(delta: number): void {
    if (!this.canStepWeek(delta)) return;
    this.filters.weekNumber.set(this.filters.weekNumber()! + delta);
    this.load();
  }

  protected canStepWeek(delta: number): boolean {
    const current = this.filters.weekNumber();
    if (!current) return false;
    const next = current + delta;
    return next >= 1 && next <= (this.data()?.weekCount ?? 0);
  }

  protected onClass(event: Event): void {
    this.filters.classNumber.set((event.target as HTMLSelectElement).value);
  }

  protected clearFilters(): void {
    this.filters.classNumber.set(ALL);
    this.filters.status.set(ALL);
  }

  protected setStatus(status: string): void {
    this.filters.status.set(this.filters.status() === status ? ALL : status);
  }

  /** Opening a week from the waiting list steps through the waiting weeks only. */
  protected rememberWaiting(): void {
    this.filters.queue.set(this.waiting());
  }

  /** Remembers the visible rows so the week page can step to the next one. */
  protected rememberQueue(): void {
    this.filters.queue.set(this.rows().filter((row) => row.id));
  }
}
