import { DatePipe, LowerCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ApiErrorCode,
  UserRole,
  WeekStatus,
  formatMinutes,
  type ReviewWeeksResponse,
  type AttendanceWeek,
  type StudentWeeksResponse,
  type WeekSummary,
} from '@repa/shared';
import { apiErrorCode } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { AttendanceService, ReviewService } from '../../core/attendance/attendance.service';
import { WEEK_STATUS_LABELS, WeekStatusBadgeComponent } from '../../core/attendance/week-status-badge.component';
import { WeekBandComponent, WeekBandSize } from '../../core/attendance/week-band.component';
import { AuthService } from '../../core/auth/auth.service';
import { Icon, IconComponent } from '../../core/ui/icon.component';
import { ReviewFilters } from '../review/review-list.page';

/** What the student should do with this week, as a button label. */
const NEXT_STEP: Record<WeekStatus, string> = {
  [WeekStatus.NotStarted]: 'Fill in this week',
  [WeekStatus.Draft]: 'Continue this week',
  [WeekStatus.Returned]: 'Fix and resubmit',
  [WeekStatus.Submitted]: 'View this week',
  [WeekStatus.Approved]: 'View this week',
};

/** Weeks a student still has to act on, besides the current one. */
const NEEDS_ACTION = [WeekStatus.Returned, WeekStatus.NotStarted, WeekStatus.Draft];

@Component({
  selector: 'app-home-page',
  imports: [RouterLink, DatePipe, LowerCasePipe, IconComponent, WeekStatusBadgeComponent, WeekBandComponent],
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly attendance = inject(AttendanceService);
  private readonly review = inject(ReviewService);
  private readonly reviewFilters = inject(ReviewFilters);

  protected readonly Icon = Icon;
  protected readonly WeekStatus = WeekStatus;
  protected readonly WEEK_STATUS_LABELS = WEEK_STATUS_LABELS;
  protected readonly formatMinutes = formatMinutes;
  protected readonly attendanceUrl = routeUrl(AppRoute.Attendance);
  protected readonly reviewUrl = routeUrl(AppRoute.Review);
  protected readonly seasonsUrl = routeUrl(AppRoute.Seasons);
  protected readonly usersUrl = routeUrl(AppRoute.Users);
  protected readonly weekUrl = (week: WeekSummary) => routeUrl(AppRoute.Attendance, String(week.weekNumber));
  protected readonly nextStep = (week: WeekSummary) => NEXT_STEP[week.status];

  protected readonly isStudent = computed(() => this.auth.user()?.roles.includes(UserRole.User) ?? false);
  protected readonly isAdmin = computed(() => this.auth.user()?.roles.includes(UserRole.Admin) ?? false);

  // Student overview
  protected readonly weeks = signal<StudentWeeksResponse | null>(null);
  protected readonly weeksLoading = signal(false);
  protected readonly noActiveSeason = signal(false);
  protected readonly WeekBandSize = WeekBandSize;
  protected readonly currentWeek = computed(() => this.weeks()?.weeks[0] ?? null);
  /** Entries of the current week, for the strip; loaded after the list. */
  protected readonly currentDetail = signal<AttendanceWeek | null>(null);
  /** Earlier weeks still needing the student, sent back first. */
  protected readonly openWeeks = computed(() =>
    (this.weeks()?.weeks.slice(1) ?? [])
      .filter((week) => NEEDS_ACTION.includes(week.status))
      .sort((a, b) => NEEDS_ACTION.indexOf(a.status) - NEEDS_ACTION.indexOf(b.status) || b.weekNumber - a.weekNumber),
  );

  // Admin overview
  protected readonly reviewData = signal<ReviewWeeksResponse | null>(null);
  protected readonly reviewLoading = signal(false);
  protected readonly waitingCount = computed(
    () => this.reviewData()?.rows.filter((row) => row.status === WeekStatus.Submitted).length ?? 0,
  );
  protected readonly statusCounts = computed(() => {
    const rows = this.reviewData()?.rows ?? [];
    return Object.values(WeekStatus).map((status) => ({
      status,
      label: WEEK_STATUS_LABELS[status],
      count: rows.filter((row) => row.status === status).length,
    }));
  });

  ngOnInit(): void {
    // Pick up role/name changes made since login. A 401 signs out via the interceptor.
    this.auth.refreshUser().subscribe({ error: () => undefined });
    if (this.isStudent()) this.loadWeeks();
    if (this.isAdmin()) this.loadReview();
  }

  /** Opens the review list on the current week, showing only weeks waiting for review. */
  protected showWaiting(): void {
    this.reviewFilters.seasonId.set(undefined);
    this.reviewFilters.weekNumber.set(undefined);
    this.reviewFilters.classNumber.set('');
    this.reviewFilters.status.set(WeekStatus.Submitted);
  }

  private loadWeeks(): void {
    this.weeksLoading.set(true);
    this.attendance.weeks().subscribe({
      next: (data) => {
        this.weeks.set(data);
        this.weeksLoading.set(false);
        const current = data.weeks[0];
        if (current?.entryCount) {
          this.attendance.week(current.weekNumber).subscribe({ next: (week) => this.currentDetail.set(week), error: () => undefined });
        }
      },
      error: (error: unknown) => {
        this.noActiveSeason.set(apiErrorCode(error) === ApiErrorCode.NoActiveSeason);
        this.weeksLoading.set(false);
      },
    });
  }

  private loadReview(): void {
    this.reviewLoading.set(true);
    this.review.list().subscribe({
      next: (data) => {
        this.reviewData.set(data);
        this.reviewLoading.set(false);
      },
      error: () => this.reviewLoading.set(false),
    });
  }
}
