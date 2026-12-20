import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiErrorCode, ApiPath, UserRole, buildApiPath, type User } from '@repa/shared';
import { TEST_ADMIN, TEST_USER, storeSession } from '../../../testing/auth-fixtures';
import { click, query, queryAll, settle, text } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { ToastService } from '../../core/ui/toast.service';
import { USERS_PAGE_SIZE, UsersListPage } from './users-list.page';

const OTHER: User = {
  ...TEST_USER,
  id: '65f000000000000000000003',
  email: 'alan@test.local',
  firstName: 'Alan',
  lastName: 'Turing',
  class: 2,
};
const USERS = [TEST_ADMIN, OTHER, TEST_USER];

describe('UsersListPage', () => {
  let fixture: ComponentFixture<UsersListPage>;
  let http: HttpTestingController;

  async function setup(): Promise<void> {
    storeSession({ user: TEST_ADMIN });
    TestBed.configureTestingModule({
      imports: [UsersListPage],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UsersListPage);
    await fixture.whenStable();
  }

  async function loadWith(users: User[]): Promise<void> {
    http.expectOne(ApiPath.Users).flush({ data: users });
    await fixture.whenStable();
  }

  const rows = () => queryAll(fixture, '[data-testid=user-row]');
  /** A card's name without its badges ("You", "Disabled"). */
  const rowNames = () =>
    rows().map((row) => {
      const name = row.querySelector('.lv2__name')!.cloneNode(true) as HTMLElement;
      name.querySelectorAll('.badge').forEach((badge) => badge.remove());
      return name.textContent!.trim();
    });

  async function search(value: string): Promise<void> {
    const input = query<HTMLInputElement>(fixture, 'input[type=search]')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('shows a loading state, then the users', async () => {
    await setup();
    expect(query(fixture, '[role=status]')?.getAttribute('aria-label')).toContain('Loading users');

    await loadWith(USERS);
    expect(rowNames()).toEqual(['Grace Hopper', 'Alan Turing', 'Ada Lovelace']);
    expect(text(fixture, '.f1__count')).toBe('3 of 3 users');
  });

  it('shows email, class and roles for each user', async () => {
    await setup();
    await loadWith([OTHER]);
    const card = rows()[0]!;
    expect(card.querySelector('.lv2__email')!.textContent!.trim()).toBe('alan@test.local');
    expect(card.querySelector('.lv2__meta strong')!.textContent!.trim()).toBe('2');
    expect(card.querySelector('.lv2__roles .badge')!.textContent!.trim()).toBe(UserRole.User);
  });

  it('marks the signed-in admin and offers no delete for them', async () => {
    await setup();
    await loadWith(USERS);
    const selfRow = rows()[0]!;
    expect(selfRow.querySelector('.badge')!.textContent).toBe('You');
    expect(selfRow.textContent).not.toContain('Delete');
    expect(rows()[1]!.textContent).toContain('Delete');
  });

  it('links each row to its edit page', async () => {
    await setup();
    await loadWith([OTHER]);
    const edit = rows()[0]!.querySelector<HTMLAnchorElement>('a')!;
    expect(edit.getAttribute('href')).toBe(`/users/${OTHER.id}`);
  });

  it('filters by name or email', async () => {
    await setup();
    await loadWith(USERS);
    await search('turing');
    expect(rowNames()).toEqual(['Alan Turing']);
    await search('ADA@');
    expect(rowNames()).toEqual(['Ada Lovelace']);
    expect(text(fixture, '.f1__count')).toBe('1 of 3 users');
  });

  it('filters by class', async () => {
    await setup();
    await loadWith(USERS);
    const select = query<HTMLSelectElement>(fixture, '[data-testid=class-filter]')!;
    expect([...select.options].map((o) => o.textContent!.trim())).toEqual(['All classes', 'Class 1', 'Class 2', 'Class 3']);

    select.value = '2';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(rowNames()).toEqual(['Alan Turing']);
  });

  it('hides disabled accounts until "Show disabled" is switched on', async () => {
    await setup();
    await loadWith([TEST_ADMIN, { ...OTHER, disabled: true }, TEST_USER]);
    expect(rowNames()).toEqual(['Grace Hopper', 'Ada Lovelace']);
    expect(text(fixture, '.f1__count')).toBe('2 of 3 users');

    const toggle = query<HTMLInputElement>(fixture, '[data-testid=show-disabled]')!;
    expect(toggle.checked).toBe(false);
    expect(toggle.closest('label')!.textContent).toContain('Show disabled 1');
    toggle.click();
    await fixture.whenStable();

    expect(rowNames()).toEqual(['Grace Hopper', 'Alan Turing', 'Ada Lovelace']);
    expect(rows()[1]!.querySelector('[data-testid=disabled-badge]')).not.toBeNull();
    expect(rows()[1]!.classList).toContain('lv2__card--disabled');
  });

  it('offers no switch when no account is disabled', async () => {
    await setup();
    await loadWith(USERS);
    expect(query(fixture, '[data-testid=show-disabled]')).toBeNull();
  });

  describe('paging', () => {
    /** Students named Student 01, 02, … so the order is predictable. */
    const many = (count: number): User[] =>
      Array.from({ length: count }, (_, i) => ({
        ...TEST_USER,
        id: `65f1000000000000000000${String(i).padStart(2, '0')}`,
        email: `s${i}@test.local`,
        firstName: 'Student',
        lastName: String(i + 1).padStart(2, '0'),
      }));
    const pageButton = (label: string) =>
      queryAll<HTMLButtonElement>(fixture, '[data-testid=page]').find((b) => b.textContent!.trim() === label)!;

    it('shows one page at a time with a pager', async () => {
      await setup();
      await loadWith(many(USERS_PAGE_SIZE + 5));
      expect(rows()).toHaveLength(USERS_PAGE_SIZE);
      expect(text(fixture, '.pager__range')).toBe(`Showing 1–${USERS_PAGE_SIZE} of ${USERS_PAGE_SIZE + 5}`);
      expect(pageButton('1').getAttribute('aria-current')).toBe('page');
      expect(query<HTMLButtonElement>(fixture, '[data-testid=page-prev]')!.disabled).toBe(true);

      await click(fixture, '[data-testid=page-next]');
      expect(rowNames()).toEqual(['Student 26', 'Student 27', 'Student 28', 'Student 29', 'Student 30']);
      expect(pageButton('2').getAttribute('aria-current')).toBe('page');
      expect(query<HTMLButtonElement>(fixture, '[data-testid=page-next]')!.disabled).toBe(true);
    });

    it('goes back to the first page when the filters change', async () => {
      await setup();
      await loadWith(many(USERS_PAGE_SIZE + 5));
      pageButton('2').click();
      await fixture.whenStable();
      await search('student');
      expect(rowNames()[0]).toBe('Student 01');
    });

    it('needs no pager for a single page', async () => {
      await setup();
      await loadWith(many(USERS_PAGE_SIZE));
      expect(query(fixture, 'app-pagination')).toBeNull();
    });

    it('collapses long page lists around the current page', async () => {
      await setup();
      await loadWith(many(USERS_PAGE_SIZE * 8));
      const labels = () => [...query(fixture, '.pager__pages')!.querySelectorAll('[data-testid=page], .pager__gap')].map((el) => el.textContent!.trim());
      expect(labels()).toEqual(['1', '2', '…', '8']);
      pageButton('2').click();
      await fixture.whenStable();
      pageButton('3').click();
      await fixture.whenStable();
      pageButton('4').click();
      await fixture.whenStable();
      expect(labels()).toEqual(['1', '…', '3', '4', '5', '…', '8']);
    });
  });

  it('explains when nothing matches', async () => {
    await setup();
    await loadWith(USERS);
    await search('nobody-matches-this');
    expect(text(fixture, '[data-testid=empty]')).toBe('No users match your filters.');
  });

  it('shows an error with a retry button when loading fails', async () => {
    await setup();
    http.expectOne(ApiPath.Users).flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(text(fixture, '[role=alert]')).toContain('Something went wrong');

    await click(fixture, '.state button');
    await loadWith(USERS);
    expect(rows().length).toBe(3);
  });

  describe('deleting', () => {
    async function openDeleteFor(index: number): Promise<void> {
      rows()[index]!.querySelector<HTMLButtonElement>('button')!.click();
      await fixture.whenStable();
    }

    it('asks for confirmation naming the user, and can be cancelled', async () => {
      await setup();
      await loadWith(USERS);
      await openDeleteFor(1);

      const dialog = query(fixture, '[role=alertdialog]')!;
      expect(dialog.textContent).toContain('Alan Turing');
      expect(dialog.textContent).toContain('cannot be undone');
      expect(document.activeElement?.textContent?.trim()).toBe('Cancel');

      queryAll<HTMLButtonElement>(fixture, '[role=alertdialog] button')[0]!.click();
      await fixture.whenStable();
      expect(query(fixture, '[role=alertdialog]')).toBeNull();
      http.expectNone(buildApiPath(ApiPath.UserById, { id: OTHER.id }));
    });

    it('deletes after confirming, removes the row and confirms with a toast', async () => {
      await setup();
      await loadWith(USERS);
      const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
      await openDeleteFor(1);
      await click(fixture, '[data-testid=confirm]');

      const req = http.expectOne(buildApiPath(ApiPath.UserById, { id: OTHER.id }));
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await settle(fixture);

      expect(rowNames()).toEqual(['Grace Hopper', 'Ada Lovelace']);
      expect(query(fixture, '[role=alertdialog]')).toBeNull();
      expect(toast).toHaveBeenCalledWith('Alan Turing was deleted.');
    });

    it('keeps the row and reports the error when deleting fails', async () => {
      await setup();
      await loadWith(USERS);
      const toast = vi.spyOn(TestBed.inject(ToastService), 'error');
      await openDeleteFor(1);
      await click(fixture, '[data-testid=confirm]');

      http.expectOne(buildApiPath(ApiPath.UserById, { id: OTHER.id })).flush(
        { error: { code: ApiErrorCode.CannotDeleteSelf, message: '' } },
        { status: 403, statusText: 'Forbidden' },
      );
      await settle(fixture);

      expect(rows().length).toBe(3);
      expect(toast).toHaveBeenCalledWith('You cannot delete your own account.');
    });
  });
});
