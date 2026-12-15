import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Progress } from '@/components/ui/progress'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import { formatBytes } from '@/utils/general'

const MIME_MAP = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.json': 'application/json',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
}

export function FileUploadDropzone({
  files = [],
  setFiles,
  maxFiles = 1,
  maxSizeMb = 2,
  accept = '.pdf',
  confirm = true,
  multiple = false,
  isLoading = false,
  description,
  className,
  uploadProgressMap = null,
  uploadProgress = null,
}) {
  const [isDragging, setIsDragging] = useState(false)
  const inputRef = useRef(null)

  const resolvedAccept = useMemo(() => {
    if (!accept || accept === '*') return '*'
    const parts = accept.split(',').map((p) => p.trim())
    const expanded = new Set(parts)
    parts.forEach((p) => {
      const lower = p.toLowerCase()
      if (MIME_MAP[lower]) expanded.add(MIME_MAP[lower])
    })
    return Array.from(expanded).join(',')
  }, [accept])

  const displayTypes = useMemo(() => {
    if (!accept || accept === '*') return 'semua jenis file'
    const parts = accept.split(',').map((p) => p.trim())
    const exts = parts
      .filter((p) => p.startsWith('.'))
      .map((p) => p.replace(/^\./, '').toUpperCase())
    if (exts.length > 0) return [...new Set(exts)].join(', ')
    const mimes = parts.map((p) => p.split('/').pop().toUpperCase())
    return [...new Set(mimes)].join(', ')
  }, [accept])

  const handleFiles = (incomingFiles) => {
    const fileList = Array.from(incomingFiles)
    const validFiles = []

    for (const file of fileList) {
      if (file.size > maxSizeMb * 1024 * 1024) {
        const limitLabel =
          maxSizeMb >= 1024
            ? `${(maxSizeMb / 1024).toFixed(0)} GB`
            : `${maxSizeMb} MB`
        toast.error(`File ${file.name} melebihi batas maksimal ${limitLabel}.`)
        continue
      }

      if (accept && accept !== '*') {
        const rules = resolvedAccept
          .split(',')
          .map((ext) => ext.trim().toLowerCase())
        const isAccepted = rules.some((rule) => {
          if (rule.startsWith('.')) return file.name.toLowerCase().endsWith(rule)
          if (rule.includes('/')) {
            if (rule.endsWith('/*')) {
              return file.type.startsWith(rule.slice(0, -1))
            }
            return file.type === rule
          }
          return file.name.toLowerCase().endsWith(`.${rule}`)
        })

        if (!isAccepted) {
          toast.error(`Hanya file ${displayTypes} yang didukung.`)
          continue
        }
      }

      if (files.some((f) => f.name === file.name && f.size === file.size)) {
        toast.warning(`File ${file.name} sudah ditambahkan sebelumnya.`)
        continue
      }

      validFiles.push(file)
    }

    if (files.length + validFiles.length > maxFiles) {
      toast.error(`Maksimal ${maxFiles} file dapat diunggah sekaligus.`)
      return
    }

    if (validFiles.length > 0) {
      setFiles([...files, ...validFiles])
    }
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files)
    }
  }

  const handleRemoveFile = (indexToRemove) => {
    setFiles(files.filter((_, idx) => idx !== indexToRemove))
  }

  return (
    <div>
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={cn(
          'group relative flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed py-4 text-center transition-all select-none',
          isDragging
            ? 'scale-[1.01] border-primary bg-primary/10'
            : 'border-border/80 bg-muted/20 hover:border-primary/50 hover:bg-muted/40',
          className
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={resolvedAccept}
          multiple={multiple}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files)
            e.target.value = ''
          }}
        />

        <div
          className={cn(
            'mb-3 flex size-12 items-center justify-center rounded-full transition-colors',
            isDragging
              ? 'bg-primary/20 text-primary'
              : 'bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary'
          )}
        >
          <UploadCloud className="size-6" />
        </div>

        <p className="text-xs font-medium text-foreground">
          Seret &amp; lepas atau{' '}
          <span className="text-primary underline-offset-4 group-hover:underline">
            Klik untuk memilih
          </span>{' '}
          file Anda
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {description ||
            `Tipe file didukung: ${displayTypes} (maks ${maxSizeMb >= 1024
              ? `${(maxSizeMb / 1024).toFixed(0)} GB`
              : `${maxSizeMb} MB`
            })`}
        </p>
      </div>

      {confirm && files.length > 0 && (
        <div className="space-y-2 pt-4">
          <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
            <span>File terpilih ({files.length})</span>
            <button
              type="button"
              onClick={() => setFiles([])}
              className="cursor-pointer text-[11px] text-destructive hover:underline"
              disabled={isLoading}
            >
              Hapus semua
            </button>
          </div>

          <ScrollArea className="**:data-[slot=scroll-area-scrollbar]:hidden **:data-[slot=scroll-area-viewport]:max-h-60 **:data-[slot=scroll-area-viewport]:no-scrollbar">
            <div className="space-y-2">
              {files.map((file, idx) => {
                const fileKey = `${file.name}_${file.size}`
                const progress =
                  uploadProgressMap?.[fileKey] ||
                  uploadProgressMap?.[file.name] ||
                  (uploadProgress && typeof uploadProgress.percent !== 'undefined'
                    ? uploadProgress
                    : uploadProgress?.[fileKey] || uploadProgress?.[file.name])

                return (
                  <div
                    key={`${file.name}-${idx}`}
                    className={cn(
                      'flex flex-col gap-2 rounded-lg border bg-card p-2.5 text-xs shadow-xs transition-colors',
                      progress?.status === 'completed'
                        ? 'border-emerald-500/40 bg-emerald-500/5 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                        : progress?.status === 'failed'
                          ? 'border-destructive/40 bg-destructive/5'
                          : 'border-border/60'
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-md transition-colors',
                            progress?.status === 'completed'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : progress?.status === 'failed'
                                ? 'bg-destructive/15 text-destructive'
                                : 'bg-primary/10 text-primary'
                          )}
                        >
                          {progress?.status === 'completed' ? (
                            <CheckCircle2 className="size-4" />
                          ) : progress?.status === 'failed' ? (
                            <AlertCircle className="size-4" />
                          ) : (
                            <FileText className="size-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 text-left">
                          <p className="truncate font-medium text-foreground">
                            {file.name}
                          </p>
                          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                            <span>{formatBytes(file.size)}</span>
                            {progress?.status === 'completed' && (
                              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                • Terunggah
                              </span>
                            )}
                            {progress?.status === 'failed' && (
                              <span className="font-medium text-destructive">
                                • Gagal
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {!isLoading && progress?.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleRemoveFile(idx)
                          }}
                          className="cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                          title="Hapus file"
                        >
                          <X className="size-4" />
                        </button>
                      )}
                    </div>

                    {progress && (
                      <div className="space-y-1 pt-0.5">
                        <Progress
                          value={progress.percent}
                          className={cn(
                            'w-full gap-1 [&_[data-slot=progress-track]]:h-1.5',
                            progress.status === 'completed'
                              ? '[&_[data-slot=progress-indicator]]:bg-emerald-500'
                              : progress.status === 'failed'
                                ? '[&_[data-slot=progress-indicator]]:bg-destructive'
                                : '[&_[data-slot=progress-indicator]]:bg-primary'
                          )}
                        />
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                          <span className="flex items-center gap-1">
                            {progress.status === 'completed' ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {progress.completedLabel || 'Berhasil diunggah'}
                              </span>
                            ) : progress.status === 'failed' ? (
                              <span
                                className="max-w-50 truncate text-destructive"
                                title={progress.error}
                              >
                                {progress.error || 'Unggahan gagal'}
                              </span>
                            ) : progress.status === 'processing' ? (
                              <span className="flex items-center gap-1 text-primary">
                                <Loader2 className="size-2.5 animate-spin" />
                                {progress.processingLabel || 'Server memproses...'}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1">
                                <Loader2 className="size-2.5 animate-spin text-primary" />
                                {progress.loadedHuman && progress.totalHuman
                                  ? `${progress.loadedHuman} / ${progress.totalHuman}`
                                  : 'Mengunggah...'}
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-[10px]">
                            {progress.status === 'failed' ? '' : `${progress.percent}%`}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </ScrollArea>
        </div>
      )}
    </div>
  )
}
