import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatMinutes, type AttendanceEntry } from '@repa/shared';
import { subjectClass } from './subject-color';
import { SubjectTotalsComponent } from './subject-totals.component';
import { WeekBandComponent } from './week-band.component';

/** Read-only week: the band of the week's time, its total per class, then every entry in full. */
@Component({
  selector: 'app-week-entries',
  imports: [WeekBandComponent, SubjectTotalsComponent],
  template: `
    <div class="sheet__summary">
      <div class="sheet__band">
        <app-week-band [entries]="entries()" />
        <p class="sheet__total"><strong>{{ formatMinutes(total()) }}</strong> in {{ entries().length }} {{ entries().length === 1 ? 'entry' : 'entries' }}</p>
      </div>
      <app-subject-totals [entries]="entries()" />
    </div>
    @if (entries().length) {
      <ol class="entries" aria-label="Entries">
        @for (entry of entries(); track entry.id) {
          <li class="entry-row" [class]="'entry-row ' + subjectClass(entry.subject)" data-testid="entry">
            <span class="entry-row__code">{{ entry.subject }}</span>
            <p class="entry-row__text">{{ entry.description }}</p>
            <span class="entry-row__minutes">{{ formatMinutes(entry.minutes) }}</span>
          </li>
        }
      </ol>
    } @else {
      <p class="sheet__empty">No entries were recorded this week.</p>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-5); padding: var(--space-5); }
    .sheet__summary { display: grid; gap: var(--space-3); }
    .sheet__band { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--space-4); }
    .sheet__total { margin: 0; color: var(--color-text-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
    .sheet__total strong { color: var(--color-text); font-size: 1.375rem; font-weight: 800; letter-spacing: -0.02em; }
    .sheet__empty { margin: 0; color: var(--color-text-muted); }
    @media (max-width: 36rem) {
      :host { padding: var(--space-4); }
      .sheet__band { grid-template-columns: 1fr; gap: var(--space-2); }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeekEntriesComponent {
  readonly entries = input.required<AttendanceEntry[]>();

  protected readonly formatMinutes = formatMinutes;
  protected readonly subjectClass = subjectClass;
  protected readonly total = computed(() => this.entries().reduce((sum, entry) => sum + entry.minutes, 0));
}
