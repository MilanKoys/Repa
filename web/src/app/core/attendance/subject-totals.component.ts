import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatMinutes } from '@repa/shared';
import { subjectClass } from './subject-color';

export interface SubjectMinutes {
  subject: string;
  minutes: number | null;
}

/** "ETC 3 h 45 min · ZWL 2 h 15 min": the week's time per class abbreviation, largest first. */
@Component({
  selector: 'app-subject-totals',
  template: `
    @if (totals().length) {
      <ul class="totals" aria-label="Time per class">
        @for (total of totals(); track total.subject) {
          <li class="totals__item">
            <span class="subject-tag" [class]="'subject-tag ' + subjectClass(total.subject)">{{ total.subject }}</span>
            <span class="totals__time">{{ formatMinutes(total.minutes) }}</span>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .totals { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-4); margin: 0; padding: 0; list-style: none; }
    .totals__item { display: inline-flex; align-items: center; gap: var(--space-2); }
    .totals__time { color: var(--color-text-muted); font-size: 0.875rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubjectTotalsComponent {
  readonly entries = input.required<SubjectMinutes[]>();

  protected readonly formatMinutes = formatMinutes;
  protected readonly subjectClass = subjectClass;
  protected readonly totals = computed(() => {
    const byKey = new Map<string, { subject: string; minutes: number }>();
    for (const entry of this.entries()) {
      const subject = entry.subject.trim().toUpperCase();
      if (!subject) continue;
      const total = byKey.get(subject) ?? { subject, minutes: 0 };
      total.minutes += Number.isFinite(entry.minutes) ? (entry.minutes ?? 0) : 0;
      byKey.set(subject, total);
    }
    return [...byKey.values()].sort((a, b) => b.minutes - a.minutes || a.subject.localeCompare(b.subject));
  });
}
