import { Outlet } from 'react-router-dom'
import { HeaderNav } from '@/components/molecules/header-nav'
import { Toaster as SonnerToaster } from '@/components/ui/sonner'
import { Toaster as ToastToaster } from '@/components/ui/toast'
import { TooltipProvider } from '@/components/ui/tooltip'

export function CatalogLayout({
  searchQuery,
  onSearchChange,
  themeMode,
  isDark,
  onToggleTheme,
}) {
  return (
    <TooltipProvider>
      <ToastToaster>
        <div className="min-h-svh bg-background text-foreground">
          <HeaderNav
            searchQuery={searchQuery}
            onSearchChange={onSearchChange}
            isDark={isDark}
            onToggleTheme={onToggleTheme}
          />
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <Outlet />
          </main>
        </div>
        <SonnerToaster theme={themeMode} />
      </ToastToaster>
    </TooltipProvider>
  )
}
