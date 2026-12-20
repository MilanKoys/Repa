import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatMinutes } from '@repa/shared';
import { subjectClass } from './subject-color';

/** One entry's class and time: all the band needs to draw a segment. */
export interface SubjectMinutes {
  subject: string;
  minutes: number | null;
}

export enum WeekBandSize {
  Large = 'large',
  Small = 'small',
}

/**
 * The week as one band: a segment per entry, in the order written, coloured by
 * its class and as wide as its share of the week's minutes.
 */
@Component({
  selector: 'app-week-band',
  template: `
    <div class="band" [class]="'band band--' + size()" role="img" [attr.aria-label]="label()">
      @for (segment of segments(); track $index) {
        <span class="band__seg" [class]="'band__seg ' + subjectClass(segment.subject)" [style.flex-grow]="segment.minutes">
          @if (size() === WeekBandSize.Large) {
            <span class="band__code" aria-hidden="true">{{ segment.subject }}</span>
          }
        </span>
      } @empty {
        <span class="band__empty" aria-hidden="true"></span>
      }
    </div>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .band { display: flex; gap: 2px; width: 100%; overflow: hidden; border-radius: var(--radius-md); }
    .band--large { height: 3rem; }
    .band--small { height: 0.75rem; border-radius: 0.25rem; gap: 1px; }
    .band__seg {
      flex-basis: 0;
      min-width: 0.375rem;
      display: flex;
      align-items: center;
      padding: 0 var(--space-2);
      overflow: hidden;
      background: var(--subject, var(--color-border-strong));
      color: var(--subject-ink);
      container-type: inline-size;
    }
    .band--small .band__seg { min-width: 3px; padding: 0; }
    .band__code { font-size: 0.8125rem; font-weight: 800; letter-spacing: 0.02em; white-space: nowrap; }
    /* A code shows only where its segment has room for it. */
    @container (max-width: 2.75rem) { .band__code { visibility: hidden; } }
    .band__empty { flex: 1; border: 1.5px dashed var(--color-border-strong); border-radius: inherit; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeekBandComponent {
  readonly entries = input.required<SubjectMinutes[]>();
  readonly size = input<WeekBandSize>(WeekBandSize.Large);

  protected readonly WeekBandSize = WeekBandSize;
  protected readonly subjectClass = subjectClass;
  protected readonly segments = computed(() =>
    this.entries()
      .map((entry) => ({ subject: entry.subject.trim(), minutes: Number.isFinite(entry.minutes) ? (entry.minutes ?? 0) : 0 }))
      .filter((entry) => entry.minutes > 0),
  );
  protected readonly label = computed(() => {
    const segments = this.segments();
    if (!segments.length) return 'No time recorded yet';
    const total = segments.reduce((sum, segment) => sum + segment.minutes, 0);
    return `${formatMinutes(total)} recorded in ${segments.length} ${segments.length === 1 ? 'entry' : 'entries'}`;
  });
}
