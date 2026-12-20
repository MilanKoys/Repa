import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export enum Icon {
  Home = 'home',
  Users = 'users',
  Menu = 'menu',
  Close = 'close',
  Plus = 'plus',
  Edit = 'edit',
  Trash = 'trash',
  Search = 'search',
  Logout = 'logout',
  ArrowLeft = 'arrow-left',
  Calendar = 'calendar',
  CalendarRange = 'calendar-range',
  ClipboardCheck = 'clipboard-check',
  Check = 'check',
  Undo = 'undo',
  Send = 'send',
  Lock = 'lock',
  ChevronLeft = 'chevron-left',
  ChevronRight = 'chevron-right',
  Clock = 'clock',
  CircleCheck = 'circle-check',
  CircleAlert = 'circle-alert',
  Inbox = 'inbox',
  ArrowRight = 'arrow-right',
  Download = 'download',
  Upload = 'upload',
}

/** SVG path data (24x24, stroke-based, Lucide-style). */
const PATHS: Record<Icon, string[]> = {
  [Icon.Home]: ['M3 10.5 12 3l9 7.5', 'M5 9.5V21h14V9.5', 'M10 21v-6h4v6'],
  [Icon.Users]: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  [Icon.Menu]: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  [Icon.Close]: ['M18 6 6 18', 'M6 6l12 12'],
  [Icon.Plus]: ['M12 5v14', 'M5 12h14'],
  [Icon.Edit]: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'],
  [Icon.Trash]: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6', 'M14 11v6'],
  [Icon.Search]: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16', 'm21 21-4.3-4.3'],
  [Icon.Logout]: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
  [Icon.ArrowLeft]: ['m12 19-7-7 7-7', 'M19 12H5'],
  [Icon.Calendar]: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z'],
  [Icon.CalendarRange]: ['M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z', 'M16 2v4', 'M8 2v4', 'M3 10h18', 'M17 14h-6', 'M13 18H7'],
  [Icon.ClipboardCheck]: ['M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z', 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2', 'm9 14 2 2 4-4'],
  [Icon.Check]: ['M20 6 9 17l-5-5'],
  [Icon.Undo]: ['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
  [Icon.Send]: ['m22 2-7 20-4-9-9-4Z', 'M22 2 11 13'],
  [Icon.Lock]: ['M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z', 'M7 11V7a5 5 0 0 1 10 0v4'],
  [Icon.ChevronLeft]: ['m15 18-6-6 6-6'],
  [Icon.ChevronRight]: ['m9 18 6-6-6-6'],
  [Icon.CircleCheck]: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'm9 12 2 2 4-4'],
  [Icon.CircleAlert]: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'M12 8v4', 'M12 16h.01'],
  [Icon.Inbox]: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z'],
  [Icon.ArrowRight]: ['M5 12h14', 'm12 5 7 7-7 7'],
  [Icon.Download]: ['M12 15V3', 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm7 10 5 5 5-5'],
  [Icon.Upload]: ['M12 3v12', 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm17 8-5-5-5 5'],
  [Icon.Clock]: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'M12 6v6l4 2'],
};

@Component({
  selector: 'app-icon',
  template: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      @for (d of paths(); track $index) {
        <path [attr.d]="d" />
      }
    </svg>
  `,
  styles: `:host { display: inline-flex; width: 1.125rem; height: 1.125rem; flex: none; } svg { width: 100%; height: 100%; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-icon]': 'name()' },
})
export class IconComponent {
  readonly name = input.required<Icon>();
  protected paths = () => PATHS[this.name()];
}
