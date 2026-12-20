import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Icon, IconComponent } from './icon.component';

/** Page numbers shown on each side of the current page before the rest collapse into "…". */
const NEIGHBOURS = 1;
/** A gap in the page list, rendered as "…". */
const GAP = 0;

/**
 * Previous / numbered pages / next, for a list paged in the browser.
 * "Showing 26–50 of 108" tells where you are; the current page is marked for screen readers.
 */
@Component({
  selector: 'app-pagination',
  imports: [IconComponent],
  template: `
    <nav class="pager" [attr.aria-label]="label()">
      <p class="pager__range" aria-live="polite">
        Showing <strong>{{ first() }}–{{ last() }}</strong> of {{ total() }}
      </p>
      <div class="pager__pages">
        <button type="button" class="pager__step" [disabled]="page() === 1" (click)="go(page() - 1)" aria-label="Previous page"
          data-testid="page-prev">
          <app-icon [name]="Icon.ChevronLeft" />
        </button>
        @for (item of items(); track $index) {
          @if (item === GAP) {
            <span class="pager__gap" aria-hidden="true">…</span>
          } @else {
            <button type="button" class="pager__page" [attr.aria-current]="item === page() ? 'page' : null" (click)="go(item)"
              [attr.aria-label]="'Page ' + item" data-testid="page">{{ item }}</button>
          }
        }
        <button type="button" class="pager__step" [disabled]="page() === pageCount()" (click)="go(page() + 1)" aria-label="Next page"
          data-testid="page-next">
          <app-icon [name]="Icon.ChevronRight" />
        </button>
      </div>
    </nav>
  `,
  styles: `
    .pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); padding-top: var(--space-4); }
    .pager__range { margin: 0; color: var(--color-text-muted); font-size: 0.875rem; font-variant-numeric: tabular-nums; }
    .pager__range strong { color: var(--color-text); }
    .pager__pages { display: flex; align-items: center; gap: var(--space-1); }
    .pager__page, .pager__step {
      display: grid;
      place-items: center;
      min-width: 2.5rem;
      height: 2.5rem;
      padding: 0 var(--space-2);
      border: 1px solid transparent;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--color-text);
      font: inherit;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    .pager__page:hover, .pager__step:hover:not(:disabled) { background: var(--color-surface-muted); }
    .pager__page:focus-visible, .pager__step:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--color-focus-ring); }
    .pager__page[aria-current='page'] { background: var(--color-shell); color: var(--color-shell-text); }
    .pager__step { border-color: var(--color-border); }
    .pager__step:disabled { color: var(--color-border-strong); cursor: default; }
    .pager__gap { min-width: 1.5rem; color: var(--color-text-muted); text-align: center; }
    @media (pointer: coarse) { .pager__page, .pager__step { min-width: 2.75rem; height: 2.75rem; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationComponent {
  /** Current page, 1-based. */
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  /** Items across all pages. */
  readonly total = input.required<number>();
  readonly label = input('Pages');
  readonly pageChange = output<number>();

  protected readonly Icon = Icon;
  protected readonly GAP = GAP;

  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly first = computed(() => (this.total() ? (this.page() - 1) * this.pageSize() + 1 : 0));
  protected readonly last = computed(() => Math.min(this.page() * this.pageSize(), this.total()));

  /** 1 … 4 5 6 … 12: the first, the last, and the current page with its neighbours. */
  protected readonly items = computed(() => {
    const count = this.pageCount();
    const current = this.page();
    const pages = [...new Set([1, count, ...Array.from({ length: NEIGHBOURS * 2 + 1 }, (_, i) => current - NEIGHBOURS + i)])]
      .filter((p) => p >= 1 && p <= count)
      .sort((a, b) => a - b);
    return pages.flatMap((p, i) => (i > 0 && p - pages[i - 1]! > 1 ? [GAP, p] : [p]));
  });

  protected go(page: number): void {
    if (page >= 1 && page <= this.pageCount() && page !== this.page()) this.pageChange.emit(page);
  }
}
