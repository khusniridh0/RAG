import { useState } from 'react'
import { CatalogCardList } from '@/components/molecules/catalog-card-list'
import {
  BotIcon,
  BrainIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  Loader2Icon,
  ShieldAlertIcon,
  WrenchIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'
import { MOCK_AI_PLAN_STEPS } from '@/constants/mock-ai-elements-data'

function ConfirmationPreview() {
  const [decision, setDecision] = useState('pending')

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center gap-2 text-xs font-medium">
        <ShieldAlertIcon className="size-4 text-primary" />
        <span>Izinkan menjalankan tool `reindex_vector_db`?</span>
      </div>
      <p className="text-xs text-muted-foreground">
        Target koleksi: `knowledge_base_prod` (615 chunks)
      </p>
      <div className="flex items-center justify-between pt-1">
        <Badge variant="outline" className="text-[10px]">
          Status: {decision}
        </Badge>
        <div className="flex gap-1.5">
          <Button size="xs" variant="outline" onClick={() => setDecision('ditolak')}>
            Tolak
          </Button>
          <Button size="xs" onClick={() => setDecision('disetujui')}>
            Setujui
          </Button>
        </div>
      </div>
    </div>
  )
}

const AI_AGENT_ITEMS = [
  {
    id: 'ai-chain-of-thought',
    title: 'Chain of Thought',
    category: 'Penalaran & Agen',
    description: 'Ringkasan yang dapat dibuka menjadi langkah-langkah agen.',
    render: () => (
      <Trace>
        <TraceCollapsible defaultOpen>
          <TraceCollapsibleTrigger>
            <TraceLine status="done">
              <TraceIcon><BrainIcon /></TraceIcon>
              <TraceTitle>Berpikir 3 langkah</TraceTitle>
              <TraceDescription>1.2s</TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="space-y-1 pl-5 pt-1 text-xs text-muted-foreground">
            <div>1. Identifikasi niat pertanyaan pengguna</div>
            <div>2. Ambil 4 dokumen paling relevan dari vector store</div>
            <div>3. Validasi konsistensi sitasi sebelum menjawab</div>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    ),
  },
  {
    id: 'ai-reasoning',
    title: 'Reasoning',
    category: 'Penalaran & Agen',
    description: 'Proses berpikir agen saat sedang melakukan streaming.',
    render: () => (
      <Trace>
        <TraceCollapsible defaultOpen>
          <TraceCollapsibleTrigger>
            <TraceLine status="running">
              <TraceIcon><Loader2Icon className="animate-spin" /></TraceIcon>
              <TraceTitle>Mengevaluasi relevansi konteks...</TraceTitle>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="pl-5 pt-1 text-xs text-muted-foreground">
            Membandingkan bagian Bab 3 dengan pertanyaan ukuran chunk optimal.
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    ),
  },
  {
    id: 'ai-plan',
    title: 'Plan',
    category: 'Penalaran & Agen',
    description: 'Daftar langkah rencana agen dan progres pencapaiannya.',
    render: () => (
      <div className="space-y-2.5 rounded-lg border p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium">Rencana Eksekusi RAG</span>
          <span className="text-muted-foreground">2 / 4 selesai</span>
        </div>
        <Progress value={50} />
        <div className="space-y-1 text-xs">
          {MOCK_AI_PLAN_STEPS.map((step) => (
            <div key={step.step_id} className="flex items-center gap-2 text-muted-foreground">
              {step.status_code === 'done' ? (
                <CheckCircle2Icon className="size-3.5 text-primary" />
              ) : (
                <CircleDashedIcon className="size-3.5" />
              )}
              <span className={step.status_code === 'done' ? 'line-through' : ''}>
                {step.title_text}
              </span>
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: 'ai-queue',
    title: 'Queue',
    category: 'Penalaran & Agen',
    description: 'Antrean tugas agen terbagi menjadi tersisa dan selesai.',
    render: () => (
      <div className="space-y-2 text-xs">
        <div>
          <div className="mb-1 font-medium text-muted-foreground">Tersisa (2)</div>
          <div className="space-y-1 rounded-md border p-2">
            <div>• Sinkronkan dokumen kebijakan baru</div>
            <div>• Hitung ulang metrik recall@5</div>
          </div>
        </div>
        <div>
          <div className="mb-1 font-medium text-muted-foreground">Selesai (1)</div>
          <div className="rounded-md border bg-muted/30 p-2 text-muted-foreground line-through">
            • Bersihkan cache embedding lama
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'ai-task',
    title: 'Task',
    category: 'Penalaran & Agen',
    description: 'Langkah-langkah yang sedang dijalankan agen secara real-time.',
    render: () => (
      <Trace>
        <TraceLine status="done">
          <TraceIcon><CheckCircle2Icon /></TraceIcon>
          <TraceTitle>Memuat 4 dokumen referensi</TraceTitle>
          <TraceDescription>45ms</TraceDescription>
        </TraceLine>
        <TraceLine status="running">
          <TraceIcon><Loader2Icon className="animate-spin" /></TraceIcon>
          <TraceTitle>Menjalankan cross-encoder rerank</TraceTitle>
        </TraceLine>
        <TraceLine status="pending">
          <TraceIcon><CircleDashedIcon /></TraceIcon>
          <TraceTitle>Menyusun ringkasan jawaban</TraceTitle>
        </TraceLine>
      </Trace>
    ),
  },
  {
    id: 'ai-tool',
    title: 'Tool',
    category: 'Penalaran & Agen',
    description: 'Pemanggilan tool oleh agen dari input hingga output.',
    render: () => (
      <Trace>
        <TraceCollapsible defaultOpen>
          <TraceCollapsibleTrigger>
            <TraceLine status="done">
              <TraceIcon><WrenchIcon /></TraceIcon>
              <TraceTitle>vector_search(&ldquo;hybrid retrieval&rdquo;)</TraceTitle>
              <TraceDescription>84ms</TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="mt-1 space-y-1 rounded-md border bg-muted/30 p-2 font-mono text-[11px]">
            <div>input: &#123; top_k: 4, threshold: 0.75 &#125;</div>
            <div>output: 4 chunks matched (max_score: 0.94)</div>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    ),
  },
  {
    id: 'ai-subagent',
    title: 'Subagent',
    category: 'Penalaran & Agen',
    description: 'Eksekusi sub-agen beserta tool call dan hasilnya.',
    render: () => (
      <div className="space-y-2 rounded-lg border p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-medium">
            <BotIcon className="size-3.5 text-primary" />
            <span>Citation Verifier Agent</span>
          </div>
          <Badge variant="secondary" className="text-[10px]">Selesai</Badge>
        </div>
        <Trace>
          <TraceLine status="done">
            <TraceIcon><CheckCircle2Icon /></TraceIcon>
            <TraceTitle>2 dari 2 klaim terverifikasi di sumber</TraceTitle>
          </TraceLine>
        </Trace>
      </div>
    ),
  },
  {
    id: 'ai-confirmation',
    title: 'Confirmation',
    category: 'Penalaran & Agen',
    description: 'Prompt persetujuan sebelum agen menjalankan tool berisiko.',
    render: () => <ConfirmationPreview />,
  },
]

export function AiElementsAgentCatalog({ searchQuery, selectedCategory }) {
  return (
    <CatalogCardList
      items={AI_AGENT_ITEMS}
      searchQuery={searchQuery}
      selectedCategory={selectedCategory}
    />
  )
}
