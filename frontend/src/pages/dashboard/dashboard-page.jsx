import { AppSidebar } from '@/components/organisms/app-sidebar'
import { ChartAreaInteractive } from '@/components/organisms/chart-area-interactive'
import { DataTable } from '@/components/organisms/data-table'
import { SectionCards } from '@/components/organisms/section-cards'
import { SiteHeader } from '@/components/organisms/site-header'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Toaster as SonnerToaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import dashboardData from '@/constants/dashboard-data.json'

export function DashboardPage({ themeMode, isDark, onToggleTheme }) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <SiteHeader isDark={isDark} onToggleTheme={onToggleTheme} />
          <div className="flex flex-1 flex-col">
            <div className="@container/main flex flex-1 flex-col gap-2">
              <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
                <SectionCards />
                <div className="px-4 lg:px-6">
                  <ChartAreaInteractive />
                </div>
                <DataTable data={dashboardData} />
              </div>
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
      <SonnerToaster theme={themeMode} />
    </TooltipProvider>
  )
}
