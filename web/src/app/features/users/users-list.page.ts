import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserRole, type User } from '@repa/shared';
import { apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogComponent } from '../../core/ui/confirm-dialog.component';
import { Icon, IconComponent } from '../../core/ui/icon.component';
import { PaginationComponent } from '../../core/ui/pagination.component';
import { ToastService } from '../../core/ui/toast.service';
import { UsersService } from './users.service';

/** Value of the class filter that shows every class. */
const ALL_CLASSES = 0;
/** Users per page. */
export const USERS_PAGE_SIZE = 25;


@Component({
  selector: 'app-users-list-page',
  imports: [RouterLink, DatePipe, IconComponent, ConfirmDialogComponent, PaginationComponent],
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
  protected readonly newUserUrl = routeUrl(AppRoute.Users, AppRoute.New);
  protected readonly editUrl = (user: User) => routeUrl(AppRoute.Users, user.id);

  protected readonly users = signal<User[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly search = signal('');
  protected readonly classFilter = signal(ALL_CLASSES);
  /** Disabled accounts are hidden until asked for. */
  protected readonly showDisabled = signal(false);
  protected readonly disabledCount = computed(() => this.users().filter((user) => user.disabled).length);

  protected readonly classes = computed(() => [...new Set(this.users().map((u) => u.class))].sort((a, b) => a - b));

  protected readonly filteredUsers = computed(() => {
    const query = this.search().trim().toLowerCase();
    const classFilter = this.classFilter();
    const showDisabled = this.showDisabled();
    return this.users().filter(
      (user) =>
        (classFilter === ALL_CLASSES || user.class === classFilter) &&
        (showDisabled || !user.disabled) &&
        (!query || `${user.firstName} ${user.lastName} ${user.email}`.toLowerCase().includes(query)),
    );
  });

  protected readonly PAGE_SIZE = USERS_PAGE_SIZE;
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly requestedPage = signal(1);
  /** The requested page, kept in range when filters or deletions shrink the list. */
  protected readonly page = computed(() =>
    Math.min(this.requestedPage(), Math.max(1, Math.ceil(this.filteredUsers().length / USERS_PAGE_SIZE))),
  );
  protected readonly pagedUsers = computed(() => {
    const start = (this.page() - 1) * USERS_PAGE_SIZE;
    return this.filteredUsers().slice(start, start + USERS_PAGE_SIZE);
  });

  protected readonly pendingDelete = signal<User | null>(null);
  protected readonly deleting = signal(false);

  protected onShowDisabled(event: Event): void {
    this.showDisabled.set((event.target as HTMLInputElement).checked);
    this.requestedPage.set(1);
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

  /** Changes page and brings the top of the list back into view. */
  protected goToPage(page: number): void {
    this.requestedPage.set(page);
    this.list()?.nativeElement.scrollIntoView?.();
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.requestedPage.set(1);
  }

  protected onClassFilter(event: Event): void {
    this.classFilter.set(Number((event.target as HTMLSelectElement).value));
    this.requestedPage.set(1);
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
