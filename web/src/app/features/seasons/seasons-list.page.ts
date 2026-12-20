import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type Season } from '@repa/shared';
import { apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { SeasonsService } from '../../core/attendance/attendance.service';
import { ConfirmDialogComponent } from '../../core/ui/confirm-dialog.component';
import { Icon, IconComponent } from '../../core/ui/icon.component';
import { ToastService } from '../../core/ui/toast.service';

@Component({
  selector: 'app-seasons-list-page',
  imports: [RouterLink, DatePipe, IconComponent, ConfirmDialogComponent],
  templateUrl: './seasons-list.page.html',
  styleUrl: './seasons-list.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeasonsListPage implements OnInit {
  private readonly seasonsService = inject(SeasonsService);
  private readonly toast = inject(ToastService);

  protected readonly Icon = Icon;
  protected readonly newUrl = routeUrl(AppRoute.Seasons, AppRoute.New);
  protected readonly editUrl = (season: Season) => routeUrl(AppRoute.Seasons, season.id);

  protected readonly seasons = signal<Season[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);

  protected readonly pendingActivate = signal<Season | null>(null);
  protected readonly pendingDelete = signal<Season | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.seasonsService.list().subscribe({
      next: (seasons) => {
        this.seasons.set(seasons);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  protected confirmActivate(): void {
    const season = this.pendingActivate();
    if (!season) return;
    this.busyId.set(season.id);
    this.seasonsService.activate(season.id).subscribe({
      next: (activated) => {
        this.seasons.update((seasons) => seasons.map((s) => ({ ...s, active: s.id === activated.id })));
        this.toast.success(`${activated.name} is now the active season.`);
        this.closeDialogs();
      },
      error: (error: unknown) => {
        this.toast.error(apiErrorMessage(error));
        this.closeDialogs();
      },
    });
  }

  protected confirmDelete(): void {
    const season = this.pendingDelete();
    if (!season) return;
    this.busyId.set(season.id);
    this.seasonsService.remove(season.id).subscribe({
      next: () => {
        this.seasons.update((seasons) => seasons.filter((s) => s.id !== season.id));
        this.toast.success(`${season.name} was deleted.`);
        this.closeDialogs();
      },
      error: (error: unknown) => {
        this.toast.error(apiErrorMessage(error));
        this.closeDialogs();
      },
    });
  }

  protected closeDialogs(): void {
    this.pendingActivate.set(null);
    this.pendingDelete.set(null);
    this.busyId.set(null);
  }
}
