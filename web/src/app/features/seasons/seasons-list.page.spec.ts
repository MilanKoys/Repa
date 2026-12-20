import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiPath, buildApiPath } from '@repa/shared';
import { TEST_SEASON } from '../../../testing/attendance-fixtures';
import { TEST_ADMIN, storeSession } from '../../../testing/auth-fixtures';
import { click, query, queryAll, settle, text } from '../../../testing/dom';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { SeasonsListPage } from './seasons-list.page';

const OLD = { ...TEST_SEASON, id: 'season-0', name: '2025/26', startDate: '2025-09-15', active: false };

describe('SeasonsListPage', () => {
  let fixture: ComponentFixture<SeasonsListPage>;
  let http: HttpTestingController;

  async function setup(seasons = [TEST_SEASON, OLD]): Promise<void> {
    localStorage.clear();
    storeSession({ user: TEST_ADMIN });
    TestBed.configureTestingModule({
      imports: [SeasonsListPage],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SeasonsListPage);
    await fixture.whenStable();
    http.expectOne(ApiPath.Seasons).flush({ data: seasons });
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('marks the active season and hides delete for it', async () => {
    await setup();
    const rows = queryAll(fixture, '[data-testid=season-row]');
    expect(rows[0]!.textContent).toContain('Active');
    expect(rows[0]!.textContent).not.toContain('Delete');
    expect(rows[1]!.textContent).toContain('Make active');
  });

  it('activates another season after confirmation', async () => {
    await setup();
    const makeActive = queryAll<HTMLButtonElement>(fixture, '[data-testid=season-row] button')[0]!;
    makeActive.click();
    await fixture.whenStable();
    await click(fixture, '[data-testid=confirm]');
    http.expectOne(buildApiPath(ApiPath.SeasonActivate, { id: OLD.id })).flush({ data: { ...OLD, active: true } });
    await settle(fixture);
    const rows = queryAll(fixture, '[data-testid=season-row]');
    expect(rows[1]!.textContent).toContain('Active');
    expect(rows[0]!.textContent).toContain('Make active');
  });

  it('shows an empty state', async () => {
    await setup([]);
    expect(text(fixture, '[data-testid=empty]')).toContain('No seasons yet');
    expect(query(fixture, '[data-testid=season-row]')).toBeNull();
  });
});
