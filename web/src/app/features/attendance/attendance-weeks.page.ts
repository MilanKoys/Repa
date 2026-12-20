import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiErrorCode, WeekStatus, formatMinutes, type StudentWeeksResponse, type WeekSummary } from '@repa/shared';
import { apiErrorCode, apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { AttendanceService } from '../../core/attendance/attendance.service';
import { WEEK_STATUS_LABELS, WeekStatusBadgeComponent } from '../../core/attendance/week-status-badge.component';
import { Icon, IconComponent } from '../../core/ui/icon.component';

/** Statuses that still need the student, most urgent first. */
const TO_FINISH: readonly WeekStatus[] = [WeekStatus.Returned, WeekStatus.Draft, WeekStatus.NotStarted];

/** What the current week's button says, by status. */
const CURRENT_ACTION: Record<WeekStatus, string> = {
  [WeekStatus.NotStarted]: 'Start this week',
  [WeekStatus.Draft]: 'Continue',
  [WeekStatus.Returned]: 'Fix and resubmit',
  [WeekStatus.Submitted]: 'View',
  [WeekStatus.Approved]: 'View',
};

/** The legend's order: what needs doing, then what's done. */
const LEGEND_ORDER: readonly WeekStatus[] = [...TO_FINISH, WeekStatus.Submitted, WeekStatus.Approved];

/** One calendar month of the season: the weeks whose Monday falls in it. */
export interface SeasonMonth {
  /** First day of the month (YYYY-MM-01). */
  month: string;
  /** Show the year beside the month: the first month, and every January. */
  showYear: boolean;
  weeks: WeekSummary[];
}

/**
 * A student's season. This week leads with one action; earlier weeks that still need
 * work come next; the whole season sits below as a month-by-month calendar of cells,
 * so forty weeks of mostly finished history stay one glance tall.
 */
@Component({
  selector: 'app-attendance-weeks-page',
  imports: [RouterLink, DatePipe, IconComponent, WeekStatusBadgeComponent],
  templateUrl: './attendance-weeks.page.html',
  styleUrl: './attendance-weeks.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceWeeksPage implements OnInit {
  private readonly attendance = inject(AttendanceService);

  protected readonly Icon = Icon;
  protected readonly WeekStatus = WeekStatus;
  protected readonly CURRENT_ACTION = CURRENT_ACTION;
  protected readonly WEEK_STATUS_LABELS = WEEK_STATUS_LABELS;
  protected readonly formatMinutes = formatMinutes;
  protected readonly weekUrl = (week: WeekSummary) => routeUrl(AppRoute.Attendance, String(week.weekNumber));

  protected readonly data = signal<StudentWeeksResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly noActiveSeason = signal(false);
  protected readonly loadError = signal<string | null>(null);

  /** The API lists weeks newest first, so the first is this week. */
  protected readonly current = computed(() => this.data()?.weeks[0] ?? null);

  /** Earlier weeks still open to the student: sent back first, then drafts, then untouched; newest first within each. */
  protected readonly toFinish = computed(() =>
    (this.data()?.weeks.slice(1) ?? [])
      .filter((week) => TO_FINISH.includes(week.status))
      .sort((a, b) => TO_FINISH.indexOf(a.status) - TO_FINISH.indexOf(b.status) || b.weekNumber - a.weekNumber),
  );

  /** The season oldest first, one row per month. */
  protected readonly months = computed<SeasonMonth[]>(() => {
    const months: SeasonMonth[] = [];
    for (const week of [...(this.data()?.weeks ?? [])].reverse()) {
      const month = `${week.startDate.slice(0, 7)}-01`;
      const last = months.at(-1);
      if (last?.month === month) last.weeks.push(week);
      else months.push({ month, showYear: !last || month.slice(5, 7) === '01', weeks: [week] });
    }
    return months;
  });

  /** Legend entries with how many weeks are in each status; empty statuses are left out. */
  protected readonly legend = computed(() => {
    const weeks = this.data()?.weeks ?? [];
    return LEGEND_ORDER.map((status) => ({
      status,
      label: WEEK_STATUS_LABELS[status],
      count: weeks.filter((week) => week.status === status).length,
    })).filter((entry) => entry.count > 0);
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.attendance.weeks().subscribe({
      next: (data) => {
        this.data.set(data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (apiErrorCode(error) === ApiErrorCode.NoActiveSeason) this.noActiveSeason.set(true);
        else this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  /** Spoken and hover label for a calendar cell, e.g. "Week 5, 5 Oct: Approved, 6 h". */
  protected cellLabel(week: WeekSummary, start: string | null): string {
    const time = week.entryCount ? `, ${formatMinutes(week.totalMinutes)}` : '';
    const now = week === this.current() ? ', this week' : '';
    return `Week ${week.weekNumber}, ${start}: ${WEEK_STATUS_LABELS[week.status]}${time}${now}`;
  }
}
