import { useRef, useState } from 'react'
import { FileTextIcon, Trash2Icon, UploadCloudIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const _isFileTypeAllowed = (file, accept) => {
  if (!accept) return true
  const allowedList = accept
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
  if (allowedList.length === 0) return true

  const fileName = file.name.toLowerCase()
  const fileType = (file.type || '').toLowerCase()

  return allowedList.some((rule) => {
    if (rule.startsWith('.')) return fileName.endsWith(rule)
    if (rule.endsWith('/*')) return fileType.startsWith(rule.slice(0, -1))
    return fileType === rule
  })
}

export function FileDropzone({
  files = [],
  onAddFiles,
  onRemoveFile,
  uploadProgressMap = {},
  isUploading = false,
  multiple = true,
  accept,
  maxSizeMB,
  title = 'Seret & lepas file di sini, atau klik untuk memilih',
  hintText,
  className,
}) {
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef(null)

  const resolvedHintText =
    hintText ??
    [
      accept ? `Format diizinkan: ${accept}` : null,
      maxSizeMB ? `Maks. ${maxSizeMB} MB per file` : null,
    ]
      .filter(Boolean)
      .join(' • ')

  const validateAndForwardFiles = (fileList) => {
    if (isUploading) return
    const incoming = Array.from(fileList || [])
    if (incoming.length === 0) return

    const maxBytes = maxSizeMB ? maxSizeMB * 1024 * 1024 : null
    const validFiles = []
    const rejectedReasons = []

    for (const file of incoming) {
      if (!_isFileTypeAllowed(file, accept)) {
        rejectedReasons.push(`${file.name}: tipe file tidak diizinkan`)
        continue
      }
      if (maxBytes && file.size > maxBytes) {
        rejectedReasons.push(`${file.name}: ukuran melebihi ${maxSizeMB} MB`)
        continue
      }
      validFiles.push(file)
    }

    if (rejectedReasons.length > 0) {
      const errorTitle =
        validFiles.length === 0 ? 'Semua file ditolak' : 'Sebagian file ditolak'
      toast.error(errorTitle, {
        description: rejectedReasons[0],
      })
    }

    if (validFiles.length > 0) {
      onAddFiles?.(validFiles)
    }
  }

  const handleDragOver = (event) => {
    event.preventDefault()
    if (!isUploading) setIsDragging(true)
  }

  const handleDragLeave = () => setIsDragging(false)

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)
    validateAndForwardFiles(event.dataTransfer.files)
  }

  const handleInputChange = (event) => {
    validateAndForwardFiles(event.target.files)
    event.target.value = ''
  }

  return (
    <div className={cn('space-y-4', className)}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        onKeyDown={(event) => {
          if (!isUploading && (event.key === 'Enter' || event.key === ' ')) {
            fileInputRef.current?.click()
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'flex min-h-62.5 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-8 text-center transition-colors',
          isUploading && 'pointer-events-none opacity-60',
          isDragging
            ? 'border-primary bg-primary/5'
            : 'border-border hover:border-primary/50 hover:bg-muted/30'
        )}
      >
        <UploadCloudIcon className="size-8 text-muted-foreground" />
        <div className="text-sm font-medium">{title}</div>
        {resolvedHintText ? (
          <div className="text-xs text-muted-foreground">{resolvedHintText}</div>
        ) : null}
        <input
          ref={fileInputRef}
          type="file"
          multiple={multiple}
          accept={accept}
          disabled={isUploading}
          className="hidden"
          onChange={handleInputChange}
        />
      </div>

      {files.length > 0 ? (
        <div className="max-h-44 space-y-1.5 overflow-y-auto p-1">
          {files.map((file, idx) => {
            const progress = uploadProgressMap[idx]
            const showProgress = typeof progress === 'number'

            return (
              <div
                key={`${file.name}-${idx}`}
                className="group relative flex items-center justify-between gap-2 overflow-hidden rounded px-2 py-1.5 text-xs transition-colors hover:bg-primary/20"
              >
                {showProgress ? (
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 bg-primary transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  >
                    {/* <div className="absolute inset-y-0 right-0 w-6 animate-pulse bg-linear-to-r from-transparent via-primary/60 to-primary" /> */}
                  </div>
                ) : null}

                <div className="relative z-10 flex min-w-0 items-center gap-2">
                  <FileTextIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium">{file.name}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {(file.size / 1024).toFixed(1)} KB
                  </span>
                </div>

                <div className="relative z-10 shrink-0">
                  {showProgress ? (
                    <span className="px-1.5 text-md font-bold tabular-nums text-primary">
                      {progress}%
                    </span>
                  ) : onRemoveFile ? (
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      onClick={() => onRemoveFile(idx)}
                      aria-label={`Hapus ${file.name}`}
                      className="hover:bg-transparent hover:text-rose-500"
                    >
                      <Trash2Icon className="size-3.5" />
                    </Button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
