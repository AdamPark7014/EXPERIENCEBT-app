<<<<<<< HEAD
=======
'use client';

>>>>>>> cursor/platform-admin-panels
import type { ReactNode } from 'react';
import { PlatformShell } from '@/components/shell';

/**
 * Shared shell for both surfaces served by this app:
 * - `admin.` / `admin-preview.` → platform ops (ExperienceBT chrome + PLATFORM_NAV)
 * - `manager.{evento}.` → organizer (tenant brand + MANAGER_NAV)
 */
export default function PlatformLayout({ children }: { children: ReactNode }) {
  return <PlatformShell>{children}</PlatformShell>;
}
