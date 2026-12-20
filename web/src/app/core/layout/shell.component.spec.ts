import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TEST_ADMIN, storeSession } from '../../../testing/auth-fixtures';
import { click, query, queryAll, text } from '../../../testing/dom';
import { AppRoute, routeUrl } from '../app-route';
import { AuthService } from '../auth/auth.service';
import { ToastService } from '../ui/toast.service';
import { ShellComponent } from './shell.component';

describe('ShellComponent', () => {
  let fixture: ComponentFixture<ShellComponent>;

  async function setup(): Promise<void> {
    TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(ShellComponent);
    await fixture.whenStable();
  }

  const navLabels = () => queryAll(fixture, '.nav-link').map((a) => a.textContent?.trim());

  beforeEach(() => localStorage.clear());

  it('shows students their attendance and no admin items', async () => {
    storeSession();
    await setup();
    expect(navLabels()).toEqual(['Home', 'Attendance']);
  });

  it('shows the admin items to admins', async () => {
    storeSession({ user: TEST_ADMIN });
    await setup();
    expect(navLabels()).toEqual(['Home', 'Review', 'Seasons', 'Users']);
    const usersLink = queryAll<HTMLAnchorElement>(fixture, '.nav-link')[3]!;
    expect(usersLink.getAttribute('href')).toBe(routeUrl(AppRoute.Users));
  });

  it('shows the signed-in user and their initials', async () => {
    storeSession({ user: TEST_ADMIN });
    await setup();
    expect(text(fixture, '.topbar__name')).toBe('Grace Hopper');
    expect(text(fixture, '.avatar')).toBe('GH');
  });

  it('signs out', async () => {
    storeSession();
    await setup();
    const auth = TestBed.inject(AuthService);
    const buttons = queryAll<HTMLButtonElement>(fixture, '.topbar__user button');
    buttons.find((b) => b.textContent?.includes('Sign out'))!.click();
    await fixture.whenStable();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('toggles the mobile menu', async () => {
    storeSession();
    await setup();
    const toggle = () => query<HTMLButtonElement>(fixture, '.topbar__menu')!;
    expect(toggle().getAttribute('aria-expanded')).toBe('false');

    await click(fixture, '.topbar__menu');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(query(fixture, '.sidebar')!.classList).toContain('sidebar--open');

    await click(fixture, '.scrim');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('renders toasts in a live region and lets them be dismissed', async () => {
    storeSession();
    await setup();
    TestBed.inject(ToastService).success('Saved!');
    await fixture.whenStable();

    expect(query(fixture, '.toasts')!.getAttribute('aria-live')).toBe('polite');
    expect(text(fixture, '.toast--success')).toContain('Saved!');

    await click(fixture, '.toast__close');
    expect(query(fixture, '.toast')).toBeNull();
  });
});
