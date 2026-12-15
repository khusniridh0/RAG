import { useEffect, useState } from 'react'
import { Brain, FileText, Search, Sparkles } from 'lucide-react'

export function ChatThinkingStatus({ modelName, sourcesCount }) {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => {
      setSeconds((prev) => prev + 1)
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  let stageText = 'Mencari dokumen yang relevan...'
  let StageIcon = Search

  if (sourcesCount > 0 || seconds >= 2) {
    if (seconds < 5) {
      stageText = sourcesCount
        ? `Ditemukan ${sourcesCount} sumber, membaca konteks...`
        : 'Membaca referensi dokumen...'
      StageIcon = FileText
    } else if (seconds < 12) {
      stageText = modelName
        ? `Menyusun jawaban dengan ${modelName}...`
        : 'Menyusun jawaban...'
      StageIcon = Brain
    } else {
      stageText = 'Berpikir mendalam, merampungkan respons...'
      StageIcon = Sparkles
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5 py-1 text-xs text-muted-foreground select-none">
      <StageIcon className="size-3.5 shrink-0 animate-pulse text-primary" />
      <span className="shimmer font-medium">{stageText}</span>
      <span className="rounded-md border border-border/50 bg-muted/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground/80">
        {seconds}s
      </span>
    </div>
  )
}
