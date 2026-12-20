import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormField, form, submit, validateStandardSchema, type FieldTree } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiErrorCode, UserRole, type UpdateUserRequest, type User } from '@repa/shared';
import { apiErrorCode, apiErrorMessage } from '../../core/api/api-error';
import { AppRoute, routeUrl } from '../../core/app-route';
import { AuthService } from '../../core/auth/auth.service';
import { Icon, IconComponent } from '../../core/ui/icon.component';
import { ToastService } from '../../core/ui/toast.service';
import { UsersService } from './users.service';
import { createUserFormSchema, editUserFormSchema, emptyUserForm, type UserFormModel } from './user-form.schema';

const SERVER_ERROR_KIND = 'server';

/** Create (route /users/new) or edit (route /users/:id) a user. */
@Component({
  selector: 'app-user-form-page',
  imports: [FormField, RouterLink, IconComponent],
  templateUrl: './user-form.page.html',
  styleUrl: './user-form.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserFormPage implements OnInit {
  private readonly usersService = inject(UsersService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Bound from the `:id` route parameter; undefined when creating. */
  readonly id = input<string>();

  protected readonly Icon = Icon;
  protected readonly allRoles = Object.values(UserRole);
  protected readonly listUrl = routeUrl(AppRoute.Users);

  protected readonly isEdit = computed(() => this.id() !== undefined);
  protected readonly isSelf = computed(() => this.id() === this.auth.user()?.id);

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly original = signal<User | null>(null);
  protected readonly passwordVisible = signal(false);

  protected readonly model = signal<UserFormModel>(emptyUserForm());

  /** Header initials and name, following the form as it is typed. */
  protected readonly initials = computed(() => {
    const { firstName, lastName } = this.model();
    return firstName.trim().charAt(0) + lastName.trim().charAt(0) || '?';
  });
  protected readonly displayName = computed(() => {
    const { firstName, lastName } = this.model();
    return `${firstName} ${lastName}`.trim() || 'New user';
  });
  protected readonly userForm = form(this.model, (path) =>
    validateStandardSchema(path, () => (this.isEdit() ? editUserFormSchema : createUserFormSchema)),
  );

  ngOnInit(): void {
    const id = this.id();
    if (!id) return;
    this.loading.set(true);
    this.usersService.get(id).subscribe({
      next: (user) => {
        this.original.set(user);
        this.model.set({
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          // Users created before classes existed have none; the form must still have the field.
          class: user.class ?? null,
          password: '',
          roles: [...user.roles],
          disabled: user.disabled,
        });
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  protected hasRole(role: UserRole): boolean {
    return this.userForm.roles().value().includes(role);
  }

  /** You cannot take away your own admin role (the API refuses it too). */
  protected isRoleLocked(role: UserRole): boolean {
    return this.isSelf() && role === UserRole.Admin && this.original()?.roles.includes(UserRole.Admin) === true;
  }

  protected toggleRole(role: UserRole, checked: boolean): void {
    const roles = this.userForm.roles();
    roles.value.update((current) => (checked ? [...current, role] : current.filter((r) => r !== role)));
    roles.markAsTouched();
  }

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.serverError.set(null);

    await submit(this.userForm, async (fields) => {
      const value = this.model();
      try {
        const id = this.id();
        const saved = id
          ? await firstValueFrom(this.usersService.update(id, this.changes(value)))
          : await firstValueFrom(
              this.usersService.create({
                email: value.email,
                firstName: value.firstName,
                lastName: value.lastName,
                class: value.class!,
                password: value.password,
                roles: value.roles,
              }),
            );
        this.toast.success(
          id ? `Saved changes to ${saved.firstName} ${saved.lastName}.` : `${saved.firstName} ${saved.lastName} was added.`,
        );
        if (id && this.isSelf()) await firstValueFrom(this.auth.refreshUser());
        await this.router.navigateByUrl(this.listUrl);
        return undefined;
      } catch (error) {
        return this.toFieldErrors(error, fields);
      }
    });
  }

  /** Only send fields that changed; an empty password keeps the current one. */
  private changes(value: UserFormModel): UpdateUserRequest {
    const original = this.original();
    const changes: UpdateUserRequest = {};
    if (value.email.trim().toLowerCase() !== original?.email) changes.email = value.email;
    if (value.firstName.trim() !== original?.firstName) changes.firstName = value.firstName;
    if (value.lastName.trim() !== original?.lastName) changes.lastName = value.lastName;
    if (value.class !== original?.class) changes.class = value.class!;
    if (!sameRoles(value.roles, original?.roles ?? [])) changes.roles = value.roles;
    if (value.disabled !== (original?.disabled ?? false)) changes.disabled = value.disabled;
    if (value.password) changes.password = value.password;
    // PATCH needs at least one field; re-sending the first name is a harmless no-op.
    return Object.keys(changes).length ? changes : { firstName: value.firstName };
  }

  private toFieldErrors(error: unknown, fields: FieldTree<UserFormModel>) {
    if (apiErrorCode(error) === ApiErrorCode.Conflict) {
      return { kind: SERVER_ERROR_KIND, message: 'This email is already used by another user', fieldTree: fields.email };
    }
    this.serverError.set(apiErrorMessage(error));
    return undefined;
  }
}

function sameRoles(a: readonly UserRole[], b: readonly UserRole[]): boolean {
  return a.length === b.length && a.every((role) => b.includes(role));
}
