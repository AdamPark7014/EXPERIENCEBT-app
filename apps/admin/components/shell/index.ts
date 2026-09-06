export { PlatformShell } from './PlatformShell';
export { ShellIcon, LogoMark } from './icons';
export type { IconName } from './icons';
export {
  NAV_GROUPS,
  ACCESS_NAV_GROUPS,
  MANAGER_NAV_GROUPS,
  PLATFORM_NAV_GROUPS,
  flattenNavItems,
  getNavGroups,
  navGroupsForSurface,
  homeHrefForSurface,
  homeHrefForMode,
  toAdminNavSurface,
  isNavGroupActive,
} from './nav-config';
export type { AdminNavSurface, NavGroupDef, NavItemDef } from './nav-config';
export { SubdivisionHub } from './SubdivisionHub';
export { buildBreadcrumbs } from './routes';
export { ThemeProvider, useTheme } from './use-theme';
