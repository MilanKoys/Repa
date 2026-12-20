import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, form, submit, validate, validateStandardSchema } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiErrorCode, WebQueryParam, passwordSchema } from '@repa/shared';
import { apiErrorCode, apiErrorMessage } from '../../../core/api/api-error';
import { AppQueryParam, AppRoute, routeUrl } from '../../../core/app-route';
import { AuthService } from '../../../core/auth/auth.service';

interface ResetPasswordForm {
  password: string;
  confirmPassword: string;
}

const MISMATCH_ERROR_KIND = 'mismatch';

@Component({
  selector: 'app-reset-password-page',
  imports: [FormField, RouterLink],
  templateUrl: './reset-password.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly loginUrl = routeUrl(AppRoute.Login);
  protected readonly forgotPasswordUrl = routeUrl(AppRoute.ForgotPassword);

  /** Token from the emailed link (?token=...). */
  protected readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get(WebQueryParam.Token);

  protected readonly model = signal<ResetPasswordForm>({ password: '', confirmPassword: '' });
  protected readonly resetForm = form(this.model, (path) => {
    validateStandardSchema(path.password, passwordSchema);
    validate(path.confirmPassword, ({ value, valueOf }) =>
      value() === valueOf(path.password) ? undefined : { kind: MISMATCH_ERROR_KIND, message: 'Passwords do not match' },
    );
  });

  protected readonly passwordVisible = signal(false);
  protected readonly serverError = signal<string | null>(null);
  /** The link itself is unusable (expired, used, or replaced by a newer one). */
  protected readonly linkInvalid = signal(false);

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.serverError.set(null);
    if (!this.token) return;
    const token = this.token;

    await submit(this.resetForm, async () => {
      try {
        await firstValueFrom(this.auth.resetPassword({ token, password: this.model().password }));
        // Any session in this browser was ended by the password change.
        if (this.auth.isAuthenticated()) this.auth.logout();
        await this.router.navigate([this.loginUrl], { queryParams: { [AppQueryParam.PasswordReset]: true } });
      } catch (error) {
        if (apiErrorCode(error) === ApiErrorCode.InvalidResetToken) this.linkInvalid.set(true);
        else this.serverError.set(apiErrorMessage(error));
      }
      return undefined;
    });
  }
}
