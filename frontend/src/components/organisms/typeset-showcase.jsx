import { useMemo, useState } from 'react'
import { CatalogCardList } from '@/components/molecules/catalog-card-list'
import { PlusIcon, RotateCcwIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import {
  MOCK_TYPESET_BENCHMARK_ROWS,
  TYPESET_PRESETS,
} from '@/constants/mock-typeset-data'
import { useStreamingDemo } from '@/hooks/use-streaming-demo'
import { filterCatalogItems } from '@/utils/catalog-helpers'

function TypesetPlaygroundPreview() {
  const [activePresetId, setActivePresetId] = useState('docs')
  const activePreset =
    TYPESET_PRESETS.find((item) => item.preset_id === activePresetId) ??
    TYPESET_PRESETS[0]

  const [sizePx, setSizePx] = useState(activePreset.size_px)
  const [leadingNum, setLeadingNum] = useState(activePreset.leading_num)
  const [flowEm, setFlowEm] = useState(activePreset.flow_em)

  const handleSelectPreset = (preset) => {
    setActivePresetId(preset.preset_id)
    setSizePx(preset.size_px)
    setLeadingNum(preset.leading_num)
    setFlowEm(preset.flow_em)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {TYPESET_PRESETS.map((preset) => (
          <Button
            key={preset.preset_id}
            size="xs"
            variant={activePresetId === preset.preset_id ? 'default' : 'outline'}
            onClick={() => handleSelectPreset(preset)}
          >
            {preset.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-4 rounded-lg border bg-muted/25 p-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span>--typeset-size</span>
            <span className="font-mono">{sizePx}px</span>
          </div>
          <Slider
            value={[sizePx]}
            onValueChange={([val]) => setSizePx(val)}
            min={12}
            max={22}
            step={1}
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span>--typeset-leading</span>
            <span className="font-mono">{leadingNum}</span>
          </div>
          <Slider
            value={[leadingNum]}
            onValueChange={([val]) => setLeadingNum(val)}
            min={1.3}
            max={2.2}
            step={0.05}
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span>--typeset-flow</span>
            <span className="font-mono">{flowEm}em</span>
          </div>
          <Slider
            value={[flowEm]}
            onValueChange={([val]) => setFlowEm(val)}
            min={0.75}
            max={2.25}
            step={0.05}
          />
        </div>
      </div>

      <div
        className={`${activePreset.class_name} rounded-lg border bg-card p-5`}
        style={{
          '--typeset-size': `${sizePx}px`,
          '--typeset-leading': leadingNum,
          '--typeset-flow': `${flowEm}em`,
        }}
      >
        <h1>Panduan Tipografi RAG</h1>
        <p>
          <strong>shadcn/typeset</strong> menata elemen HTML dan markdown secara otomatis
          menggunakan token tema aplikasi, lengkap dengan{' '}
          <a href="#typeset-link">tautan semantik</a> dan inline <code>--typeset-flow</code>.
        </p>
        <h2>Daftar Elemen yang Didukung</h2>
        <ul>
          <li>Heading berjenjang (`h1` hingga `h6`)</li>
          <li>Paragraf, daftar berurut, dan blok kutipan</li>
          <li>Kode inline serta blok kode <code>&lt;pre&gt;</code></li>
        </ul>
        <blockquote>
          Rhythm tipografi ditentukan oleh tiga kontrol utama: size, leading, dan flow.
        </blockquote>
        <pre>{`const config = { top_k: 5, threshold: 0.78 }`}</pre>
      </div>
    </div>
  )
}

function TypesetStreamingPreview() {
  const {
    visibleBlocks,
    visibleCount,
    totalBlocks,
    hasMoreBlocks,
    handleAppendBlock,
    handleResetBlocks,
  } = useStreamingDemo()

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Badge variant="secondary">
          {visibleCount} / {totalBlocks} blok tampil
        </Badge>
        <div className="flex gap-1.5">
          <Button size="xs" variant="outline" onClick={handleResetBlocks}>
            <RotateCcwIcon className="size-3" />
            Reset
          </Button>
          <Button size="xs" disabled={!hasMoreBlocks} onClick={handleAppendBlock}>
            <PlusIcon className="size-3" />
            Tambah Blok
          </Button>
        </div>
      </div>

      <div className="typeset typeset-chat rounded-lg border bg-card p-4">
        {visibleBlocks.map((block) => {
          if (block.block_type === 'heading') {
            return <h3 key={block.block_id}>{block.text_body}</h3>
          }
          if (block.block_type === 'list') {
            return (
              <ul key={block.block_id}>
                {block.items_list.map((li) => (
                  <li key={li}>{li}</li>
                ))}
              </ul>
            )
          }
          if (block.block_type === 'quote') {
            return <blockquote key={block.block_id}>{block.text_body}</blockquote>
          }
          return <p key={block.block_id}>{block.text_body}</p>
        })}
      </div>
    </div>
  )
}

const TYPESET_ITEMS = [
  {
    id: 'typeset-playground',
    title: 'Presets & Rhythm Controls',
    category: 'Core System',
    description: 'Uji 6 preset bawaan serta slider --typeset-size, --typeset-leading, dan --typeset-flow.',
    full_width: true,
    render: () => <TypesetPlaygroundPreview />,
  },
  {
    id: 'typeset-scroll',
    title: 'Responsive Table (.typeset-scroll)',
    category: 'Table & Layout',
    description: 'Tabel lebar di dalam container markdown tetap rapi dengan scroll horizontal.',
    render: () => (
      <div className="typeset typeset-compact rounded-lg border bg-card p-4">
        <h4>Perbandingan Metode Retrieval</h4>
        <div className="typeset-scroll">
          <table className="min-w-[460px]">
            <thead>
              <tr>
                <th>Metode</th>
                <th>Top-K</th>
                <th>Recall</th>
                <th>Precision</th>
                <th>Latensi</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {MOCK_TYPESET_BENCHMARK_ROWS.map((row) => (
                <tr key={row.method_name}>
                  <td>{row.method_name}</td>
                  <td>{row.top_k}</td>
                  <td>{row.recall_pct}</td>
                  <td>{row.precision_pct}</td>
                  <td>{row.latency_ms}</td>
                  <td>{row.notes_text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    ),
  },
  {
    id: 'typeset-opt-out',
    title: 'Opt-Out (.not-typeset) & Override',
    category: 'Overrides',
    description: 'Komponen ber-class not-typeset tetap terlindungi, sementara utility Tailwind menang atas :where().',
    render: () => (
      <div className="typeset typeset-docs rounded-lg border bg-card p-4">
        <p>Paragraf ini mengikuti gaya standar `.typeset-docs`.</p>
        <p className="text-base font-semibold text-primary">
          Paragraf ini memakai override utility Tailwind tanpa `!important`.
        </p>
        <Card className="not-typeset mt-3">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Komponen UI (.not-typeset)</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Margin, heading, dan warna card di dalam subtree ini tidak tersentuh aturan Typeset.
          </CardContent>
        </Card>
      </div>
    ),
  },
  {
    id: 'typeset-streaming',
    title: 'Streaming Append Stability',
    category: 'Streaming',
    description: 'Penambahan blok baru memakai margin-block-start satu arah tanpa menggeser blok sebelumnya.',
    full_width: true,
    render: () => <TypesetStreamingPreview />,
  },
]

export function TypesetShowcase({ searchQuery = '' }) {
  const filteredItems = useMemo(
    () => filterCatalogItems(TYPESET_ITEMS, searchQuery),
    [searchQuery]
  )

  if (filteredItems.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
        Tidak ada modul Typeset yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
      </div>
    )
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <CatalogCardList items={TYPESET_ITEMS} searchQuery={searchQuery} />
    </div>
  )
}
