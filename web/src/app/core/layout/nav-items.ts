import { UserRole } from '@repa/shared';
import { AppRoute } from '../app-route';
import { Icon } from '../ui/icon.component';

export interface NavItem {
  label: string;
  route: AppRoute;
  icon: Icon;
  /** Visible only to users with at least one of these roles. Omit for everyone. */
  roles?: UserRole[];
}

/** Sidebar menu. Add one entry per feature. */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Home', route: AppRoute.Home, icon: Icon.Home },
  { label: 'Users', route: AppRoute.Users, icon: Icon.Users, roles: [UserRole.Admin] },
];

export function canSee(item: NavItem, userRoles: readonly UserRole[]): boolean {
  return !item.roles || item.roles.some((role) => userRoles.includes(role));
}
