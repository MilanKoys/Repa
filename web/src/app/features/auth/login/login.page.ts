import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, form, submit, validateStandardSchema } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { loginSchema, type LoginRequest } from '@repa/shared';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AppQueryParam, AppRoute, routeUrl } from '../../../core/app-route';
import { safeReturnUrl } from '../../../core/auth/auth.guards';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-login-page',
  imports: [FormField, RouterLink],
  templateUrl: './login.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly forgotPasswordUrl = routeUrl(AppRoute.ForgotPassword);
  /** Shown after arriving from a successful password reset. */
  protected readonly passwordWasReset = this.route.snapshot.queryParamMap.has(AppQueryParam.PasswordReset);

  protected readonly credentials = signal<LoginRequest>({ email: '', password: '' });
  /** Validated with the same zod schema the API uses. */
  protected readonly loginForm = form(this.credentials, (path) => validateStandardSchema(path, loginSchema));

  protected readonly passwordVisible = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.serverError.set(null);

    await submit(this.loginForm, async () => {
      try {
        await firstValueFrom(this.auth.login(this.credentials()));
        const returnUrl = this.route.snapshot.queryParamMap.get(AppQueryParam.ReturnUrl);
        await this.router.navigateByUrl(safeReturnUrl(returnUrl));
      } catch (error) {
        this.serverError.set(apiErrorMessage(error));
      }
      return undefined;
    });
  }
}
