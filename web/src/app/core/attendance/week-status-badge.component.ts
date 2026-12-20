import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { WeekStatus } from '@repa/shared';

export const WEEK_STATUS_LABELS: Record<WeekStatus, string> = {
  [WeekStatus.NotStarted]: 'Not started',
  [WeekStatus.Draft]: 'Draft',
  [WeekStatus.Submitted]: 'Submitted',
  [WeekStatus.Approved]: 'Approved',
  [WeekStatus.Returned]: 'Sent back',
};

enum BadgeTone {
  Neutral = 'neutral',
  Draft = 'draft',
  Info = 'info',
  Success = 'success',
  Warning = 'warning',
}

const TONES: Record<WeekStatus, BadgeTone> = {
  [WeekStatus.NotStarted]: BadgeTone.Neutral,
  [WeekStatus.Draft]: BadgeTone.Draft,
  [WeekStatus.Submitted]: BadgeTone.Info,
  [WeekStatus.Approved]: BadgeTone.Success,
  [WeekStatus.Returned]: BadgeTone.Warning,
};

@Component({
  selector: 'app-week-status-badge',
  template: `<span class="badge status" [class]="'badge status status--' + tone()" [attr.data-status]="status()">{{ label() }}</span>`,
  styles: `
    .status { gap: 0.375rem; border: 1px solid transparent; text-transform: none; white-space: nowrap; }
    .status::before { content: ''; width: 0.4375rem; height: 0.4375rem; border-radius: 50%; background: currentColor; }
    .status--neutral { border-color: var(--color-border-strong); background: transparent; }
    .status--draft { background: var(--color-surface-muted); color: var(--color-text); }
    .status--info { background: var(--color-info-soft); border-color: var(--color-info-border); color: var(--color-info); }
    .status--success { background: var(--color-success-soft); border-color: var(--color-success-border); color: var(--color-success); }
    .status--warning { background: var(--color-warning-soft); border-color: var(--color-warning-border); color: var(--color-warning); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeekStatusBadgeComponent {
  readonly status = input.required<WeekStatus>();
  protected readonly label = computed(() => WEEK_STATUS_LABELS[this.status()]);
  protected readonly tone = computed(() => TONES[this.status()]);
}
