import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserRole, type User } from '@repa/shared';
import { apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogComponent } from '../../core/ui/confirm-dialog.component';
import { Icon, IconComponent } from '../../core/ui/icon.component';
import { ToastService } from '../../core/ui/toast.service';
import { UsersService } from './users.service';

/** Value of the class filter that shows every class. */
const ALL_CLASSES = 0;

/** Which accounts the list shows. */
export enum AccountFilter {
  All = 'all',
  Active = 'active',
  Disabled = 'disabled',
}

@Component({
  selector: 'app-users-list-page',
  imports: [RouterLink, DatePipe, IconComponent, ConfirmDialogComponent],
  templateUrl: './users-list.page.html',
  styleUrl: './users-list.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersListPage implements OnInit {
  private readonly usersService = inject(UsersService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  protected readonly Icon = Icon;
  protected readonly AdminRole = UserRole.Admin;
  protected readonly ALL_CLASSES = ALL_CLASSES;
  protected readonly AccountFilter = AccountFilter;
  protected readonly newUserUrl = routeUrl(AppRoute.Users, AppRoute.New);
  protected readonly editUrl = (user: User) => routeUrl(AppRoute.Users, user.id);

  protected readonly users = signal<User[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly search = signal('');
  protected readonly classFilter = signal(ALL_CLASSES);
  protected readonly accountFilter = signal(AccountFilter.All);
  protected readonly disabledCount = computed(() => this.users().filter((user) => user.disabled).length);

  protected readonly classes = computed(() => [...new Set(this.users().map((u) => u.class))].sort((a, b) => a - b));

  protected readonly filteredUsers = computed(() => {
    const query = this.search().trim().toLowerCase();
    const classFilter = this.classFilter();
    const accountFilter = this.accountFilter();
    return this.users().filter(
      (user) =>
        (classFilter === ALL_CLASSES || user.class === classFilter) &&
        (accountFilter === AccountFilter.All || user.disabled === (accountFilter === AccountFilter.Disabled)) &&
        (!query || `${user.firstName} ${user.lastName} ${user.email}`.toLowerCase().includes(query)),
    );
  });

  protected readonly pendingDelete = signal<User | null>(null);
  protected readonly deleting = signal(false);

  protected onAccountFilter(event: Event): void {
    this.accountFilter.set((event.target as HTMLSelectElement).value as AccountFilter);
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.usersService.list().subscribe({
      next: (users) => {
        this.users.set(users);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  protected isSelf(user: User): boolean {
    return user.id === this.auth.user()?.id;
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  protected onClassFilter(event: Event): void {
    this.classFilter.set(Number((event.target as HTMLSelectElement).value));
  }

  protected confirmDelete(): void {
    const user = this.pendingDelete();
    if (!user) return;
    this.deleting.set(true);
    this.usersService.remove(user.id).subscribe({
      next: () => {
        this.users.update((users) => users.filter((u) => u.id !== user.id));
        this.toast.success(`${user.firstName} ${user.lastName} was deleted.`);
        this.closeDeleteDialog();
      },
      error: (error: unknown) => {
        this.toast.error(apiErrorMessage(error));
        this.closeDeleteDialog();
      },
    });
  }

  protected closeDeleteDialog(): void {
    this.pendingDelete.set(null);
    this.deleting.set(false);
  }
}
