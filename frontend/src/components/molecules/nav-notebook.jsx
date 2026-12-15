import { useState } from 'react'
import { Check, Folder, MoreVertical, Plus } from 'lucide-react'
import { WorkspaceFormModal } from '@/components/organisms/workspace-form-modal'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { Spinner } from '@/components/ui/spinner'
import { NOTEBOOK_ICONS } from '@/constants/dashboard-nav'
import { useWorkspace } from '@/hooks/use-workspace'

export function NavNotebook() {
  const { isMobile } = useSidebar()
  const {
    workspaces,
    activeWorkspace,
    isLoading,
    isSubmitting,
    selectWorkspace,
    handleCreateWorkspace,
  } = useWorkspace()

  const [isCreateOpen, setIsCreateOpen] = useState(false)

  const activeIconEntry = activeWorkspace?.icon
    ? NOTEBOOK_ICONS.find((item) => item.value === activeWorkspace.icon)
    : null

  const handleCreateSubmit = async (payload) => {
    try {
      await handleCreateWorkspace(payload)
      setIsCreateOpen(false)
    } catch {
      // error toast handled in WorkspaceProvider
    }
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                />
              }
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                {isLoading ? (
                  <Spinner className="size-4" />
                ) : activeIconEntry ? (
                  <activeIconEntry.Icon className="size-4" />
                ) : activeWorkspace?.icon ? (
                  <span className="text-sm leading-none">{activeWorkspace.icon}</span>
                ) : (
                  <Folder className="size-4" />
                )}
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">
                  {isLoading
                    ? 'Memuat...'
                    : activeWorkspace?.name || 'Belum Ada Ruang Kerja'}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  Ruang Kerja
                </span>
              </div>
              <MoreVertical className="ml-auto" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="min-w-64 rounded-lg"
              align="start"
              side={isMobile ? 'bottom' : 'right'}
              sideOffset={4}
            >
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                  Ruang Kerja
                </DropdownMenuLabel>
                {workspaces.length === 0 ? (
                  <div className="px-2 py-2 text-xs text-muted-foreground">
                    {isLoading ? 'Memuat ruang kerja...' : 'Belum ada ruang kerja.'}
                  </div>
                ) : (
                  workspaces.map((ws) => {
                    const itemIconEntry = NOTEBOOK_ICONS.find(
                      (item) => item.value === ws.icon
                    )
                    const isActive = activeWorkspace?.id === ws.id

                    return (
                      <DropdownMenuItem
                        key={ws.id}
                        onClick={() => selectWorkspace(ws.id)}
                        className="justify-between gap-2 p-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="flex size-6 shrink-0 items-center justify-center rounded-md border">
                            {itemIconEntry ? (
                              <itemIconEntry.Icon className="size-3.5 shrink-0" />
                            ) : ws.icon ? (
                              <span className="text-xs leading-none">{ws.icon}</span>
                            ) : (
                              <Folder className="size-3.5 shrink-0" />
                            )}
                          </div>
                          <span className="truncate">{ws.name}</span>
                        </div>
                        {isActive ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
                      </DropdownMenuItem>
                    )
                  })
                )}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="w-full justify-start gap-2 py-2"
                onClick={() => setIsCreateOpen(true)}
              >
                <div className="flex size-6 items-center justify-center rounded-md border bg-transparent">
                  <Plus className="size-4" />
                </div>
                <div className="font-medium">Ruang Kerja Baru</div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <WorkspaceFormModal
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        isSubmitting={isSubmitting}
        onSubmit={handleCreateSubmit}
      />
    </>
  )
}
