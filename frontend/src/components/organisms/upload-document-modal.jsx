import { useEffect, useRef, useState } from 'react'
import { ArrowLeftIcon } from 'lucide-react'
import { toast } from 'sonner'
import { FileDropzone } from '@/components/molecules/file-dropzone'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Field, FieldContent, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

const EXISTING_CATEGORIES = [
  { id: 'kebijakan', label: 'Kebijakan Internal' },
  { id: 'arsitektur', label: 'Arsitektur Sistem' },
  { id: 'panduan', label: 'Panduan Pengguna' },
  { id: 'lainnya', label: 'Lainnya' },
]

export function UploadDocumentModal({ trigger }) {
  const [isOpen, setIsOpen] = useState(false)
  const [step, setStep] = useState(1)
  const [selectedCategory, setSelectedCategory] = useState(null)
  const [customCategory, setCustomCategory] = useState('')
  const [selectedFiles, setSelectedFiles] = useState([])
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgressMap, setUploadProgressMap] = useState({})
  const timerRef = useRef(null)

  const isOtherCategory = selectedCategory?.id === 'lainnya'
  const resolvedCategory = isOtherCategory
    ? customCategory.trim()
    : selectedCategory?.label ?? ''
  const isStepOneValid = Boolean(resolvedCategory)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  const handleReset = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    setStep(1)
    setSelectedCategory(null)
    setCustomCategory('')
    setSelectedFiles([])
    setIsUploading(false)
    setUploadProgressMap({})
  }

  const handleOpenChange = (nextOpen) => {
    setIsOpen(nextOpen)
    if (!nextOpen) handleReset()
  }

  const handleAddFiles = (incomingFiles) => {
    if (incomingFiles.length === 0) return
    setSelectedFiles((prev) => [...prev, ...incomingFiles])
  }

  const handleRemoveFile = (targetIndex) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== targetIndex))
  }

  const handleSubmit = () => {
    if (selectedFiles.length === 0 || isUploading) return
    setIsUploading(true)

    const initialMap = {}
    selectedFiles.forEach((_, idx) => {
      initialMap[idx] = 0
    })
    setUploadProgressMap(initialMap)

    let currentProgress = 0
    timerRef.current = setInterval(() => {
      currentProgress = Math.min(currentProgress + 5, 100)
      const nextMap = {}
      selectedFiles.forEach((_, idx) => {
        nextMap[idx] = currentProgress
      })
      setUploadProgressMap(nextMap)

      if (currentProgress >= 100) {
        clearInterval(timerRef.current)
        timerRef.current = null
        setIsUploading(false)
        toast.success('Dokumen berhasil diunggah (mock)', {
          description: `Kategori "${resolvedCategory}" • ${selectedFiles.length} file.`,
        })
        handleOpenChange(false)
      }
    }, 300)
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange} disablePointerDismissal>
      <DialogTrigger render={trigger} />
      <DialogContent
        showCloseButton={false}
        className={cn(step === 2 ? 'sm:max-w-2xl' : 'sm:max-w-md')}
      >
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle>Upload Dokumen</DialogTitle>
            <Badge variant="secondary" className="text-[10px]">
              Step {step} / 2
            </Badge>
          </div>
          <DialogDescription>
            {step === 1
              ? 'Pilih kategori dokumen yang sudah ada atau buat kategori baru.'
              : `Unggah beberapa file ke kategori "${resolvedCategory}".`}
          </DialogDescription>
        </DialogHeader>

        {step === 1 ? (
          <div className="space-y-4 py-1">
            <Field>
              <FieldLabel>Kategori Dokumen</FieldLabel>
              <FieldContent>
                <Combobox
                  items={EXISTING_CATEGORIES}
                  value={selectedCategory}
                  onValueChange={setSelectedCategory}
                  itemToStringLabel={(item) => item?.label ?? ''}
                >
                  <ComboboxInput placeholder="Pilih kategori..." showClear />
                  <ComboboxContent>
                    <ComboboxEmpty>Kategori tidak ditemukan.</ComboboxEmpty>
                    <ComboboxList>
                      {(item) => (
                        <ComboboxItem key={item.id} value={item}>
                          {item.label}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </FieldContent>
            </Field>

            {isOtherCategory ? (
              <Field>
                <FieldLabel htmlFor="custom-category-input">
                  Nama Kategori Baru
                </FieldLabel>
                <FieldContent>
                  <Input
                    id="custom-category-input"
                    value={customCategory}
                    onChange={(event) => setCustomCategory(event.target.value)}
                    placeholder="Masukkan nama kategori baru..."
                  />
                </FieldContent>
              </Field>
            ) : null}
          </div>
        ) : (
          <div className="py-1">
            <FileDropzone
              files={selectedFiles}
              onAddFiles={handleAddFiles}
              onRemoveFile={handleRemoveFile}
              uploadProgressMap={uploadProgressMap}
              isUploading={isUploading}
              accept=".pdf,application/pdf"
              maxSizeMB={10}
              hintText="Hanya mendukung file PDF (maksimal 10 MB per file)"
            />
          </div>
        )}

        <DialogFooter className={cn(step > 1 && 'sm:justify-between')}>
          {step === 1 ? (
            <>
              <DialogClose
                render={
                  <Button type="button" size="sm" variant="outline">
                    Batal
                  </Button>
                }
              />
              <Button
                type="button"
                size="sm"
                disabled={!isStepOneValid}
                onClick={() => setStep(2)}
              >
                Next
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                size="icon-sm"
                variant="outline"
                disabled={isUploading}
                onClick={() => setStep(1)}
                aria-label="Sebelumnya"
              >
                <ArrowLeftIcon className="size-4" />
              </Button>
              <div className="flex items-center gap-2">
                <DialogClose
                  render={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isUploading}
                    >
                      Tutup
                    </Button>
                  }
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={selectedFiles.length === 0 || isUploading}
                  onClick={handleSubmit}
                >
                  {isUploading ? 'Mengunggah...' : 'Simpan'}
                </Button>
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
