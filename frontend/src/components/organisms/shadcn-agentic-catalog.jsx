import { useState } from 'react'
import { CatalogCardList } from '@/components/molecules/catalog-card-list'
import {
  CheckCircle2Icon,
  FileTextIcon,
  SearchIcon,
  SparklesIcon,
} from 'lucide-react'
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from '@/components/ui/attachment'
import {
  Bubble,
  BubbleContent,
  BubbleGroup,
} from '@/components/ui/bubble'
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from '@/components/ui/code-block'
import { Marker, MarkerContent, MarkerIcon } from '@/components/ui/marker'
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from '@/components/ui/message'
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller'
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireItem,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from '@/components/ui/questionnaire'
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
import { MOCK_CODE_SAMPLE } from '@/constants/mock-shadcn-data'

function QuestionnairePreview() {
  const [submittedNote, setSubmittedNote] = useState('')

  return (
    <div className="space-y-2">
      <Questionnaire
        onSubmit={(values) =>
          setSubmittedNote(`Pilihan terkirim: ${JSON.stringify(values)}`)
        }
      >
        <QuestionnaireItem name="mode_retrieval">
          <QuestionnaireTitle>Pilih strategi retrieval default</QuestionnaireTitle>
          <QuestionnaireDescription>
            Menentukan cara sistem mencari konteks dari dokumen.
          </QuestionnaireDescription>
          <QuestionnaireChoices>
            <QuestionnaireChoice value="hybrid" label="Hybrid (Vector + BM25)" />
            <QuestionnaireChoice value="semantic" label="Semantic Vector Only" />
          </QuestionnaireChoices>
        </QuestionnaireItem>
        <QuestionnaireActions>
          <QuestionnaireSubmit size="xs">Simpan</QuestionnaireSubmit>
        </QuestionnaireActions>
      </Questionnaire>
      {submittedNote ? (
        <p className="text-[11px] text-muted-foreground">{submittedNote}</p>
      ) : null}
    </div>
  )
}

const SHADCN_AGENTIC_ITEMS = [
  {
    id: 'attachment',
    title: 'Attachment',
    category: 'Chat & Agentic',
    description: 'Kartu lampiran file dengan status dan metadata.',
    render: () => (
      <div className="flex flex-wrap gap-2">
        <Attachment state="done">
          <AttachmentMedia>
            <FileTextIcon />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>arsitektur-rag-v2.pdf</AttachmentTitle>
            <AttachmentDescription>1.4 MB • 142 chunks</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
      </div>
    ),
  },
  {
    id: 'bubble',
    title: 'Bubble',
    category: 'Chat & Agentic',
    description: 'Gelembung percakapan dengan varian dan perataan.',
    render: () => (
      <BubbleGroup>
        <Bubble align="end" variant="default">
          <BubbleContent>Ringkas arsitektur RAG kita.</BubbleContent>
        </Bubble>
        <Bubble align="start" variant="muted">
          <BubbleContent>
            Pipeline memakai ingestion, chunking 500 token, dan hybrid retrieval.
          </BubbleContent>
        </Bubble>
      </BubbleGroup>
    ),
  },
  {
    id: 'code-block',
    title: 'Code Block',
    category: 'Chat & Agentic',
    description: 'Blok kode dengan header, syntax highlight, dan tombol salin.',
    render: () => (
      <CodeBlock size="sm">
        <CodeBlockHeader>
          <CodeBlockTitle>query-rag.js</CodeBlockTitle>
          <CodeBlockActions>
            <CodeBlockCopyButton value={MOCK_CODE_SAMPLE} />
          </CodeBlockActions>
        </CodeBlockHeader>
        <CodeBlockContent language="javascript" code={MOCK_CODE_SAMPLE} />
      </CodeBlock>
    ),
  },
  {
    id: 'marker',
    title: 'Marker',
    category: 'Chat & Agentic',
    description: 'Penanda status inline atau pemisah berlabel di chat.',
    render: () => (
      <div className="space-y-3">
        <Marker variant="separator">
          <MarkerContent>Sesi RAG Hari Ini</MarkerContent>
        </Marker>
        <Marker variant="border">
          <MarkerIcon>
            <SparklesIcon />
          </MarkerIcon>
          <MarkerContent>Konteks diperbarui dari 4 dokumen.</MarkerContent>
        </Marker>
      </div>
    ),
  },
  {
    id: 'message',
    title: 'Message',
    category: 'Chat & Agentic',
    description: 'Struktur turn pesan lengkap dengan avatar, header, dan footer.',
    render: () => (
      <MessageGroup>
        <Message align="start">
          <MessageAvatar className="size-7 text-[10px] font-semibold">AI</MessageAvatar>
          <MessageContent>
            <MessageHeader>Asisten RAG</MessageHeader>
            <Bubble variant="muted">
              <BubbleContent>
                Berdasarkan panduan-embedding.md, ukuran chunk ideal adalah 512 token.
              </BubbleContent>
            </Bubble>
            <MessageFooter>2 sumber dikutip</MessageFooter>
          </MessageContent>
        </Message>
      </MessageGroup>
    ),
  },
  {
    id: 'message-scroller',
    title: 'Message Scroller',
    category: 'Chat & Agentic',
    description: 'Kontainer scroll percakapan dengan tombol lompat ke bawah.',
    render: () => (
      <div className="h-40 rounded-lg border p-2">
        <MessageScrollerProvider>
          <MessageScroller>
            <MessageScrollerViewport>
              <MessageScrollerContent className="gap-2">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <MessageScrollerItem key={idx}>
                    <div className="rounded-md bg-muted/50 px-2.5 py-1.5 text-xs">
                      Pesan simulasi #{idx + 1} dalam thread RAG.
                    </div>
                  </MessageScrollerItem>
                ))}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
      </div>
    ),
  },
  {
    id: 'questionnaire',
    title: 'Questionnaire',
    category: 'Chat & Agentic',
    description: 'Pertanyaan interaktif pilihan tunggal/ganda dari agen.',
    render: () => <QuestionnairePreview />,
  },
  {
    id: 'trace',
    title: 'Trace',
    category: 'Chat & Agentic',
    description: 'Langkah penalaran dan pemanggilan tool yang dapat dibuka-tutup.',
    render: () => (
      <Trace>
        <TraceCollapsible defaultOpen>
          <TraceCollapsibleTrigger>
            <TraceLine status="done">
              <TraceIcon>
                <SearchIcon />
              </TraceIcon>
              <TraceTitle>Mencari di vector store</TraceTitle>
              <TraceDescription>120ms</TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="pl-5 pt-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <CheckCircle2Icon className="size-3.5 text-primary" />
              <span>Ditemukan 4 potongan relevan dari arsitektur-rag-v2.pdf</span>
            </div>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    ),
  },
]

export function ShadcnAgenticCatalog({ searchQuery, selectedCategory }) {
  return (
    <CatalogCardList
      items={SHADCN_AGENTIC_ITEMS}
      searchQuery={searchQuery}
      selectedCategory={selectedCategory}
    />
  )
}
