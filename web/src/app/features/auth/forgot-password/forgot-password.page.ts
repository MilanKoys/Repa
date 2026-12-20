import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, form, submit, validateStandardSchema } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { forgotPasswordSchema, type ForgotPasswordRequest } from '@repa/shared';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AppRoute, routeUrl } from '../../../core/app-route';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-forgot-password-page',
  imports: [FormField, RouterLink],
  templateUrl: './forgot-password.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPasswordPage {
  private readonly auth = inject(AuthService);

  protected readonly loginUrl = routeUrl(AppRoute.Login);

  protected readonly model = signal<ForgotPasswordRequest>({ email: '' });
  protected readonly forgotForm = form(this.model, (path) => validateStandardSchema(path, forgotPasswordSchema));

  /** The address the link was sent to, once the request succeeded. */
  protected readonly sentTo = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.serverError.set(null);

    await submit(this.forgotForm, async () => {
      try {
        await firstValueFrom(this.auth.requestPasswordReset(this.model()));
        this.sentTo.set(this.model().email.trim());
      } catch (error) {
        this.serverError.set(apiErrorMessage(error));
      }
      return undefined;
    });
  }
}
