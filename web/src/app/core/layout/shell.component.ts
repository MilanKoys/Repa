import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AppRoute, routeUrl } from '../app-route';
import { AuthService } from '../auth/auth.service';
import { Icon, IconComponent } from '../ui/icon.component';
import { ToastKind, ToastService } from '../ui/toast.service';
import { NAV_ITEMS, canSee } from './nav-items';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  protected readonly auth = inject(AuthService);
  protected readonly toasts = inject(ToastService);
  protected readonly ToastKind = ToastKind;
  protected readonly Icon = Icon;
  protected readonly routeUrl = routeUrl;
  protected readonly homeRoute = AppRoute.Home;

  protected readonly navItems = computed(() => {
    const roles = this.auth.user()?.roles ?? [];
    return NAV_ITEMS.filter((item) => canSee(item, roles));
  });

  protected readonly initials = computed(() => {
    const user = this.auth.user();
    return user ? `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase() : '';
  });

  /** Mobile only: the sidebar is an off-canvas drawer. */
  protected readonly menuOpen = signal(false);

  constructor() {
    inject(Router)
      .events.pipe(filter((event) => event instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.menuOpen.set(false));
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }
}
