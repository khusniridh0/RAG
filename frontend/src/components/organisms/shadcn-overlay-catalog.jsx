import { toast as sonnerToast } from 'sonner'
import { CatalogCardList } from '@/components/molecules/catalog-card-list'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer'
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
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card'
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from '@/components/ui/menubar'
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '@/components/ui/navigation-menu'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { toast as baseToast } from '@/components/ui/toast'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

const SHADCN_OVERLAY_ITEMS = [
  {
    id: 'alert-dialog',
    title: 'Alert Dialog',
    category: 'Overlay & Menu',
    description: 'Dialog konfirmasi untuk aksi destruktif/penting.',
    render: () => (
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="destructive" size="sm">Hapus Index</Button>} />
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus vector index?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini hanya contoh preview mock dan tidak menghapus data nyata.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction>Lanjutkan</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ),
  },
  {
    id: 'command',
    title: 'Command',
    category: 'Overlay & Menu',
    description: 'Command palette untuk pencarian perintah cepat.',
    render: () => (
      <Command className="rounded-lg border">
        <CommandInput placeholder="Cari aksi..." />
        <CommandList>
          <CommandEmpty>Tidak ada hasil.</CommandEmpty>
          <CommandGroup heading="Aksi Cepat">
            <CommandItem>Unggah Dokumen Baru</CommandItem>
            <CommandItem>Jalankan Re-index</CommandItem>
            <CommandItem>Buka Log Retrieval</CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    ),
  },
  {
    id: 'context-menu',
    title: 'Context Menu',
    category: 'Overlay & Menu',
    description: 'Menu konteks yang muncul lewat klik kanan.',
    render: () => (
      <ContextMenu>
        <ContextMenuTrigger className="flex h-20 w-full items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
          Klik kanan di area ini
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Salin Chunk ID</ContextMenuItem>
          <ContextMenuItem>Lihat Metadata</ContextMenuItem>
          <ContextMenuItem variant="destructive">Hapus dari Konteks</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    ),
  },
  {
    id: 'dialog',
    title: 'Dialog',
    category: 'Overlay & Menu',
    description: 'Modal dialog interaktif.',
    render: () => (
      <Dialog>
        <DialogTrigger render={<Button size="sm" variant="outline">Buka Dialog</Button>} />
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Konfigurasi Retriever</DialogTitle>
            <DialogDescription>
              Atur parameter pencarian untuk pipeline RAG Anda.
            </DialogDescription>
          </DialogHeader>
          <div className="text-xs text-muted-foreground">
            Similarity threshold saat ini: 0.78 (mock).
          </div>
          <DialogFooter showCloseButton />
        </DialogContent>
      </Dialog>
    ),
  },
  {
    id: 'drawer',
    title: 'Drawer',
    category: 'Overlay & Menu',
    description: 'Panel geser responsif untuk detail atau aksi.',
    render: () => (
      <Drawer>
        <DrawerTrigger render={<Button size="sm" variant="outline">Buka Drawer</Button>} />
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Detail Sumber</DrawerTitle>
            <DrawerDescription>Chunk #14 dari arsitektur-rag-v2.pdf</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 text-xs text-muted-foreground">
            Potongan teks dokumen ditampilkan di dalam drawer.
          </div>
          <DrawerFooter>
            <DrawerClose render={<Button size="sm" variant="outline">Tutup</Button>} />
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    ),
  },
  {
    id: 'dropdown-menu',
    title: 'Dropdown Menu',
    category: 'Overlay & Menu',
    description: 'Menu daftar aksi dari tombol pemicu.',
    render: () => (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="sm" variant="outline">Menu Aksi</Button>} />
        <DropdownMenuContent>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Opsi Dokumen</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Re-chunk Dokumen</DropdownMenuItem>
            <DropdownMenuItem>Ekspor JSON</DropdownMenuItem>
            <DropdownMenuItem variant="destructive">Arsipkan</DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
  {
    id: 'hover-card',
    title: 'Hover Card',
    category: 'Overlay & Menu',
    description: 'Preview ringkas saat pointer diarahkan ke tautan.',
    render: () => (
      <HoverCard>
        <HoverCardTrigger
          render={
            <Button variant="link" size="sm" className="px-0">
              @arsitektur-rag-v2.pdf
            </Button>
          }
        />
        <HoverCardContent>
          <div className="space-y-1 text-xs">
            <div className="font-semibold">arsitektur-rag-v2.pdf</div>
            <p className="text-muted-foreground">
              142 chunk terindeks • Diperbarui 2026-12-10
            </p>
          </div>
        </HoverCardContent>
      </HoverCard>
    ),
  },
  {
    id: 'menubar',
    title: 'Menubar',
    category: 'Overlay & Menu',
    description: 'Menu bar bergaya aplikasi desktop.',
    render: () => (
      <Menubar>
        <MenubarMenu>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent>
            <MenubarItem>Dokumen Baru</MenubarItem>
            <MenubarSeparator />
            <MenubarItem>Ekspor Percakapan</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent>
            <MenubarItem>Tampilkan Trace</MenubarItem>
            <MenubarItem>Tampilkan Skor</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
    ),
  },
  {
    id: 'navigation-menu',
    title: 'Navigation Menu',
    category: 'Navigation',
    description: 'Navigasi dropdown multi-kolom.',
    render: () => (
      <NavigationMenu>
        <NavigationMenuList>
          <NavigationMenuItem>
            <NavigationMenuTrigger>Pipeline</NavigationMenuTrigger>
            <NavigationMenuContent>
              <div className="grid w-56 gap-1 p-2 text-xs">
                <NavigationMenuLink href="#ingest">Document Ingestion</NavigationMenuLink>
                <NavigationMenuLink href="#retrieve">Hybrid Retrieval</NavigationMenuLink>
              </div>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem>
            <NavigationMenuLink href="#eval" className="px-3 py-1.5 text-xs font-medium">
              Evaluasi
            </NavigationMenuLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
    ),
  },
  {
    id: 'popover',
    title: 'Popover',
    category: 'Overlay & Menu',
    description: 'Kontainer melayang untuk pengaturan cepat.',
    render: () => (
      <Popover>
        <PopoverTrigger render={<Button size="sm" variant="outline">Filter Top-K</Button>} />
        <PopoverContent className="w-56 text-xs">
          <div className="font-medium">Parameter Retrieval</div>
          <p className="text-muted-foreground">
            Mengatur jumlah potongan dokumen yang dikirim ke konteks LLM.
          </p>
        </PopoverContent>
      </Popover>
    ),
  },
  {
    id: 'sheet',
    title: 'Sheet',
    category: 'Overlay & Menu',
    description: 'Panel samping overlay untuk detail atau form.',
    render: () => (
      <Sheet>
        <SheetTrigger render={<Button size="sm" variant="outline">Buka Sheet</Button>} />
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Inspector Dokumen</SheetTitle>
            <SheetDescription>
              Ringkasan metadata dan status chunking.
            </SheetDescription>
          </SheetHeader>
          <div className="p-4 text-xs text-muted-foreground">
            Chunk aktif: 142 • Dimensi embedding: 1536
          </div>
        </SheetContent>
      </Sheet>
    ),
  },
  {
    id: 'sonner',
    title: 'Sonner',
    category: 'Feedback',
    description: 'Notifikasi toast ringan via Sonner.',
    render: () => (
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          sonnerToast.success('Sinkronisasi berhasil', {
            description: '4 dokumen mock siap dicari.',
          })
        }
      >
        Tampilkan Sonner Toast
      </Button>
    ),
  },
  {
    id: 'toast',
    title: 'Toast',
    category: 'Feedback',
    description: 'Notifikasi toast bawaan Base UI ToastManager.',
    render: () => (
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          baseToast.add({
            title: 'Query selesai',
            description: 'Ditemukan 3 referensi dokumen relevan.',
            type: 'success',
          })
        }
      >
        Tampilkan Base UI Toast
      </Button>
    ),
  },
  {
    id: 'tooltip',
    title: 'Tooltip',
    category: 'Overlay & Menu',
    description: 'Label bantuan singkat saat hover atau fokus.',
    render: () => (
      <Tooltip>
        <TooltipTrigger render={<Button size="sm" variant="outline">Hover saya</Button>} />
        <TooltipContent>Menampilkan skor relevansi cosine similarity</TooltipContent>
      </Tooltip>
    ),
  },
]

export function ShadcnOverlayCatalog({ searchQuery, selectedCategory }) {
  return (
    <CatalogCardList
      items={SHADCN_OVERLAY_ITEMS}
      searchQuery={searchQuery}
      selectedCategory={selectedCategory}
    />
  )
}
