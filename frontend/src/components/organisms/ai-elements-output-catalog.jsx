import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  FileIcon,
  FolderIcon,
  TerminalIcon,
  XCircleIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  CodeBlock,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockTitle,
} from '@/components/ui/code-block'
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card'
import {
  MOCK_AI_FILE_TREE,
  MOCK_AI_SOURCES,
  MOCK_STACK_TRACE,
  MOCK_TERMINAL_OUTPUT,
  MOCK_TEST_SUITES,
} from '@/constants/mock-ai-elements-data'
import { CatalogCardList } from '@/components/molecules/catalog-card-list'

const AI_OUTPUT_ITEMS = [
  {
    id: 'ai-sources',
    title: 'Sources',
    category: 'Referensi & Output',
    description: 'Daftar dokumen atau tautan yang dipakai agen untuk menjawab.',
    render: () => (
      <div className="space-y-1.5">
        {MOCK_AI_SOURCES.map((src) => (
          <div
            key={src.source_id}
            className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-medium">
                <ExternalLinkIcon className="size-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{src.title_text}</span>
              </div>
              <div className="text-[11px] text-muted-foreground">{src.section_label}</div>
            </div>
            <Badge variant="secondary" className="text-[10px]">
              {src.relevance_score}
            </Badge>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'ai-inline-citation',
    title: 'Inline Citation',
    category: 'Referensi & Output',
    description: 'Sitasi di dalam kalimat yang membuka preview sumber saat di-hover.',
    render: () => (
      <p className="text-xs leading-relaxed">
        Pencarian hybrid menggabungkan vektor semantik dengan pencocokan kata kunci{' '}
        <HoverCard>
          <HoverCardTrigger
            render={
              <Badge
                variant="secondary"
                className="cursor-pointer align-baseline text-[10px]"
              >
                [1]
              </Badge>
            }
          />
          <HoverCardContent className="w-64 text-xs">
            <div className="font-semibold">arsitektur-rag-v2.pdf</div>
            <p className="mt-1 text-muted-foreground">
              &ldquo;Kombinasi dense vector dan BM25 meningkatkan recall pada istilah teknis.&rdquo;
            </p>
          </HoverCardContent>
        </HoverCard>{' '}
        untuk hasil lebih stabil.
      </p>
    ),
  },
  {
    id: 'ai-file-tree',
    title: 'File Tree',
    category: 'Referensi & Output',
    description: 'Struktur folder file yang diubah atau ditambahkan agen.',
    render: () => (
      <div className="rounded-md border p-2.5 font-mono text-xs">
        {MOCK_AI_FILE_TREE.map((folder) => (
          <div key={folder.node_id} className="space-y-1">
            <div className="flex items-center gap-1.5 font-medium">
              <FolderIcon className="size-3.5 text-primary" />
              <span>{folder.name_label}/</span>
            </div>
            <div className="space-y-1 pl-4">
              {folder.children_nodes.map((fileNode) => (
                <div
                  key={fileNode.node_id}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-1.5">
                    <FileIcon className="size-3 text-muted-foreground" />
                    <span>{fileNode.name_label}</span>
                  </div>
                  <Badge variant="outline" className="text-[10px]">
                    {fileNode.change_type}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'ai-terminal',
    title: 'Terminal',
    category: 'Referensi & Output',
    description: 'Perintah yang dijalankan agen beserta output terminalnya.',
    render: () => (
      <CodeBlock size="sm">
        <CodeBlockHeader>
          <CodeBlockTitle>
            <TerminalIcon />
            <span>Terminal Output</span>
          </CodeBlockTitle>
        </CodeBlockHeader>
        <CodeBlockContent language="bash" code={MOCK_TERMINAL_OUTPUT} />
      </CodeBlock>
    ),
  },
  {
    id: 'ai-stack-trace',
    title: 'Stack Trace',
    category: 'Referensi & Output',
    description: 'Pemanggilan tool yang gagal beserta rincian stack frame.',
    render: () => (
      <CodeBlock variant="destructive" size="sm">
        <CodeBlockHeader>
          <CodeBlockTitle>
            <AlertTriangleIcon />
            <span>Tool Error Stack Trace</span>
          </CodeBlockTitle>
        </CodeBlockHeader>
        <CodeBlockContent language="text" code={MOCK_STACK_TRACE} />
      </CodeBlock>
    ),
  },
  {
    id: 'ai-test-results',
    title: 'Test Results',
    category: 'Referensi & Output',
    description: 'Ringkasan suite pengujian yang dijalankan agen.',
    render: () => (
      <div className="space-y-1.5">
        {MOCK_TEST_SUITES.map((suite) => (
          <div
            key={suite.suite_name}
            className="flex items-center justify-between rounded-md border px-2.5 py-2 text-xs"
          >
            <div className="flex items-center gap-1.5 font-mono">
              {suite.failed_count === 0 ? (
                <CheckCircle2Icon className="size-3.5 text-primary" />
              ) : (
                <XCircleIcon className="size-3.5 text-destructive" />
              )}
              <span>{suite.suite_name}</span>
            </div>
            <div className="flex gap-1.5">
              <Badge variant="secondary">{suite.passed_count} passed</Badge>
              {suite.failed_count > 0 ? (
                <Badge variant="destructive">{suite.failed_count} failed</Badge>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    ),
  },
]

export function AiElementsOutputCatalog({ searchQuery, selectedCategory }) {
  return (
    <CatalogCardList
      items={AI_OUTPUT_ITEMS}
      searchQuery={searchQuery}
      selectedCategory={selectedCategory}
    />
  )
}
