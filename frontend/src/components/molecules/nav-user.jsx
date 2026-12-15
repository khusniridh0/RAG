import { useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  ActivityIcon,
  Code2Icon,
  ComponentIcon,
  MoonIcon,
  MoreVerticalIcon,
  PencilIcon,
  SunIcon,
  Trash2Icon,
} from "lucide-react"

import { WorkspaceFormModal } from "@/components/organisms/workspace-form-modal"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { Switch } from "@/components/ui/switch"
import { DEFAULT_USER } from "@/constants/dashboard-nav"
import { useWorkspace } from "@/hooks/use-workspace"

export function NavUser({
  user = DEFAULT_USER,
  isDark = false,
  onToggleTheme,
}) {
  const { isMobile } = useSidebar()
  const navigate = useNavigate()
  const {
    activeWorkspace,
    isSubmitting,
    handleUpdateWorkspace,
    handleDeleteWorkspace,
  } = useWorkspace()

  const [isMonitoring, setIsMonitoring] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)

  const handleEditSubmit = async (payload) => {
    if (!activeWorkspace?.id) return
    try {
      await handleUpdateWorkspace(activeWorkspace.id, payload)
      setIsEditOpen(false)
    } catch {
      // error toast handled in WorkspaceProvider
    }
  }

  const handleConfirmDelete = async () => {
    if (!activeWorkspace?.id || isSubmitting) return
    try {
      await handleDeleteWorkspace(activeWorkspace.id)
      setIsDeleteDialogOpen(false)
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
                <SidebarMenuButton size="lg" className="aria-expanded:bg-muted" />
              }
            >
              <Avatar>
                <AvatarImage src={user.avatar} alt={user.name} />
                <AvatarFallback>PT</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
              </div>
              <MoreVerticalIcon className="ml-auto size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-fit min-w-56"
              side={isMobile ? "bottom" : "right"}
              align="end"
              sideOffset={4}
            >
              <DropdownMenuGroup>
                <DropdownMenuLabel className="p-0 font-normal">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                    <Avatar>
                      <AvatarImage src={user.avatar} alt={user.name} />
                      <AvatarFallback>PT</AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-medium">{user.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                    </div>
                  </div>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => navigate("/examples")}>
                  <ComponentIcon />
                  UI Component
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  disabled={!activeWorkspace}
                  onClick={() => setIsEditOpen(true)}
                >
                  <PencilIcon />
                  Ubah Ruang Kerja
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onToggleTheme?.()}>
                  {isDark ? <SunIcon /> : <MoonIcon />}
                  {isDark ? "Light Mode" : "Dark Mode"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="justify-between gap-3"
                  onClick={(e) => {
                    e.preventDefault()
                    setIsMonitoring((prev) => !prev)
                  }}
                >
                  <span className="flex items-center gap-2">
                    <ActivityIcon />
                    Status Pemantauan
                  </span>
                  <Switch
                    checked={isMonitoring}
                    onCheckedChange={setIsMonitoring}
                    onClick={(e) => e.stopPropagation()}
                    aria-label="Toggle Status Pemantauan"
                  />
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <Code2Icon />
                  Opsi Pengembang
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={!activeWorkspace}
                className="text-rose-500 hover:bg-rose-500/30 focus:bg-rose-500/30 focus:text-rose-500"
                onClick={() => setIsDeleteDialogOpen(true)}
              >
                <Trash2Icon />
                Hapus Ruang Kerja
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <WorkspaceFormModal
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        workspace={activeWorkspace}
        isSubmitting={isSubmitting}
        onSubmit={handleEditSubmit}
      />

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Hapus Ruang Kerja{activeWorkspace?.name ? ` "${activeWorkspace.name}"` : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini akan menghapus seluruh data pada ruang kerja saat ini dan tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={isSubmitting}
              className="bg-rose-500 text-white hover:bg-rose-600"
              onClick={handleConfirmDelete}
            >
              {isSubmitting ? "Menghapus..." : "Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
