import { PlatformLocation } from '@angular/common';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiPath } from '@repa/shared';
import { apiBaseInterceptor } from './api-base.interceptor';

describe('apiBaseInterceptor', () => {
  function setup(baseHref: string) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiBaseInterceptor])),
        provideHttpClientTesting(),
        { provide: PlatformLocation, useValue: { getBaseHrefFromDOM: () => baseHref } },
      ],
    });
    return { http: TestBed.inject(HttpClient), ctrl: TestBed.inject(HttpTestingController) };
  }

  it('leaves API paths alone at the root', () => {
    const { http, ctrl } = setup('/');
    http.get(ApiPath.Health).subscribe();
    ctrl.expectOne(ApiPath.Health).flush({});
    ctrl.verify();
  });

  it('puts API paths under a sub-path base', () => {
    const { http, ctrl } = setup('/v2/');
    http.get(ApiPath.Health).subscribe();
    ctrl.expectOne(`/v2${ApiPath.Health}`).flush({});
    http.get('/other.json').subscribe();
    ctrl.expectOne('/other.json').flush({});
    ctrl.verify();
  });
});
