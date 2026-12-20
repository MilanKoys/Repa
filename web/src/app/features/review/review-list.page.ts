import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, Injectable, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiErrorCode, WeekStatus, formatMinutes, type ReviewWeekRow, type ReviewWeeksResponse, type Season } from '@repa/shared';
import { apiErrorCode, apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { ReviewService, SeasonsService } from '../../core/attendance/attendance.service';
import { AuthService } from '../../core/auth/auth.service';
import { WEEK_STATUS_LABELS, WeekStatusBadgeComponent } from '../../core/attendance/week-status-badge.component';
import { Icon, IconComponent } from '../../core/ui/icon.component';
import { PaginationComponent } from '../../core/ui/pagination.component';

/** Value of the class and status filters that shows everything. */
const ALL = '';
/** Students per page in the "Everyone" list. */
export const REVIEW_PAGE_SIZE = 25;
/** Waiting weeks shown before the rest fold into "Show all". */
export const QUEUE_PREVIEW = 4;

export enum ReviewStorageKey {
  OnlyMyClass = 'repa.review.onlyMyClass',
}

/** Whether to start with only the admin's own class; on unless they switched it off. */
function storedOnlyMyClass(): boolean {
  return localStorage.getItem(ReviewStorageKey.OnlyMyClass) !== String(false);
}

/** Remembers the review filters while an admin opens weeks and comes back. */
@Injectable({ providedIn: 'root' })
export class ReviewFilters {
  readonly seasonId = signal<string | undefined>(undefined);
  readonly weekNumber = signal<number | undefined>(undefined);
  readonly classNumber = signal(ALL);
  readonly status = signal(ALL);
  /** Show only the signed-in admin's class; remembered between visits. */
  readonly onlyMyClass = signal(storedOnlyMyClass());
  readonly search = signal('');
  /** Week ids from the last list, in order, so a review page can offer the next one. */
  readonly queue = signal<ReviewWeekRow[]>([]);

  constructor() {
    effect(() => localStorage.setItem(ReviewStorageKey.OnlyMyClass, String(this.onlyMyClass())));
  }
}

/** One class's students on the current page, under a "Class 2 · 27 students" heading. */
export interface ReviewClassGroup {
  classNumber: number;
  /** Matching students in the class across all pages. */
  total: number;
  rows: ReviewWeekRow[];
}

@Component({
  selector: 'app-review-list-page',
  imports: [RouterLink, DatePipe, IconComponent, WeekStatusBadgeComponent, PaginationComponent],
  templateUrl: './review-list.page.html',
  styleUrl: './review-list.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewListPage implements OnInit {
  private readonly review = inject(ReviewService);
  private readonly seasonsService = inject(SeasonsService);
  protected readonly filters = inject(ReviewFilters);
  private readonly auth = inject(AuthService);

  protected readonly Icon = Icon;
  protected readonly ALL = ALL;
  protected readonly formatMinutes = formatMinutes;
  protected readonly PAGE_SIZE = REVIEW_PAGE_SIZE;
  protected readonly QUEUE_PREVIEW = QUEUE_PREVIEW;
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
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

  /** The signed-in admin's class. */
  protected readonly myClass = computed(() => this.auth.user()?.class ?? null);
  /** Whether the list is limited to the admin's class right now. */
  protected readonly scopedToMyClass = computed(() => this.filters.onlyMyClass() && this.myClass() !== null);

  /** The class being shown, or ALL. */
  private readonly classInView = computed(() => (this.scopedToMyClass() ? String(this.myClass()) : this.filters.classNumber()));

  /** Every student of the class in view, before the status chips and search. */
  private readonly classRows = computed(() => {
    const classInView = this.classInView();
    return (this.data()?.rows ?? []).filter((row) => classInView === ALL || row.student.class === Number(classInView));
  });

  /** Rows after every filter, sorted by class and then by name. */
  protected readonly rows = computed(() => {
    const statusFilter = this.filters.status();
    const query = this.filters.search().trim().toLocaleLowerCase();
    return this.classRows()
      .filter(
        (row) =>
          (statusFilter === ALL || row.status === statusFilter) &&
          (!query || `${row.student.firstName} ${row.student.lastName}`.toLocaleLowerCase().includes(query)),
      )
      .sort(
        (a, b) =>
          a.student.class - b.student.class ||
          a.student.lastName.localeCompare(b.student.lastName) ||
          a.student.firstName.localeCompare(b.student.firstName),
      );
  });

  protected readonly classes = computed(() =>
    [...new Set((this.data()?.rows ?? []).map((row) => row.student.class))].sort((a, b) => a - b),
  );

  /** Status chips with counts for the class in view, e.g. "Submitted 3". */
  protected readonly counts = computed(() => {
    const rows = this.classRows();
    return Object.values(WeekStatus).map((status) => ({
      status,
      label: WEEK_STATUS_LABELS[status],
      count: rows.filter((r) => r.status === status).length,
    }));
  });
  protected readonly classTotal = computed(() => this.classRows().length);

  /** Submitted weeks in the class in view, whatever the status filter: the admin's to-do list. */
  protected readonly waiting = computed(() =>
    this.classRows().filter((row) => row.id && row.status === WeekStatus.Submitted),
  );
  protected readonly waitingPreview = computed(() => this.waiting().slice(0, QUEUE_PREVIEW));

  private readonly requestedPage = signal(1);
  /** The requested page, kept in range when the filters shrink the list. */
  protected readonly page = computed(() =>
    Math.min(this.requestedPage(), Math.max(1, Math.ceil(this.rows().length / REVIEW_PAGE_SIZE))),
  );

  /** The current page's rows, grouped under their class when more than one class is shown. */
  protected readonly groups = computed<ReviewClassGroup[]>(() => {
    const rows = this.rows();
    const start = (this.page() - 1) * REVIEW_PAGE_SIZE;
    const groups: ReviewClassGroup[] = [];
    for (const row of rows.slice(start, start + REVIEW_PAGE_SIZE)) {
      const last = groups.at(-1);
      if (last?.classNumber === row.student.class) last.rows.push(row);
      else
        groups.push({
          classNumber: row.student.class,
          total: rows.filter((r) => r.student.class === row.student.class).length,
          rows: [row],
        });
    }
    return groups;
  });
  /** Class headings only help when classes are mixed. */
  protected readonly showClassHeadings = computed(() => new Set(this.rows().map((row) => row.student.class)).size > 1);

  protected readonly hasFilters = computed(
    () => this.filters.status() !== ALL || this.filters.search().trim() !== '' || (!this.scopedToMyClass() && this.filters.classNumber() !== ALL),
  );

  ngOnInit(): void {
    this.seasonsService.list().subscribe({ next: (seasons) => this.seasons.set(seasons), error: () => undefined });
    this.load();
  }

  protected load(): void {
    this.requestedPage.set(1);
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
    this.requestedPage.set(1);
  }

  protected onOnlyMyClass(event: Event): void {
    this.setOnlyMyClass((event.target as HTMLInputElement).checked);
  }

  /** Switching to all classes starts from "All classes", not a class picked long ago. */
  protected setOnlyMyClass(only: boolean): void {
    this.filters.onlyMyClass.set(only);
    if (!only) this.filters.classNumber.set(ALL);
    this.requestedPage.set(1);
  }

  protected onSearch(event: Event): void {
    this.filters.search.set((event.target as HTMLInputElement).value);
    this.requestedPage.set(1);
  }

  /** Clears the status, search and class picks; the "only my class" switch stays as it is. */
  protected clearFilters(): void {
    this.filters.classNumber.set(ALL);
    this.filters.status.set(ALL);
    this.filters.search.set('');
    this.requestedPage.set(1);
  }

  protected setStatus(status: string): void {
    this.filters.status.set(this.filters.status() === status ? ALL : status);
    this.requestedPage.set(1);
  }

  /** "Show all": the list below, filtered to the submitted weeks. */
  protected showAllWaiting(): void {
    this.filters.status.set(WeekStatus.Submitted);
    this.filters.search.set('');
    this.goToPage(1);
  }

  protected goToPage(page: number): void {
    this.requestedPage.set(page);
    this.list()?.nativeElement.scrollIntoView?.();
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
