export { PlatformShell } from './PlatformShell';
export { ShellIcon, LogoMark } from './icons';
export type { IconName } from './icons';
export { getMenu, getModules, getModulesByArea, homeHrefForMode, toAdminNavSurface } from './nav-config';
export type { AdminNavSurface, NavItemDef } from './nav-config';
export {
  EVENT_MODE_NAV_GROUPS,
  eventModeHref,
  resolveShellNavMode,
  isEventWorkspacePath,
  parseEventWorkspacePath,
} from './event-mode-nav';
export type {
  EventModeNavGroup,
  EventModeNavItem,
  EventModeSectionId,
} from './event-mode-nav';
export { buildBreadcrumbs } from './routes';
export { useShellBreadcrumbs } from './use-shell-breadcrumbs';
export { ThemeProvider, useTheme } from './use-theme';
