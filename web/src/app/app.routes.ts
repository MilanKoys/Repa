import { Routes } from '@angular/router';
import { UserRole } from '@repa/shared';
import { AppRoute, RouteParam } from './core/app-route';
import { authGuard, guestGuard, roleGuard } from './core/auth/auth.guards';
import { ShellComponent } from './core/layout/shell.component';

const TITLE_SUFFIX = ' · Repa';

export const routes: Routes = [
  {
    path: AppRoute.Login,
    title: `Sign in${TITLE_SUFFIX}`,
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: AppRoute.ForgotPassword,
    title: `Forgot password${TITLE_SUFFIX}`,
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password.page').then((m) => m.ForgotPasswordPage),
  },
  {
    // No guard: the link from the email must work even in a browser that is signed in.
    path: AppRoute.ResetPassword,
    title: `Reset password${TITLE_SUFFIX}`,
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password.page').then((m) => m.ResetPasswordPage),
  },
  {
    path: AppRoute.Home,
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: AppRoute.Home,
        pathMatch: 'full',
        title: 'Repa',
        loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
      },
      {
        path: AppRoute.Users,
        canActivate: [roleGuard(UserRole.Admin)],
        children: [
          {
            path: AppRoute.Home,
            pathMatch: 'full',
            title: `Users${TITLE_SUFFIX}`,
            loadComponent: () => import('./features/users/users-list.page').then((m) => m.UsersListPage),
          },
          {
            path: AppRoute.New,
            title: `New user${TITLE_SUFFIX}`,
            loadComponent: () => import('./features/users/user-form.page').then((m) => m.UserFormPage),
          },
          {
            path: `:${RouteParam.Id}`,
            title: `Edit user${TITLE_SUFFIX}`,
            loadComponent: () => import('./features/users/user-form.page').then((m) => m.UserFormPage),
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: AppRoute.Home },
];
