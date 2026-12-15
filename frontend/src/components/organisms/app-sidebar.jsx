import { NavDocuments } from '@/components/molecules/nav-documents'
import { NavMain } from '@/components/molecules/nav-main'
import { NavNotebook } from '@/components/molecules/nav-notebook'
import { NavUser } from '@/components/molecules/nav-user'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail
} from '@/components/ui/sidebar'
import { DEFAULT_USER } from '@/constants/dashboard-nav'

export function AppSidebar({ variant = 'inset', isDark, onToggleTheme, ...props }) {
  return (
    <Sidebar collapsible="offcanvas" variant={variant} {...props}>
      <SidebarHeader>
        <NavNotebook />
      </SidebarHeader>
      <SidebarContent className="overflow-y-hidden">
        <NavMain />
        <NavDocuments />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={DEFAULT_USER} isDark={isDark} onToggleTheme={onToggleTheme} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
