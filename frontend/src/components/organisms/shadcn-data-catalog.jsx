import { useState } from 'react'
import { CatalogCardList } from '@/components/molecules/catalog-card-list'
import { flexRender } from '@tanstack/react-table'
import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable,
} from '@tanstack/react-table/legacy'
import {
  ArrowUpDownIcon,
  CalendarIcon,
  DatabaseIcon,
  FileTextIcon,
  HomeIcon,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import { DirectionProvider, useDirection } from '@/components/ui/direction'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Progress } from '@/components/ui/progress'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from '@/components/ui/sidebar'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  MOCK_CAROUSEL_SLIDES,
  MOCK_CHART_CONFIG,
  MOCK_CHART_DATA,
  MOCK_DOCUMENTS,
} from '@/constants/mock-shadcn-data'

const DATA_TABLE_COLUMNS = [
  {
    accessorKey: 'file_name',
    header: ({ column }) => (
      <Button
        variant="ghost"
        size="xs"
        onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
      >
        Dokumen
        <ArrowUpDownIcon className="size-3" />
      </Button>
    ),
  },
  {
    accessorKey: 'chunk_count',
    header: 'Chunk',
  },
  {
    accessorKey: 'status_label',
    header: 'Status',
    cell: ({ row }) => (
      <Badge variant={row.original.status_label === 'Indexed' ? 'secondary' : 'outline'}>
        {row.original.status_label}
      </Badge>
    ),
  },
]

function CalendarPreview() {
  const [selectedDate, setSelectedDate] = useState(new Date(2026, 11, 12))

  return (
    <div className="flex justify-center">
      <Calendar
        mode="single"
        selected={selectedDate}
        onSelect={setSelectedDate}
        className="rounded-md border"
      />
    </div>
  )
}

function DatePickerPreview() {
  const [pickedDate, setPickedDate] = useState(new Date(2026, 11, 12))

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="outline" size="sm" className="w-full justify-start gap-2">
            <CalendarIcon className="size-3.5" />
            <span>
              {pickedDate ? pickedDate.toLocaleDateString('id-ID') : 'Pilih tanggal'}
            </span>
          </Button>
        }
      />
      <PopoverContent className="w-auto p-0">
        <Calendar mode="single" selected={pickedDate} onSelect={setPickedDate} />
      </PopoverContent>
    </Popover>
  )
}

function DataTablePreview() {
  const [sorting, setSorting] = useState([])
  const table = useLegacyTable({
    data: MOCK_DOCUMENTS,
    columns: DATA_TABLE_COLUMNS,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <TableHead key={header.id}>
                {header.isPlaceholder
                  ? null
                  : flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getVisibleCells().map((cell) => (
              <TableCell key={cell.id}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function DirectionStatusBox() {
  const direction = useDirection()
  return (
    <div dir={direction} className="rounded-md border bg-muted/30 p-3 text-xs">
      Arah teks aktif: <strong>{direction.toUpperCase()}</strong>
    </div>
  )
}

function DirectionPreview() {
  const [dirMode, setDirMode] = useState('ltr')

  return (
    <DirectionProvider direction={dirMode}>
      <div className="space-y-2">
        <div className="flex gap-2">
          <Button
            size="xs"
            variant={dirMode === 'ltr' ? 'default' : 'outline'}
            onClick={() => setDirMode('ltr')}
          >
            LTR
          </Button>
          <Button
            size="xs"
            variant={dirMode === 'rtl' ? 'default' : 'outline'}
            onClick={() => setDirMode('rtl')}
          >
            RTL
          </Button>
        </div>
        <DirectionStatusBox />
      </div>
    </DirectionProvider>
  )
}

const SHADCN_DATA_ITEMS = [
  {
    id: 'calendar',
    title: 'Calendar',
    category: 'Data & Navigation',
    description: 'Kalender interaktif untuk memilih tanggal.',
    render: () => <CalendarPreview />,
  },
  {
    id: 'carousel',
    title: 'Carousel',
    category: 'Data & Navigation',
    description: 'Slider horizontal tahapan pipeline RAG.',
    render: () => (
      <div className="px-10">
        <Carousel className="w-full">
          <CarouselContent>
            {MOCK_CAROUSEL_SLIDES.map((slide) => (
              <CarouselItem key={slide.slide_id}>
                <div className="rounded-lg border bg-muted/30 p-4">
                  <div className="text-xs font-semibold">{slide.title}</div>
                  <p className="mt-1 text-xs text-muted-foreground">{slide.summary}</p>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious />
          <CarouselNext />
        </Carousel>
      </div>
    ),
  },
  {
    id: 'chart',
    title: 'Chart',
    category: 'Data & Navigation',
    description: 'Grafik batang Recharts dengan token warna tema.',
    render: () => (
      <ChartContainer config={MOCK_CHART_CONFIG} className="h-44 w-full">
        <BarChart data={MOCK_CHART_DATA}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="bulan" tickLine={false} axisLine={false} tickMargin={8} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar dataKey="query_count" fill="var(--color-query_count)" radius={4} />
          <Bar dataKey="indexed_docs" fill="var(--color-indexed_docs)" radius={4} />
        </BarChart>
      </ChartContainer>
    ),
  },
  {
    id: 'data-table',
    title: 'Data Table',
    category: 'Data & Navigation',
    description: 'Tabel interaktif dengan sorting menggunakan TanStack Table.',
    render: () => <DataTablePreview />,
  },
  {
    id: 'date-picker',
    title: 'Date Picker',
    category: 'Form & Input',
    description: 'Komposisi Popover + Calendar untuk memilih tanggal.',
    render: () => <DatePickerPreview />,
  },
  {
    id: 'direction',
    title: 'Direction',
    category: 'Layout & Display',
    description: 'Provider pengatur arah teks LTR dan RTL.',
    render: () => <DirectionPreview />,
  },
  {
    id: 'pagination',
    title: 'Pagination',
    category: 'Navigation',
    description: 'Navigasi halaman untuk daftar dokumen atau log.',
    render: () => (
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious href="#prev" />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#1">1</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#2" isActive>2</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
          <PaginationItem>
            <PaginationNext href="#next" />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    ),
  },
  {
    id: 'progress',
    title: 'Progress',
    category: 'Feedback',
    description: 'Indikator persentase progres indexing dokumen.',
    render: () => (
      <div className="space-y-2">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Indexing knowledge base</span>
          <span>68%</span>
        </div>
        <Progress value={68} />
      </div>
    ),
  },
  {
    id: 'resizable',
    title: 'Resizable',
    category: 'Layout & Display',
    description: 'Panel terpisah yang ukurannya dapat digeser.',
    render: () => (
      <ResizablePanelGroup
        orientation="horizontal"
        className="h-28 rounded-lg border"
      >
        <ResizablePanel defaultSize={40} className="flex items-center justify-center p-2 text-xs">
          Sumber Dokumen
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={60} className="flex items-center justify-center p-2 text-xs text-muted-foreground">
          Area Chat RAG
        </ResizablePanel>
      </ResizablePanelGroup>
    ),
  },
  {
    id: 'scroll-area',
    title: 'Scroll Area',
    category: 'Layout & Display',
    description: 'Kontainer gulir kustom untuk daftar panjang.',
    render: () => (
      <ScrollArea className="h-28 w-full rounded-md border p-2.5">
        <div className="space-y-1.5 text-xs">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="rounded bg-muted/40 px-2 py-1">
              Chunk #{idx + 1} — Relevansi {(0.96 - idx * 0.03).toFixed(2)}
            </div>
          ))}
        </div>
      </ScrollArea>
    ),
  },
  {
    id: 'sidebar',
    title: 'Sidebar',
    category: 'Navigation',
    description: 'Navigasi samping komposabel (preview mini terkurung).',
    render: () => (
      <div className="h-44 overflow-hidden rounded-lg border">
        <SidebarProvider defaultOpen className="min-h-0 h-full">
          <Sidebar collapsible="none" className="w-44 border-r">
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupLabel>Workspace</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton isActive>
                        <HomeIcon className="size-3.5" />
                        <span>Chat RAG</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton>
                        <FileTextIcon className="size-3.5" />
                        <span>Dokumen</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton>
                        <DatabaseIcon className="size-3.5" />
                        <span>Vector DB</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </SidebarContent>
          </Sidebar>
          <div className="flex flex-1 items-center justify-center p-3 text-xs text-muted-foreground">
            Area Konten Utama
          </div>
        </SidebarProvider>
      </div>
    ),
  },
  {
    id: 'table',
    title: 'Table',
    category: 'Data & Navigation',
    description: 'Tabel statis terstruktur untuk ringkasan dataset.',
    render: () => (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>ID</TableHead>
            <TableHead>Nama File</TableHead>
            <TableHead className="text-right">Chunk</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {MOCK_DOCUMENTS.slice(0, 3).map((doc) => (
            <TableRow key={doc.doc_id}>
              <TableCell className="font-mono text-xs">{doc.doc_id}</TableCell>
              <TableCell>{doc.file_name}</TableCell>
              <TableCell className="text-right">{doc.chunk_count}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    ),
  },
  {
    id: 'tabs',
    title: 'Tabs',
    category: 'Navigation',
    description: 'Panel berlapis yang tampil satu per satu.',
    render: () => (
      <Tabs defaultValue="ringkasan" className="w-full">
        <TabsList>
          <TabsTrigger value="ringkasan">Ringkasan</TabsTrigger>
          <TabsTrigger value="sitasi">Sitasi</TabsTrigger>
          <TabsTrigger value="metrik">Metrik</TabsTrigger>
        </TabsList>
        <TabsContent value="ringkasan" className="mt-2 text-xs text-muted-foreground">
          Ringkasan jawaban hasil retrieval dari 4 dokumen.
        </TabsContent>
        <TabsContent value="sitasi" className="mt-2 text-xs text-muted-foreground">
          3 sumber primer ditemukan dengan skor di atas 0.85.
        </TabsContent>
        <TabsContent value="metrik" className="mt-2 text-xs text-muted-foreground">
          Latensi retrieval 140ms (data mock).
        </TabsContent>
      </Tabs>
    ),
  },
]

export function ShadcnDataCatalog({ searchQuery, selectedCategory }) {
  return (
    <CatalogCardList
      items={SHADCN_DATA_ITEMS}
      searchQuery={searchQuery}
      selectedCategory={selectedCategory}
    />
  )
}
