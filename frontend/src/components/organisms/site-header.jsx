import { useLocation } from 'react-router-dom'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { DASHBOARD_FEATURES } from '@/constants/dashboard-nav'

export function SiteHeader() {
  const { pathname } = useLocation()
  const activeFeature = DASHBOARD_FEATURES.find((item) => item.url === pathname)
  const title = activeFeature?.title || 'Dasbor'

  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="me-2 h-6 w-px data-[orientation=vertical]:h-4"
        />
        <div className="flex flex-1 items-center justify-between gap-2">
          <h1 className="text-base font-medium capitalize">{title}</h1>
        </div>
      </div>
    </header>
  )
}
