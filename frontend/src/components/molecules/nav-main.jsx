import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, CirclePlusIcon, Loader2 } from 'lucide-react'
import { FileUploadDropzone } from '@/components/molecules/file-upload-dropzone'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from '@/components/ui/combobox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from '@/components/ui/sidebar'
import { DASHBOARD_FEATURES } from '@/constants/dashboard-nav'
import { useDocuments } from '@/hooks/use-documents'
import { useWorkspace } from '@/hooks/use-workspace'
import { cn } from '@/lib/utils'

export function NavMain({ documents: propDocuments }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { activeWorkspaceId } = useWorkspace()

  const docCtx = useDocuments()
  const documents = useMemo(() => {
    return propDocuments || docCtx.documents || []
  }, [propDocuments, docCtx.documents])

  const {
    categories: contextCategories,
    uploadFiles,
    isUploading,
    uploadModalState,
    uploadProgressMap,
    openUploadModal,
    closeUploadModal,
    updateUploadModal,
  } = docCtx

  const { open: isModalOpen, step, category, otherCategory, files = [] } =
    uploadModalState

  const existingCategories = useMemo(() => {
    const docCats = documents.map((item) => item.category).filter(Boolean)
    return [...new Set([...contextCategories, ...docCats])]
  }, [documents, contextCategories])

  const hasExistingCategories = existingCategories.length > 0

  const effectiveCategory = hasExistingCategories
    ? category || existingCategories[0]
    : ''

  const categories = useMemo(
    () => (hasExistingCategories ? [...existingCategories, 'Other'] : []),
    [existingCategories, hasExistingCategories]
  )

  const resolvedCategoryName =
    !hasExistingCategories || effectiveCategory === 'Other'
      ? otherCategory?.trim()
      : effectiveCategory

  const isCategoryValid = hasExistingCategories
    ? Boolean(effectiveCategory) &&
    (effectiveCategory !== 'Other' || Boolean(otherCategory?.trim()))
    : Boolean(otherCategory?.trim())

  const handleCategoryChange = (val) => {
    updateUploadModal({ category: val })
  }

  const handleOtherCategoryChange = (e) => {
    updateUploadModal({ otherCategory: e.target.value })
  }

  const handleFileChange = (newFiles) => {
    updateUploadModal({ files: newFiles })
  }

  const handleCloseModal = () => {
    if (isUploading) return
    closeUploadModal()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!files || files.length === 0 || isUploading) return

    const finalCategory = resolvedCategoryName || 'General'

    try {
      const result = await uploadFiles({ files, category: finalCategory })
      if (result?.failedFiles?.length > 0) {
        updateUploadModal({ files: result.failedFiles })
      } else {
        setTimeout(() => {
          handleCloseModal()
        }, 700)
      }
    } catch {
      // Notification handled by DocumentProvider
    }
  }

  return (
    <Dialog
      open={Boolean(isModalOpen)}
      disablePointerDismissal
      onOpenChange={(open) => !open && handleCloseModal()}
    >
      <SidebarGroup>
        <SidebarGroupContent className="my-4">
          <SidebarMenu>
            <SidebarMenuItem className="flex items-center gap-2">
              <SidebarMenuButton
                onClick={() => openUploadModal({ step: 1 })}
                disabled={!activeWorkspaceId}
                className="cursor-pointer bg-primary text-primary-foreground hover:bg-primary/80 hover:text-primary-foreground active:bg-primary/80 active:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CirclePlusIcon />
                <span>Tambah Sumber</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>

        <SidebarSeparator className="my-2 bg-transparent" />

        <SidebarGroupContent className="flex flex-col gap-2">
          <SidebarGroupLabel className="h-auto">Menu</SidebarGroupLabel>
          <SidebarMenu>
            {DASHBOARD_FEATURES.map((item) => (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  isActive={item.url === pathname}
                  onClick={() => navigate(item.url)}
                  className="cursor-pointer"
                >
                  <item.icon />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>

      <DialogContent
        showCloseButton={false}
        className={cn(step === 2 ? 'sm:max-w-lg md:max-w-3xl' : 'sm:max-w-md')}
      >
        {step === 1 && (
          <DialogHeader className="mb-2">
            <DialogTitle>
              {hasExistingCategories ? 'Pilih Kategori Dokumen' : 'Buat Kategori Dokumen'}
            </DialogTitle>
            <DialogDescription>
              {hasExistingCategories
                ? 'Pilih kategori yang sudah ada atau pilih "Lainnya" untuk membuat kategori baru sebelum mengunggah file.'
                : 'Belum ada kategori tersimpan. Masukkan nama kategori baru sebelum mengunggah file.'}
            </DialogDescription>
          </DialogHeader>
        )}

        {step === 2 && (
          <DialogHeader className="mb-2">
            <DialogTitle>Unggah Dokumen Sumber</DialogTitle>
            <DialogDescription>
              Kategori terpilih:{' '}
              <span className="font-medium text-foreground">
                {resolvedCategoryName}
              </span>
              . Unggah file PDF.
            </DialogDescription>
          </DialogHeader>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {step === 1 && (
            <FieldGroup>
              {hasExistingCategories ? (
                <Field>
                  <Label htmlFor="upload-category">Kategori</Label>
                  <Combobox
                    id="upload-category"
                    items={categories}
                    value={effectiveCategory || null}
                    onValueChange={handleCategoryChange}
                  >
                    <ComboboxTrigger
                      render={
                        <Button
                          variant="outline"
                          className="w-full justify-between font-normal"
                        />
                      }
                    >
                      <ComboboxValue placeholder="Pilih kategori...">
                        {(val) =>
                          !val ? (
                            <span className="text-muted-foreground">
                              Pilih kategori...
                            </span>
                          ) : val === 'Other' ? (
                            'Lainnya'
                          ) : (
                            val
                          )
                        }
                      </ComboboxValue>
                    </ComboboxTrigger>
                    <ComboboxContent className="min-w-(--anchor-width)">
                      <ComboboxInput showTrigger={false} placeholder="Cari kategori..." />
                      <ComboboxEmpty>Kategori tidak ditemukan.</ComboboxEmpty>
                      <ComboboxList>
                        {(item) => (
                          <ComboboxItem key={item} value={item}>
                            {item === 'Other' ? 'Lainnya' : item}
                          </ComboboxItem>
                        )}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                </Field>
              ) : null}

              {(!hasExistingCategories || effectiveCategory === 'Other') && (
                <Field>
                  <Label htmlFor="other-category">Nama Kategori Baru</Label>
                  <Input
                    id="other-category"
                    value={otherCategory}
                    onChange={handleOtherCategoryChange}
                    placeholder="mis: Perlindungan Data Pribadi"
                    autoFocus
                    required
                  />
                </Field>
              )}
            </FieldGroup>
          )}

          {step === 2 && (
            <FieldGroup>
              <Field>
                <FileUploadDropzone
                  files={files}
                  setFiles={handleFileChange}
                  accept=".pdf"
                  multiple
                  maxFiles={2000}
                  maxSizeMb={50}
                  isLoading={isUploading}
                  uploadProgressMap={uploadProgressMap}
                  className="aspect-5/2"
                />
              </Field>
            </FieldGroup>
          )}

          {step === 1 && (
            <DialogFooter className="pt-2">
              <Button variant="outline" type="button" onClick={handleCloseModal}>
                Batal
              </Button>
              <Button
                type="button"
                disabled={!isCategoryValid}
                onClick={() => updateUploadModal({ step: 2 })}
              >
                Lanjut
                <ChevronRight />
              </Button>
            </DialogFooter>
          )}

          {step === 2 && (
            <DialogFooter className="pt-2 sm:justify-between">
              <Button
                type="button"
                disabled={isUploading}
                onClick={() => updateUploadModal({ step: 1 })}
              >
                <ChevronLeft />
                Kembali
              </Button>
              <div className="space-x-2">
                <Button
                  variant="outline"
                  type="button"
                  disabled={isUploading}
                  onClick={handleCloseModal}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={!files || files.length === 0 || isUploading}
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      {files.length > 1 ? 'Mengunggah file...' : 'Mengunggah...'}
                    </>
                  ) : files.length > 1 ? (
                    `Unggah ${files.length} File`
                  ) : (
                    'Unggah File'
                  )}
                </Button>
              </div>
            </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}
