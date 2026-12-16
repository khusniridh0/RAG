import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { FormattedMessage } from '@/components/molecules/formatted-message'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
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
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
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
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarSeparator
} from '@/components/ui/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useDocuments } from '@/hooks/use-documents'
import { useWorkspace } from '@/hooks/use-workspace'
import { cn } from '@/lib/utils'
import { formatBytes, groupDocumentsByCategory, setValue } from '@/utils/general'
import {
  AlertCircle,
  Check,
  CheckSquare,
  ChevronRight,
  Copy,
  FileText,
  FolderArchive,
  Info,
  Loader2,
  PencilLine,
  RefreshCw,
  RotateCw,
  Save,
  SquareArrowOutUpRightIcon,
  Trash2Icon,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

const INIT_FORM_STATE = {
  id: null,
  name: '',
  originalName: '',
  category: '',
  url: '',
}

export function NavDocuments({ documents: propDocuments }) {
  const { activeWorkspaceId } = useWorkspace()
  const docCtx = useDocuments()
  const documents = useMemo(() => {
    return propDocuments || docCtx.documents || []
  }, [propDocuments, docCtx.documents])

  const {
    updateDoc,
    deleteDoc,
    renameCategory,
    activeDocumentIds,
    updateActiveDocumentIds,
    isDocumentActive,
    getDocumentDetail,
    getDocumentContent,
    categories: allCategories,
    isLoading,
    fetchDocuments,
    openUploadModal,
  } = docCtx

  const [searchQuery, setSearchQuery] = useState('')
  const [editDoc, setEditDoc] = useState(null)
  const [formData, setFormData] = useState(INIT_FORM_STATE)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    description: '',
    confirmText: 'Hapus',
    variant: 'destructive',
    onConfirm: null,
  })

  const [inspectDoc, setInspectDoc] = useState(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)

  const [contentModal, setContentModal] = useState({
    open: false,
    doc: null,
    data: null,
    isLoading: false,
    error: null,
    copied: false,
    showRaw: false,
  })

  const [renameCategoryModal, setRenameCategoryModal] = useState({
    open: false,
    oldName: '',
    newName: '',
    count: 0,
  })
  const [isRenamingCategory, setIsRenamingCategory] = useState(false)

  const [isManagingSources, setIsManagingSources] = useState(false)
  const [draftActiveIds, setDraftActiveIds] = useState(new Set())
  const [isSavingSources, setIsSavingSources] = useState(false)

  const currentActiveSet = useMemo(() => {
    return new Set(activeDocumentIds || documents.map((d) => d.id))
  }, [activeDocumentIds, documents])

  const hasChanges = useMemo(() => {
    if (!isManagingSources) return false
    if (draftActiveIds.size !== currentActiveSet.size) return true
    for (const id of draftActiveIds) {
      if (!currentActiveSet.has(id)) return true
    }
    return false
  }, [isManagingSources, draftActiveIds, currentActiveSet])

  const handleStartManageSources = () => {
    setIsManagingSources(true)
    setDraftActiveIds(new Set(currentActiveSet))
  }

  const handleToggleDocDraft = (docId) => {
    if (!docId) return
    setDraftActiveIds((prev) => {
      const next = new Set(prev)
      if (next.has(docId)) next.delete(docId)
      else next.add(docId)
      return next
    })
  }

  const handleToggleCategoryDraft = (categoryDocs) => {
    if (!categoryDocs || categoryDocs.length === 0) return
    const allChecked = categoryDocs.every((d) => draftActiveIds.has(d.id))
    setDraftActiveIds((prev) => {
      const next = new Set(prev)
      categoryDocs.forEach((d) => {
        if (!d.id) return
        if (allChecked) next.delete(d.id)
        else next.add(d.id)
      })
      return next
    })
  }

  const handleSaveManageSources = async () => {
    setIsSavingSources(true)
    try {
      await updateActiveDocumentIds(Array.from(draftActiveIds))
      setIsManagingSources(false)
      toast.success(
        `Fokus dokumen diperbarui (${draftActiveIds.size} dari ${documents.length} aktif).`
      )
    } catch {
      // Handled in context
    } finally {
      setIsSavingSources(false)
    }
  }

  const handleCancelManageSources = () => {
    setIsManagingSources(false)
    setDraftActiveIds(new Set(currentActiveSet))
  }

  const handleRenameCategorySubmit = async (e) => {
    e.preventDefault()
    const trimmedNew = renameCategoryModal.newName.trim()
    const oldName = renameCategoryModal.oldName
    if (!trimmedNew || !oldName) return
    if (trimmedNew === oldName) {
      setRenameCategoryModal({ open: false, oldName: '', newName: '', count: 0 })
      return
    }

    setIsRenamingCategory(true)
    try {
      await renameCategory(oldName, trimmedNew)
      setRenameCategoryModal({ open: false, oldName: '', newName: '', count: 0 })
    } catch {
      // Handled in context
    } finally {
      setIsRenamingCategory(false)
    }
  }

  const filteredDocuments = useMemo(() => {
    if (!searchQuery.trim()) return documents
    const q = searchQuery.toLowerCase().trim()
    return documents.filter(
      (doc) =>
        doc.name?.toLowerCase().includes(q) ||
        doc.category?.toLowerCase().includes(q)
    )
  }, [documents, searchQuery])

  const groupedDocs = useMemo(
    () => groupDocumentsByCategory(filteredDocuments),
    [filteredDocuments]
  )

  const categories = useMemo(() => {
    return Array.from(new Set([...allCategories, ...Object.keys(groupedDocs)]))
  }, [groupedDocs, allCategories])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const toggleModal = (doc = false) => {
    if (doc) {
      setFormData({
        id: doc.id || null,
        originalName: doc.name || '',
        name: (doc.name || '').replace(/\.pdf$/i, ''),
        category: doc.category || '',
        url: doc.url || '',
      })
      setEditDoc(doc)
    } else {
      setFormData(INIT_FORM_STATE)
      setEditDoc(null)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.name?.trim() || isSubmitting) return

    const originalExt = formData.originalName?.match(/\.pdf$/i)?.[0] || ''
    const trimmedName = formData.name.trim()
    const finalName =
      originalExt && !trimmedName.toLowerCase().endsWith(originalExt.toLowerCase())
        ? `${trimmedName}${originalExt}`
        : trimmedName

    setIsSubmitting(true)
    try {
      if (formData.id) {
        await updateDoc(formData.id, {
          name: finalName,
          category: formData.category || null,
        })
      }
      toggleModal(false)
    } catch {
      // Handled in context
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = (doc) => {
    if (!doc.id) return
    setConfirmDialog({
      open: true,
      title: 'Hapus Dokumen',
      description: `Apakah Anda yakin ingin menghapus ${doc.name} beserta embedding RAG-nya? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Hapus',
      variant: 'destructive',
      onConfirm: async () => {
        try {
          await deleteDoc(doc.id)
        } catch {
          // Handled in context
        }
      },
    })
  }

  const handleReplace = (doc) => {
    if (!doc.id) return
    setConfirmDialog({
      open: true,
      title: 'Ganti Dokumen',
      description: `Mengunggah ulang akan menghapus catatan yang gagal (${doc.name}) dan memungkinkan Anda mengunggah file baru untuk kategori ${doc.category || 'Umum'}. Lanjutkan?`,
      confirmText: 'Lanjutkan',
      variant: 'default',
      onConfirm: async () => {
        try {
          await deleteDoc(doc.id)
          openUploadModal({ category: doc.category || '', step: 2 })
        } catch (err) {
          console.error('Failed to replace document:', err)
        }
      },
    })
  }

  const handleInspect = async (doc) => {
    if (!doc) return
    setInspectDoc(doc)
    setIsLoadingDetail(true)
    try {
      const detail = await getDocumentDetail(doc.id)
      if (detail) setInspectDoc(detail)
    } catch (err) {
      console.error('Failed to fetch document detail:', err)
    } finally {
      setIsLoadingDetail(false)
    }
  }

  const handleOpenContent = async (doc) => {
    if (!doc) return
    const directUrl = doc.download_url || doc.url
    if (directUrl) {
      window.open(directUrl, '_blank', 'noopener,noreferrer')
      return
    }
    if (!doc.id) return

    setContentModal({
      open: true,
      doc,
      data: null,
      isLoading: true,
      error: null,
      copied: false,
      showRaw: false,
    })

    try {
      const contentData = await getDocumentContent(doc.id)
      setContentModal((prev) => ({
        ...prev,
        data: contentData,
        isLoading: false,
      }))
    } catch (err) {
      setContentModal((prev) => ({
        ...prev,
        isLoading: false,
        error: err?.message || 'Gagal memuat konten teks dokumen.',
      }))
    }
  }

  const entries = Object.entries(groupedDocs)
  const isSearching = Boolean(searchQuery.trim())

  return (
    <SidebarGroup>
      <SidebarSeparator className="my-2" />
      <SidebarGroupLabel className="flex items-center justify-between">
        <div className="w-full">Dokumen</div>
      </SidebarGroupLabel>
      <SidebarMenu>
        <div className="flex flex-row gap-x-2 px-2 pb-2">
          <div className="relative flex-1">
            <Input
              name="search"
              placeholder={
                isManagingSources ? 'Filter sumber...' : 'Cari dokumen...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoComplete="off"
              className="h-8 pr-7 text-xs"
            />
            {isSearching && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-1/2 right-1 h-6 w-6 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                onClick={() => setSearchQuery('')}
                title="Hapus pencarian"
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>

          {isManagingSources ? (
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 cursor-pointer text-muted-foreground hover:text-foreground"
                onClick={handleCancelManageSources}
                title="Batalkan kelola sumber"
              >
                <X className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant={hasChanges ? 'default' : 'outline'}
                size="icon"
                className={cn(
                  'h-8 w-8 cursor-pointer transition-colors',
                  hasChanges &&
                  'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90'
                )}
                onClick={handleSaveManageSources}
                disabled={!hasChanges || isSavingSources}
                title={hasChanges ? 'Simpan sumber aktif' : 'Tidak ada perubahan untuk disimpan'}
              >
                {isSavingSources ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 shrink-0 cursor-pointer"
              onClick={() => fetchDocuments()}
              disabled={isLoading || !activeWorkspaceId}
              title="Muat ulang dokumen"
            >
              <RotateCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />
            </Button>
          )}
        </div>

        {entries.length > 0 ? (
          <ScrollArea className="h-[calc(100vh-400px)] min-h-70">
            {entries.map(([category, docs], idx) => (
              <Collapsible
                key={category}
                defaultOpen={idx === 0}
                open={isSearching || isManagingSources ? true : undefined}
                className="group/collapsible"
              >
                <SidebarMenuItem className="group/catitem relative">
                  <ContextMenu>
                    <ContextMenuTrigger className="w-full">
                      <CollapsibleTrigger
                        render={
                          <SidebarMenuButton>
                            <FolderArchive className="text-primary-foreground group-data-open/collapsible:text-primary" />
                            <span className="truncate group-data-closed/collapsible:text-muted-foreground">
                              {category}
                            </span>
                            <span className="ml-1 text-[10px] text-muted-foreground">
                              {isManagingSources ? (
                                <span className="font-mono font-medium text-primary">
                                  ({docs.filter((d) => draftActiveIds.has(d.id)).length}/
                                  {docs.length})
                                </span>
                              ) : (
                                `(${docs.length})`
                              )}
                            </span>
                            <ChevronRight className="ml-auto transition-transform duration-200 group-data-open/collapsible:rotate-90" />
                          </SidebarMenuButton>
                        }
                      />
                    </ContextMenuTrigger>
                    <ContextMenuContent>
                      {isManagingSources ? (
                        <>
                          <ContextMenuItem
                            onClick={() => handleToggleCategoryDraft(docs)}
                          >
                            <CheckSquare className="mr-2 h-4 w-4 text-primary" />
                            {docs.every((d) => draftActiveIds.has(d.id))
                              ? `Batalkan Pilih Semua di "${category}"`
                              : `Pilih Semua di "${category}"`}
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                        </>
                      ) : (
                        <>
                          <ContextMenuItem onClick={handleStartManageSources}>
                            <CheckSquare className="mr-2 h-4 w-4 text-primary" />
                            Kelola Sumber
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                        </>
                      )}
                      {docs.some((d) => d.category === category) && (
                        <ContextMenuItem
                          onClick={() =>
                            setRenameCategoryModal({
                              open: true,
                              oldName: category,
                              newName: category,
                              count: docs.length,
                            })
                          }
                        >
                          <PencilLine className="mr-2 h-4 w-4" />
                          Ubah Nama Kategori
                        </ContextMenuItem>
                      )}
                    </ContextMenuContent>
                  </ContextMenu>

                  <CollapsibleContent>
                    {docs.map((doc) => {
                      const isProcessing =
                        doc.status === 'pending' || doc.status === 'processing'
                      const isFailed =
                        doc.status === 'failed' || doc.status === 'error'
                      const isCurrentlyActive = isDocumentActive(doc.id)
                      const isDraftChecked = draftActiveIds.has(doc.id)
                      const isEffectiveActive = isManagingSources
                        ? isDraftChecked
                        : isCurrentlyActive

                      return (
                        <SidebarMenuSub key={doc.id || doc.name}>
                          <ContextMenu>
                            <ContextMenuTrigger>
                              <SidebarMenuButton
                                className="group/docbtn"
                                onClick={(e) => {
                                  if (isManagingSources) {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    handleToggleDocDraft(doc.id)
                                  }
                                }}
                              >
                                <div className="flex w-full items-center gap-2 truncate">
                                  {isManagingSources ? (
                                    <Checkbox
                                      checked={isDraftChecked}
                                      onCheckedChange={() =>
                                        handleToggleDocDraft(doc.id)
                                      }
                                      onClick={(e) => e.stopPropagation()}
                                      className="size-3.5 shrink-0"
                                    />
                                  ) : isProcessing ? (
                                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-500" />
                                  ) : isFailed ? (
                                    <Tooltip>
                                      <TooltipTrigger
                                        render={
                                          <span
                                            className="flex shrink-0 items-center text-destructive"
                                            onClick={(e) => e.stopPropagation()}
                                          >
                                            <AlertCircle className="h-4 w-4" />
                                          </span>
                                        }
                                      />
                                      <TooltipContent
                                        side="right"
                                        className="max-w-md flex-col gap-0 text-xs sm:items-start"
                                      >
                                        <p className="font-semibold text-destructive">
                                          Pengindeksan Gagal
                                        </p>
                                        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                                          {doc.error_message ||
                                            'Ekstraksi dokumen atau embedding gagal.'}
                                        </p>
                                      </TooltipContent>
                                    </Tooltip>
                                  ) : (
                                    <FileText
                                      className={cn(
                                        'h-4 w-4 shrink-0 transition-colors',
                                        isEffectiveActive
                                          ? 'text-primary-foreground group-data-open/collapsible:text-primary'
                                          : 'text-muted-foreground/35'
                                      )}
                                    />
                                  )}
                                  <span
                                    className={cn(
                                      'flex-1 truncate transition-all group-data-closed/collapsible:text-muted-foreground',
                                      isFailed && 'text-destructive/90',
                                      !isEffectiveActive &&
                                      'text-muted-foreground line-through opacity-40 decoration-muted-foreground/40'
                                    )}
                                    title={
                                      !isEffectiveActive
                                        ? `Nonaktif untuk obrolan RAG: ${doc.name}`
                                        : doc.name
                                    }
                                  >
                                    {doc.name}
                                  </span>
                                </div>
                              </SidebarMenuButton>
                            </ContextMenuTrigger>
                            <ContextMenuContent className="w-fit min-w-48">
                              <ContextMenuGroup>
                                <ContextMenuItem onClick={() => handleInspect(doc)}>
                                  <Info className="h-4 w-4" />
                                  Info Dokumen
                                </ContextMenuItem>
                                {isFailed && (
                                  <ContextMenuItem onClick={() => handleReplace(doc)}>
                                    <RefreshCw className="h-4 w-4 text-amber-500" />
                                    <span className="font-medium text-amber-500">
                                      Ganti / Unggah Ulang
                                    </span>
                                  </ContextMenuItem>
                                )}
                                <ContextMenuItem onClick={() => toggleModal(doc)}>
                                  <PencilLine className="h-4 w-4" />
                                  Edit File
                                </ContextMenuItem>
                                <ContextMenuItem onClick={() => handleOpenContent(doc)}>
                                  <SquareArrowOutUpRightIcon className="h-4 w-4" />
                                  Buka Sumber
                                </ContextMenuItem>
                              </ContextMenuGroup>
                              <ContextMenuSeparator />
                              <ContextMenuGroup>
                                <ContextMenuItem
                                  variant="destructive"
                                  onClick={() => handleDelete(doc)}
                                >
                                  <Trash2Icon
                                    color="var(--destructive)"
                                    className="h-4 w-4"
                                  />
                                  Hapus
                                </ContextMenuItem>
                              </ContextMenuGroup>
                            </ContextMenuContent>
                          </ContextMenu>
                        </SidebarMenuSub>
                      )
                    })}
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            ))}
          </ScrollArea>
        ) : isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Memuat dokumen...</span>
          </div>
        ) : isSearching ? (
          <div className="grid gap-y-3 px-4 py-8 text-center">
            <p className="text-xs text-muted-foreground">
              Tidak ada dokumen yang cocok dengan &quot;{searchQuery}&quot;
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSearchQuery('')}
              className="mx-auto h-7 text-xs"
            >
              Hapus filter
            </Button>
          </div>
        ) : (
          <div className="grid gap-y-4 py-8">
            <FileText className="mx-auto text-muted-foreground" />
            <div className="px-4 text-center text-xs text-muted-foreground">
              Belum ada dokumen. Klik &quot;Tambah Sumber&quot; untuk menambahkan dokumen.
            </div>
          </div>
        )}
      </SidebarMenu>

      <Dialog
        open={editDoc !== null}
        onOpenChange={(open) => !open && toggleModal(false)}
      >
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={handleSubmit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Edit File Anda</DialogTitle>
              <DialogDescription>
                Perbarui nama dan detail file Anda, lalu simpan perubahan.
              </DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <Label htmlFor="filename">Nama file</Label>
                <Input
                  id="filename"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Masukkan nama file"
                  disabled={isSubmitting}
                />
              </Field>
              <Field>
                <Label htmlFor="category">Kategori</Label>
                <Combobox
                  id="category"
                  items={categories}
                  value={formData.category}
                  onValueChange={(value) =>
                    handleChange(setValue('category', value))
                  }
                >
                  <ComboboxTrigger
                    render={
                      <Button
                        variant="outline"
                        className="w-full justify-between font-normal"
                        disabled={isSubmitting}
                      />
                    }
                  >
                    <ComboboxValue placeholder="Pilih Kategori" />
                  </ComboboxTrigger>
                  <ComboboxContent>
                    <ComboboxInput showTrigger={false} placeholder="Cari kategori" />
                    <ComboboxEmpty>Kategori tidak ditemukan.</ComboboxEmpty>
                    <ComboboxList>
                      {(item) => (
                        <ComboboxItem key={item} value={item}>
                          {item}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => toggleModal(false)}
                disabled={isSubmitting}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isSubmitting || !formData.name?.trim()}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  'Simpan perubahan'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={inspectDoc !== null}
        onOpenChange={(open) => !open && setInspectDoc(null)}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <div className="flex items-center justify-between pr-6">
              <DialogTitle className="flex items-center gap-2">
                <span className="truncate">{inspectDoc?.name || '-'}</span>
              </DialogTitle>
            </div>
            <DialogDescription className="truncate">
              {inspectDoc && inspectDoc.file_hash ? (
                <>
                  <span className="block text-[11px] text-muted-foreground">
                    SHA-256 Hash
                  </span>
                  <span className="font-mono break-all text-primary select-all">
                    {inspectDoc.file_hash}
                  </span>
                </>
              ) : (
                'Metadata teknis dan spesifikasi pengindeksan vektor untuk dokumen ini.'
              )}
            </DialogDescription>
          </DialogHeader>

          {inspectDoc && (
            <div className="space-y-4 py-2 text-xs">
              {(inspectDoc.status === 'failed' ||
                inspectDoc.status === 'error' ||
                inspectDoc.error_message) && (
                  <div className="space-y-1 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-destructive">
                    <div className="flex items-center gap-1.5 font-medium">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>Alasan Kegagalan Pengindeksan</span>
                    </div>
                    <p className="pl-5.5 font-mono text-[11px] leading-relaxed wrap-break-word opacity-90">
                      {inspectDoc.error_message ||
                        'Terjadi kesalahan yang tidak diketahui saat ekstraksi teks atau embedding vektor.'}
                    </p>
                  </div>
                )}

              <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/20 p-3">
                <div className="space-y-1">
                  <span className="block text-[11px] text-foreground/80">
                    Kategori
                  </span>
                  <span className="font-medium text-primary">
                    {inspectDoc.category || '-'}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] text-foreground/80">
                    Ukuran File
                  </span>
                  <span className="font-medium text-primary">
                    {inspectDoc.size_human ||
                      (typeof inspectDoc.source_size_bytes === 'number'
                        ? formatBytes(inspectDoc.source_size_bytes)
                        : '-')}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] text-foreground/80">
                    Jumlah Halaman
                  </span>
                  <span className="font-medium text-primary">
                    {inspectDoc.page_count ?? '-'}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] text-foreground/80">
                    {inspectDoc.chunks_count !== undefined &&
                      inspectDoc.chunks_count !== null
                      ? 'Chunk Vektor'
                      : 'Jumlah Karakter'}
                  </span>
                  <span className="font-medium text-primary">
                    {inspectDoc.chunks_count !== undefined &&
                      inspectDoc.chunks_count !== null
                      ? inspectDoc.chunks_count
                      : typeof inspectDoc.char_count === 'number'
                        ? inspectDoc.char_count.toLocaleString('id-ID')
                        : '-'}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] text-foreground/80">
                    File Asli
                  </span>
                  <span
                    className="block truncate font-medium text-primary"
                    title={inspectDoc.original_file_name || inspectDoc.name}
                  >
                    {inspectDoc.original_file_name || '-'}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] text-foreground/80">
                    Format Ekstraksi
                  </span>
                  <span className="font-medium uppercase text-primary">
                    {inspectDoc.output_format || '-'}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] text-foreground/80">
                    Dibuat Pada
                  </span>
                  <span className="font-medium text-primary">
                    {inspectDoc.created_at
                      ? new Date(inspectDoc.created_at).toLocaleString()
                      : '-'}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] text-foreground/80">
                    Status
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 font-medium uppercase',
                      (inspectDoc.status === 'completed' ||
                        inspectDoc.status === 'ready') &&
                      'text-emerald-500 dark:text-emerald-400',
                      (inspectDoc.status === 'pending' ||
                        inspectDoc.status === 'processing') &&
                      'text-amber-600 dark:text-amber-400',
                      (inspectDoc.status === 'failed' ||
                        inspectDoc.status === 'error') &&
                      'text-destructive'
                    )}
                  >
                    {isLoadingDetail && (
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    )}
                    {inspectDoc.status?.toUpperCase() || 'TIDAK DIKETAHUI'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={contentModal.open}
        onOpenChange={(open) =>
          !open &&
          setContentModal((prev) => ({
            ...prev,
            open: false,
            copied: false,
          }))
        }
      >
        <DialogContent className="min-w-0 sm:max-w-3xl">
          <DialogHeader className="min-w-0">
            <div className="flex items-center justify-between gap-2 pr-8">
              <DialogTitle className="flex min-w-0 items-center gap-2">
                <span className="truncate">
                  {contentModal.data?.name || contentModal.doc?.name || 'Konten Dokumen'}
                </span>
                {(contentModal.data?.output_format ||
                  contentModal.doc?.output_format) && (
                    <Badge variant="secondary" className="shrink-0 text-[10px] uppercase">
                      {contentModal.data?.output_format ||
                        contentModal.doc?.output_format}
                    </Badge>
                  )}
              </DialogTitle>
              {contentModal.data?.content && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {(contentModal.data?.output_format ||
                    contentModal.doc?.output_format ||
                    'md'
                  ).toLowerCase() === 'md' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() =>
                        setContentModal((prev) => ({
                          ...prev,
                          showRaw: !prev.showRaw,
                        }))
                      }
                    >
                      {contentModal.showRaw ? 'Preview' : 'Raw'}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 shrink-0 gap-1.5 text-xs"
                    onClick={() => {
                      navigator.clipboard.writeText(contentModal.data.content)
                      setContentModal((prev) => ({ ...prev, copied: true }))
                      setTimeout(() => {
                        setContentModal((prev) => ({ ...prev, copied: false }))
                      }, 1500)
                    }}
                  >
                    {contentModal.copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Salin Teks
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
            <DialogDescription>
              Hasil ekstraksi teks dari dokumen sumber.
            </DialogDescription>
          </DialogHeader>

          {contentModal.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Memuat konten dokumen...</span>
            </div>
          ) : contentModal.error ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
              {contentModal.error}
            </div>
          ) : (
            <ScrollArea className="h-[60vh] w-full min-w-0 overflow-hidden">
              <div className="w-full min-w-0 py-1 pr-3">
                {contentModal.data?.content ? (
                  !contentModal.showRaw &&
                  (
                    contentModal.data?.output_format ||
                    contentModal.doc?.output_format ||
                    'md'
                  ).toLowerCase() === 'md' ? (
                    <div className="typeset typeset-compact w-full min-w-0">
                      <FormattedMessage
                        text={contentModal.data.content}
                        enableCitations={false}
                        stripComments
                        plainQuotes
                      />
                    </div>
                  ) : (
                    <pre className="w-full min-w-0 font-mono text-xs leading-relaxed whitespace-pre-wrap wrap-anywhere text-foreground">
                      {contentModal.data.content}
                    </pre>
                  )
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Konten dokumen kosong.
                  </p>
                )}
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={renameCategoryModal.open}
        onOpenChange={(open) =>
          !open &&
          !isRenamingCategory &&
          setRenameCategoryModal({ open: false, oldName: '', newName: '', count: 0 })
        }
      >
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleRenameCategorySubmit}>
            <DialogHeader>
              <DialogTitle>Ubah Nama Kategori</DialogTitle>
              <DialogDescription>
                Ubah nama kategori &quot;{renameCategoryModal.oldName}&quot;. Ini
                akan memperbarui seluruh {renameCategoryModal.count} dokumen di
                kategori ini.
              </DialogDescription>
            </DialogHeader>

            <FieldGroup className="py-3">
              <Field>
                <Label htmlFor="rename-category-input">Nama Kategori Baru</Label>
                <Input
                  id="rename-category-input"
                  value={renameCategoryModal.newName}
                  onChange={(e) =>
                    setRenameCategoryModal((prev) => ({
                      ...prev,
                      newName: e.target.value,
                    }))
                  }
                  placeholder="kategori..."
                  autoFocus
                  required
                />
              </Field>
            </FieldGroup>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isRenamingCategory}
                onClick={() =>
                  setRenameCategoryModal({
                    open: false,
                    oldName: '',
                    newName: '',
                    count: 0,
                  })
                }
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  isRenamingCategory ||
                  !renameCategoryModal.newName.trim() ||
                  renameCategoryModal.newName.trim() === renameCategoryModal.oldName
                }
              >
                {isRenamingCategory ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Mengubah...
                  </>
                ) : (
                  'Simpan Perubahan'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={confirmDialog.open}
        onOpenChange={(open) =>
          setConfirmDialog((prev) => ({ ...prev, open }))
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmDialog.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDialog.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              variant={
                confirmDialog.variant === 'destructive' ? 'destructive' : 'default'
              }
              onClick={async () => {
                const action = confirmDialog.onConfirm
                setConfirmDialog((prev) => ({ ...prev, open: false }))
                if (action) await action()
              }}
            >
              {confirmDialog.confirmText}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SidebarGroup>
  )
}
