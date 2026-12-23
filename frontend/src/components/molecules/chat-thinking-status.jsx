import { useEffect, useState } from 'react'
import {
  BrainIcon,
  CheckCircle2Icon,
  FileTextIcon,
  Loader2Icon,
  SearchIcon,
  SparklesIcon,
} from 'lucide-react'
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

export function ChatThinkingStatus({
  modelName,
  sourcesCount = 0,
  isDone = false,
  durationSeconds = null,
}) {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    if (isDone) return undefined
    const interval = setInterval(() => {
      setSeconds((prev) => prev + 1)
    }, 1000)
    return () => clearInterval(interval)
  }, [isDone])

  const displaySeconds = isDone && durationSeconds !== null ? durationSeconds : seconds

  const steps = [
    {
      id: 'search',
      label: 'Mencari dokumen yang relevan di ruang kerja aktif',
      icon: SearchIcon,
      status: isDone || sourcesCount > 0 || seconds >= 2 ? 'done' : 'running',
    },
    {
      id: 'read',
      label: sourcesCount
        ? `Ditemukan ${sourcesCount} sumber, membaca konteks relevan`
        : 'Membaca referensi dokumen',
      icon: FileTextIcon,
      status: isDone || seconds >= 5 ? 'done' : sourcesCount > 0 || seconds >= 2 ? 'running' : 'pending',
    },
    {
      id: 'compose',
      label: modelName
        ? `Menyusun jawaban dengan ${modelName}`
        : 'Menyusun kerangka jawaban',
      icon: BrainIcon,
      status: isDone || seconds >= 12 ? 'done' : seconds >= 5 ? 'running' : 'pending',
    },
    {
      id: 'verify',
      label: 'Memvalidasi konsistensi sitasi sebelum menjawab',
      icon: SparklesIcon,
      status: isDone ? 'done' : seconds >= 12 ? 'running' : 'pending',
    },
  ]

  const activeStep = steps.find((step) => step.status === 'running')
  const HeaderIcon = isDone ? BrainIcon : activeStep?.icon || BrainIcon

  const visibleSteps = isDone
    ? steps
    : steps.filter((step) => step.status !== 'pending')

  return (
    <Trace className="w-full">
      <TraceCollapsible key={isDone ? 'done' : 'running'} defaultOpen={!isDone}>
        <TraceCollapsibleTrigger>
          <TraceLine status={isDone ? 'done' : 'running'}>
            <TraceIcon>
              <HeaderIcon className={!isDone ? 'animate-pulse text-primary' : ''} />
            </TraceIcon>
            <TraceTitle>
              {isDone
                ? `Berpikir ${steps.length} langkah`
                : activeStep?.label || 'Memproses pertanyaan...'}
            </TraceTitle>
            <TraceDescription>{displaySeconds}s</TraceDescription>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent className="space-y-1.5 pt-2 pl-5 text-xs text-muted-foreground">
          {visibleSteps.map((step) => (
            <div key={step.id} className="flex items-start gap-2">
              <span className="mt-0.5 shrink-0">
                {step.status === 'done' ? (
                  <CheckCircle2Icon className="size-3.5 text-primary" />
                ) : (
                  <Loader2Icon className="size-3.5 animate-spin text-primary" />
                )}
              </span>
              <span className={step.status === 'running' ? 'text-foreground' : ''}>
                {step.label}
              </span>
            </div>
          ))}
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
