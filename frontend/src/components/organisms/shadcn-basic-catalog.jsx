import { useState } from 'react'
import { CatalogCardList } from '@/components/molecules/catalog-card-list'
import {
  AlertCircleIcon,
  BoldIcon,
  ChevronDownIcon,
  FolderOpenIcon,
  ItalicIcon,
  PlusIcon,
  SparklesIcon,
  TerminalIcon,
} from 'lucide-react'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { AspectRatio } from '@/components/ui/aspect-ratio'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'

function CollapsiblePreview() {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="w-full space-y-2">
      <div className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
        <span className="font-medium">3 sumber dokumen ditemukan</span>
        <CollapsibleTrigger
          render={
            <Button variant="ghost" size="icon-xs" aria-label="Toggle detail">
              <ChevronDownIcon className="size-3.5" />
            </Button>
          }
        />
      </div>
      <CollapsibleContent className="space-y-1.5 rounded-md border bg-muted/30 p-2.5 text-xs text-muted-foreground">
        <div>arsitektur-rag-v2.pdf (skor 0.94)</div>
        <div>panduan-embedding.md (skor 0.89)</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

const SHADCN_BASIC_ITEMS = [
  {
    id: 'accordion',
    title: 'Accordion',
    category: 'Layout & Display',
    description: 'Panel lipat interaktif untuk FAQ atau ringkasan metadata.',
    render: () => (
      <Accordion defaultValue={['item-1']} className="w-full">
        <AccordionItem value="item-1">
          <AccordionTrigger>Apa itu Hybrid RAG?</AccordionTrigger>
          <AccordionContent>
            Menggabungkan pencarian vektor semantik dan BM25 untuk hasil lebih akurat.
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="item-2">
          <AccordionTrigger>Ukuran chunk optimal?</AccordionTrigger>
          <AccordionContent>
            Umumnya 400–800 token dengan overlap 10–15%.
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    ),
  },
  {
    id: 'alert',
    title: 'Alert',
    category: 'Feedback',
    description: 'Callout status informasi maupun peringatan.',
    render: () => (
      <div className="space-y-2">
        <Alert>
          <TerminalIcon className="size-4" />
          <AlertTitle>Index siap digunakan</AlertTitle>
          <AlertDescription>615 chunk berhasil dimuat ke vector store.</AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <AlertCircleIcon className="size-4" />
          <AlertTitle>Mock mode aktif</AlertTitle>
          <AlertDescription>Koneksi backend belum dihubungkan.</AlertDescription>
        </Alert>
      </div>
    ),
  },
  {
    id: 'aspect-ratio',
    title: 'Aspect Ratio',
    category: 'Layout & Display',
    description: 'Menjaga proporsi media tetap konsisten (16:9).',
    render: () => (
      <AspectRatio
        ratio={16 / 9}
        className="flex items-center justify-center rounded-md border bg-muted/50 text-xs font-medium text-muted-foreground"
      >
        16 : 9 Preview Container
      </AspectRatio>
    ),
  },
  {
    id: 'avatar',
    title: 'Avatar',
    category: 'Layout & Display',
    description: 'Identitas visual pengguna dan asisten AI.',
    render: () => (
      <div className="flex items-center gap-3">
        <Avatar>
          <AvatarImage src="" alt="User" />
          <AvatarFallback>PK</AvatarFallback>
        </Avatar>
        <Avatar>
          <AvatarFallback className="bg-primary text-primary-foreground">AI</AvatarFallback>
        </Avatar>
        <Avatar>
          <AvatarFallback>RG</AvatarFallback>
        </Avatar>
      </div>
    ),
  },
  {
    id: 'badge',
    title: 'Badge',
    category: 'Layout & Display',
    description: 'Label status dalam berbagai varian warna.',
    render: () => (
      <div className="flex flex-wrap gap-2">
        <Badge>Default</Badge>
        <Badge variant="secondary">Secondary</Badge>
        <Badge variant="outline">Outline</Badge>
        <Badge variant="destructive">Destructive</Badge>
      </div>
    ),
  },
  {
    id: 'breadcrumb',
    title: 'Breadcrumb',
    category: 'Navigation',
    description: 'Jalur hierarki halaman saat ini.',
    render: () => (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="#home">Workspace</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="#kb">Knowledge Base</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Dokumen RAG</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    ),
  },
  {
    id: 'button',
    title: 'Button',
    category: 'Actions',
    description: 'Tombol aksi dengan varian dan ukuran standar.',
    render: () => (
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm">Primary</Button>
        <Button size="sm" variant="secondary">Secondary</Button>
        <Button size="sm" variant="outline">Outline</Button>
        <Button size="sm" variant="ghost">Ghost</Button>
        <Button size="sm" variant="destructive">Destructive</Button>
        <Button size="icon-sm" variant="outline" aria-label="Tambah">
          <PlusIcon className="size-4" />
        </Button>
      </div>
    ),
  },
  {
    id: 'button-group',
    title: 'Button Group',
    category: 'Actions',
    description: 'Mengelompokkan tombol terkait secara rapi.',
    render: () => (
      <ButtonGroup>
        <Button variant="outline" size="sm">
          <BoldIcon className="size-3.5" />
          Tebal
        </Button>
        <Button variant="outline" size="sm">
          <ItalicIcon className="size-3.5" />
          Miring
        </Button>
        <Button variant="outline" size="sm">Kutip</Button>
      </ButtonGroup>
    ),
  },
  {
    id: 'card',
    title: 'Card',
    category: 'Layout & Display',
    description: 'Kontainer konten dengan header, body, dan footer.',
    render: () => (
      <Card size="sm">
        <CardHeader>
          <CardTitle>Ringkasan Koleksi</CardTitle>
          <CardDescription>4 dokumen siap untuk pencarian.</CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Embedding aktif: text-embedding-3-small
        </CardContent>
        <CardFooter className="justify-end">
          <Button size="xs" variant="outline">Detail</Button>
        </CardFooter>
      </Card>
    ),
  },
  {
    id: 'collapsible',
    title: 'Collapsible',
    category: 'Layout & Display',
    description: 'Buka-tutup panel detail secara lokal.',
    render: () => <CollapsiblePreview />,
  },
  {
    id: 'empty',
    title: 'Empty',
    category: 'Feedback',
    description: 'Tampilan empty state saat belum ada data.',
    render: () => (
      <Empty className="border py-6">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderOpenIcon className="size-4" />
          </EmptyMedia>
          <EmptyTitle>Belum ada dokumen</EmptyTitle>
          <EmptyDescription>Unggah PDF atau Markdown untuk memulai.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button size="xs">Unggah Dokumen</Button>
        </EmptyContent>
      </Empty>
    ),
  },
  {
    id: 'item',
    title: 'Item',
    category: 'Layout & Display',
    description: 'Baris daftar fleksibel dengan media, judul, dan aksi.',
    render: () => (
      <Item variant="outline" size="sm">
        <ItemMedia variant="icon">
          <SparklesIcon className="size-4" />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>Vector Index #12</ItemTitle>
          <ItemDescription>Diperbarui 5 menit lalu</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button size="xs" variant="ghost">Buka</Button>
        </ItemActions>
      </Item>
    ),
  },
  {
    id: 'kbd',
    title: 'Kbd',
    category: 'Layout & Display',
    description: 'Penanda shortcut keyboard.',
    render: () => (
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span>Pencarian cepat:</span>
        <KbdGroup>
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
        <span>Kirim pesan:</span>
        <Kbd>Enter</Kbd>
      </div>
    ),
  },
  {
    id: 'separator',
    title: 'Separator',
    category: 'Layout & Display',
    description: 'Pemisah visual horizontal dan vertikal.',
    render: () => (
      <div className="space-y-3 text-xs">
        <div>Bagian Atas</div>
        <Separator />
        <div className="flex h-5 items-center gap-3">
          <span>Docs</span>
          <Separator orientation="vertical" />
          <span>API</span>
          <Separator orientation="vertical" />
          <span>Logs</span>
        </div>
      </div>
    ),
  },
  {
    id: 'skeleton',
    title: 'Skeleton',
    category: 'Feedback',
    description: 'Placeholder loading saat mengambil data.',
    render: () => (
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
    ),
  },
  {
    id: 'spinner',
    title: 'Spinner',
    category: 'Feedback',
    description: 'Indikator proses sedang berjalan.',
    render: () => (
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <Spinner className="size-4" />
        <span>Memproses embedding dokumen...</span>
      </div>
    ),
  },
  {
    id: 'typography',
    title: 'Typography',
    category: 'Layout & Display',
    description: 'Hirarki tipografi heading, paragraf, kutipan, dan inline code.',
    render: () => (
      <div className="space-y-1.5">
        <h3 className="font-heading text-base font-semibold tracking-tight">
          Arsitektur Retrieval
        </h3>
        <p className="text-xs text-muted-foreground">
          Gunakan <code className="rounded bg-muted px-1 py-0.5 text-[11px]">top_k = 5</code> untuk keseimbangan presisi dan konteks.
        </p>
        <blockquote className="border-l-2 pl-2.5 text-xs italic text-muted-foreground">
          “Kualitas retrieval menentukan kualitas jawaban.”
        </blockquote>
      </div>
    ),
  },
]

export function ShadcnBasicCatalog({ searchQuery, selectedCategory }) {
  return (
    <CatalogCardList
      items={SHADCN_BASIC_ITEMS}
      searchQuery={searchQuery}
      selectedCategory={selectedCategory}
    />
  )
}
