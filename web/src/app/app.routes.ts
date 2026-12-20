import { Routes } from '@angular/router';
import { AppRoute } from './core/app-route';
import { authGuard, guestGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: AppRoute.Login,
    title: 'Sign in · Repa',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: AppRoute.Home,
    pathMatch: 'full',
    title: 'Repa',
    canActivate: [authGuard],
    loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
  },
  { path: '**', redirectTo: AppRoute.Home },
];
