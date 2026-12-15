import { useState } from 'react'
import { CatalogCardList } from '@/components/molecules/catalog-card-list'
import {
  CopyIcon,
  PaperclipIcon,
  RotateCcwIcon,
  SendIcon,
  SparklesIcon,
} from 'lucide-react'
import {
  Attachment,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from '@/components/ui/attachment'
import { Badge } from '@/components/ui/badge'
import { Bubble, BubbleContent } from '@/components/ui/bubble'
import { Button } from '@/components/ui/button'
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
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  MOCK_AI_CHAT_TURNS,
  MOCK_AI_SUGGESTIONS,
} from '@/constants/mock-ai-elements-data'

function ChatThreadPreview() {
  const [turns, setTurns] = useState(MOCK_AI_CHAT_TURNS)

  const handleAppendMockTurn = () => {
    const nextIdx = turns.length + 1
    setTurns((prev) => [
      ...prev,
      {
        turn_id: `t-${nextIdx}`,
        role_name: 'assistant',
        text_body: `Balasan simulasi #${nextIdx}: reranker meningkatkan presisi top-3 sebesar 12%.`,
        source_count: 1,
      },
    ])
  }

  return (
    <div className="space-y-2">
      <div className="h-44 rounded-lg border p-2.5">
        <MessageScrollerProvider>
          <MessageScroller>
            <MessageScrollerViewport>
              <MessageScrollerContent className="gap-3">
                {turns.map((turn) => (
                  <MessageScrollerItem key={turn.turn_id}>
                    <Message align={turn.role_name === 'user' ? 'end' : 'start'}>
                      <MessageAvatar className="size-6 text-[10px] font-semibold">
                        {turn.role_name === 'user' ? 'U' : 'AI'}
                      </MessageAvatar>
                      <MessageContent>
                        <Bubble variant={turn.role_name === 'user' ? 'default' : 'muted'}>
                          <BubbleContent>{turn.text_body}</BubbleContent>
                        </Bubble>
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                ))}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
      </div>
      <Button size="xs" variant="outline" onClick={handleAppendMockTurn}>
        Simulasi Balasan Baru
      </Button>
    </div>
  )
}

function PromptInputPreview() {
  const [promptText, setPromptText] = useState('')
  const [lastSent, setLastSent] = useState('')

  const handleSend = () => {
    if (!promptText.trim()) return
    setLastSent(promptText.trim())
    setPromptText('')
  }

  return (
    <div className="space-y-2">
      <div className="rounded-lg border bg-card p-2.5">
        <div className="mb-2 flex flex-wrap gap-1.5">
          <Attachment size="xs">
            <AttachmentMedia>
              <PaperclipIcon />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>konteks-rag.pdf</AttachmentTitle>
            </AttachmentContent>
          </Attachment>
        </div>
        <Textarea
          rows={2}
          value={promptText}
          onChange={(event) => setPromptText(event.target.value)}
          placeholder="Tanyakan sesuatu ke knowledge base..."
          className="border-0 p-0 shadow-none focus-visible:ring-0"
        />
        <div className="mt-2 flex items-center justify-between border-t pt-2">
          <span className="text-[11px] text-muted-foreground">1 lampiran siap</span>
          <Button size="xs" onClick={handleSend}>
            <SendIcon className="size-3" />
            Kirim
          </Button>
        </div>
      </div>
      {lastSent ? (
        <p className="text-[11px] text-muted-foreground">Terkirim: &ldquo;{lastSent}&rdquo;</p>
      ) : null}
    </div>
  )
}

function SuggestionPreview() {
  const [pickedPrompt, setPickedPrompt] = useState('')

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {MOCK_AI_SUGGESTIONS.map((item) => (
          <Button
            key={item}
            size="xs"
            variant="outline"
            className="h-auto py-1 text-left whitespace-normal"
            onClick={() => setPickedPrompt(item)}
          >
            <SparklesIcon className="size-3 shrink-0" />
            <span>{item}</span>
          </Button>
        ))}
      </div>
      {pickedPrompt ? (
        <p className="text-[11px] text-muted-foreground">Dipilih: {pickedPrompt}</p>
      ) : null}
    </div>
  )
}

function CheckpointPreview() {
  const [restoredCount, setRestoredCount] = useState(0)

  return (
    <div className="space-y-2">
      <Marker variant="separator">
        <MarkerIcon>
          <RotateCcwIcon />
        </MarkerIcon>
        <MarkerContent>Checkpoint #2 • Sebelum edit prompt</MarkerContent>
      </Marker>
      <div className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2 text-xs">
        <span className="text-muted-foreground">
          {restoredCount > 0 ? `Dikembalikan ${restoredCount}x` : 'Titik pemulihan tersimpan'}
        </span>
        <Button
          size="xs"
          variant="outline"
          onClick={() => setRestoredCount((prev) => prev + 1)}
        >
          Restore
        </Button>
      </div>
    </div>
  )
}

function ModelSelectorPreview() {
  const [modelName, setModelName] = useState('gemini-2.5-pro')
  const [thinkingLevel, setThinkingLevel] = useState('medium')

  return (
    <div className="grid grid-cols-2 gap-2">
      <Select value={modelName} onValueChange={setModelName}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="gemini-2.5-pro">Gemini 2.5 Pro</SelectItem>
          <SelectItem value="claude-3-7">Claude 3.7 Sonnet</SelectItem>
          <SelectItem value="gpt-4o">GPT-4o</SelectItem>
        </SelectContent>
      </Select>
      <Select value={thinkingLevel} onValueChange={setThinkingLevel}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="low">Thinking: Low</SelectItem>
          <SelectItem value="medium">Thinking: Medium</SelectItem>
          <SelectItem value="high">Thinking: High</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}

const AI_THREAD_ITEMS = [
  {
    id: 'ai-chat',
    title: 'Chat',
    category: 'Percakapan',
    description: 'Thread pesan di dalam Message Scroller dengan auto-scroll.',
    render: () => <ChatThreadPreview />,
  },
  {
    id: 'ai-message',
    title: 'Message',
    category: 'Percakapan',
    description: 'Satu turn percakapan lengkap dengan header dan tombol aksi.',
    render: () => (
      <MessageGroup>
        <Message align="start">
          <MessageAvatar className="size-7 text-[10px] font-semibold">AI</MessageAvatar>
          <MessageContent>
            <MessageHeader>RAG Assistant • 0.92 confidence</MessageHeader>
            <Bubble variant="muted">
              <BubbleContent>
                Hybrid search menggabungkan skor cosine similarity dan BM25.
              </BubbleContent>
            </Bubble>
            <MessageFooter className="gap-2">
              <Button size="icon-xs" variant="ghost" aria-label="Salin">
                <CopyIcon className="size-3" />
              </Button>
              <Button size="icon-xs" variant="ghost" aria-label="Ulangi">
                <RotateCcwIcon className="size-3" />
              </Button>
            </MessageFooter>
          </MessageContent>
        </Message>
      </MessageGroup>
    ),
  },
  {
    id: 'ai-prompt-input',
    title: 'Prompt Input',
    category: 'Percakapan',
    description: 'Kolom pesan lengkap dengan lampiran dan tombol kirim.',
    render: () => <PromptInputPreview />,
  },
  {
    id: 'ai-suggestion',
    title: 'Suggestion',
    category: 'Percakapan',
    description: 'Chip prompt cepat yang dapat dikirim dalam satu klik.',
    render: () => <SuggestionPreview />,
  },
  {
    id: 'ai-checkpoint',
    title: 'Checkpoint',
    category: 'Kontrol Sesi',
    description: 'Penanda titik percakapan yang dapat dipulihkan.',
    render: () => <CheckpointPreview />,
  },
  {
    id: 'ai-context',
    title: 'Context',
    category: 'Kontrol Sesi',
    description: 'Indikator pemakaian jendela konteks percakapan.',
    render: () => (
      <div className="space-y-2 rounded-lg border p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium">Context Window</span>
          <Badge variant="secondary">38.4K / 128K tokens</Badge>
        </div>
        <Progress value={30} />
        <p className="text-[11px] text-muted-foreground">
          30% terpakai (System prompt 4K • Retrieved chunks 18.2K • Chat 16.2K)
        </p>
      </div>
    ),
  },
  {
    id: 'ai-model-selector',
    title: 'Model Selector',
    category: 'Kontrol Sesi',
    description: 'Dua menu untuk memilih model dan tingkat penalaran.',
    render: () => <ModelSelectorPreview />,
  },
]

export function AiElementsThreadCatalog({ searchQuery, selectedCategory }) {
  return (
    <CatalogCardList
      items={AI_THREAD_ITEMS}
      searchQuery={searchQuery}
      selectedCategory={selectedCategory}
    />
  )
}
