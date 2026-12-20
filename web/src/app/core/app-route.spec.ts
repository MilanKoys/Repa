import { AppRoute, routeUrl } from './app-route';

describe('routeUrl', () => {
  it.each([
    [[AppRoute.Home], '/'],
    [[AppRoute.Login], '/login'],
    [[AppRoute.Users, AppRoute.New], '/users/new'],
    [[AppRoute.Users, 'abc 1/2'], '/users/abc%201%2F2'],
  ])('%j -> %s', (segments, expected) => {
    expect(routeUrl(...segments)).toBe(expected);
  });
});
