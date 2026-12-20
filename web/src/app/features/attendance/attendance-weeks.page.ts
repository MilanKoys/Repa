import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiErrorCode, formatMinutes, type StudentWeeksResponse, type WeekSummary } from '@repa/shared';
import { apiErrorCode, apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { AttendanceService } from '../../core/attendance/attendance.service';
import { WeekStatusBadgeComponent } from '../../core/attendance/week-status-badge.component';
import { Icon, IconComponent } from '../../core/ui/icon.component';

/** A student's weeks of the active season, newest first. */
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
  protected readonly formatMinutes = formatMinutes;
  protected readonly weekUrl = (week: WeekSummary) => routeUrl(AppRoute.Attendance, String(week.weekNumber));

  protected readonly data = signal<StudentWeeksResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly noActiveSeason = signal(false);
  protected readonly loadError = signal<string | null>(null);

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
}
