import { Outlet } from 'react-router-dom'
import { AppSidebar } from '@/components/organisms/app-sidebar'
import { SiteHeader } from '@/components/organisms/site-header'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Toaster as SonnerToaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DocumentProvider } from '@/contexts/document-context'
import { WorkspaceProvider } from '@/contexts/workspace-context'

export function DashboardLayout({ themeMode, isDark, onToggleTheme }) {
  return (
    <TooltipProvider>
      <WorkspaceProvider>
        <DocumentProvider>
        <SidebarProvider
          style={{
            '--sidebar-width': 'calc(var(--spacing) * 72)',
            '--header-height': 'calc(var(--spacing) * 12)',
          }}
        >
          <AppSidebar variant="inset" isDark={isDark} onToggleTheme={onToggleTheme} />
          <SidebarInset>
            <SiteHeader isDark={isDark} onToggleTheme={onToggleTheme} />
            <div className="flex flex-1 flex-col">
              <div className="@container/main flex flex-1 flex-col gap-2">
                <Outlet />
              </div>
            </div>
          </SidebarInset>
        </SidebarProvider>
        <SonnerToaster theme={themeMode} />
        </DocumentProvider>
      </WorkspaceProvider>
    </TooltipProvider>
  )
}
