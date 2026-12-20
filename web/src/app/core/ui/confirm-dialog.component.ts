import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  input,
  output,
  viewChild,
} from '@angular/core';

/**
 * Accessible confirmation dialog (role="alertdialog"). Render it with @if when needed.
 * Focuses the cancel button on open (safe default) and closes on Escape or backdrop click.
 */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <div class="backdrop" (click)="cancelled.emit()"></div>
    <div
      class="dialog"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      (keydown.escape)="cancelled.emit()"
    >
      <h2 id="confirm-dialog-title" class="dialog__title">{{ title() }}</h2>
      <p id="confirm-dialog-message" class="dialog__message">{{ message() }}</p>
      <div class="dialog__actions">
        <button #cancelButton type="button" class="button button--secondary" [disabled]="busy()" (click)="cancelled.emit()">
          Cancel
        </button>
        <button type="button" class="button" [class.button--danger]="danger()" data-testid="confirm" [disabled]="busy()" [attr.aria-busy]="busy()" (click)="confirmed.emit()">
          @if (busy()) {
            <span class="spinner" aria-hidden="true"></span>
          }
          {{ confirmLabel() }}
        </button>
      </div>
    </div>
  `,
  styles: `
    :host { position: fixed; inset: 0; z-index: 100; display: grid; place-items: center; padding: var(--space-4); }
    .backdrop { position: absolute; inset: 0; background: rgb(10 12 16 / 0.5); }
    .dialog {
      position: relative; width: 100%; max-width: 26rem; padding: var(--space-6);
      background: var(--color-surface); border: 1px solid var(--color-border);
      border-radius: var(--radius-lg); box-shadow: var(--shadow-lg);
    }
    .dialog__title { margin: 0; font-size: 1.125rem; }
    .dialog__message { margin: var(--space-2) 0 var(--space-6); color: var(--color-text-muted); }
    .dialog__actions { display: flex; justify-content: flex-end; gap: var(--space-3); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly busy = input(false);
  /** Red confirm button for destructive actions. */
  readonly danger = input(true);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  private readonly cancelButton = viewChild.required<ElementRef<HTMLButtonElement>>('cancelButton');

  constructor() {
    afterRenderEffect({ write: () => this.cancelButton().nativeElement.focus() });
  }
}
