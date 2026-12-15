import { useCallback, useEffect, useState } from 'react'
import {
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Loader2,
  PencilLine,
  RotateCw,
  Trash2Icon,
  Unplug,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { FileUploadDropzone } from '@/components/molecules/file-upload-dropzone'
import { ModelBasicForm } from '@/components/organisms/model-basic-form'
import { ModelParametersTabs } from '@/components/organisms/model-parameters-tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { useWorkspace } from '@/hooks/use-workspace'
import { cn } from '@/lib/utils'
import {
  activateModel,
  deleteModel,
  getActiveModel,
  getModels,
  updateModel,
  uploadModel,
} from '@/services/models'
import { formatBytes } from '@/utils/general'

const INIT_FORM_STATE = {
  name: '',
  chat_format: '',
  system_prompt: '',
  n_ctx: 4096,
  n_threads: '',
  n_gpu_layers: 0,
  n_batch: 512,
  rope_freq_base: 0,
  rope_freq_scale: 0,
  type_k: '',
  type_v: '',
  flash_attn: false,
  use_mmap: true,
  use_mlock: false,
  temperature: 0.1,
  top_p: 0.9,
  top_k: 40,
  min_p: 0.05,
  max_tokens: 1024,
  repeat_penalty: 1.1,
  presence_penalty: 0.0,
  frequency_penalty: 0.0,
  typical_p: 1.0,
  tfs_z: 1.0,
  mirostat_mode: 0,
  mirostat_tau: 5.0,
  mirostat_eta: 0.1,
  seed: -1,
  stop: ['<|im_end|>'],
}

const _parseStopList = (rawStop) => {
  if (typeof rawStop === 'string') {
    return rawStop
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return Array.isArray(rawStop) ? rawStop : ['<|im_end|>']
}

const _buildModelPayload = (data, isCreate = false) => {
  const stopList = _parseStopList(data.stop)
  const payload = {
    name: data.name.trim(),
    chat_format: data.chat_format || null,
    system_prompt: data.system_prompt?.trim() || null,
    n_ctx: Number(data.n_ctx) || 0,
    n_gpu_layers: Number(data.n_gpu_layers) || 0,
    n_threads:
      data.n_threads === '' || data.n_threads === null
        ? null
        : Number(data.n_threads),
    n_batch: Number(data.n_batch) || 512,
    rope_freq_base: Number(data.rope_freq_base) || 0,
    rope_freq_scale: Number(data.rope_freq_scale) || 0,
    type_k: data.type_k === '' || data.type_k === null ? null : Number(data.type_k),
    type_v: data.type_v === '' || data.type_v === null ? null : Number(data.type_v),
    flash_attn: Boolean(data.flash_attn),
    use_mmap: Boolean(data.use_mmap),
    use_mlock: Boolean(data.use_mlock),
    temperature: Number(data.temperature ?? 0.1),
    top_p: Number(data.top_p ?? 0.9),
    top_k: Number(data.top_k ?? 40),
    min_p: Number(data.min_p ?? 0.05),
    max_tokens:
      data.max_tokens === '' || data.max_tokens === null
        ? null
        : Number(data.max_tokens),
    repeat_penalty: Number(data.repeat_penalty ?? 1.1),
    presence_penalty: Number(data.presence_penalty ?? 0.0),
    frequency_penalty: Number(data.frequency_penalty ?? 0.0),
    typical_p: Number(data.typical_p ?? 1.0),
    tfs_z: Number(data.tfs_z ?? 1.0),
    mirostat_mode: Number(data.mirostat_mode ?? 0),
    mirostat_tau: Number(data.mirostat_tau ?? 5.0),
    mirostat_eta: Number(data.mirostat_eta ?? 0.1),
    seed: data.seed === '' || data.seed === null ? null : Number(data.seed),
    stop: stopList.length > 0 ? stopList : ['<|im_end|>'],
  }

  if (isCreate) {
    payload.is_active = false
  }

  return payload
}

export function ModelPage() {
  const { activeWorkspaceId } = useWorkspace()

  const [models, setModels] = useState([])
  const [activeModel, setActiveModel] = useState(null)
  const [isLoading, setIsLoading] = useState(false)

  const [step, setStep] = useState(0)
  const [formData, setFormData] = useState(INIT_FORM_STATE)
  const [uploadFiles, setUploadFiles] = useState([])
  const [uploadProgress, setUploadProgress] = useState(null)

  const [editingModel, setEditingModel] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const fetchData = useCallback(async () => {
    if (!activeWorkspaceId) {
      setModels([])
      setActiveModel(null)
      return
    }
    try {
      const [listRes, activeRes] = await Promise.allSettled([
        getModels({ limit: 100 }),
        getActiveModel(),
      ])
      if (listRes.status === 'fulfilled') {
        const items = Array.isArray(listRes.value?.data?.items)
          ? listRes.value.data.items
          : []
        setModels(items)
      }
      if (activeRes.status === 'fulfilled') {
        setActiveModel(activeRes.value?.data || null)
      } else {
        setActiveModel(null)
      }
    } catch (err) {
      console.error('Failed to load model data:', err)
    }
  }, [activeWorkspaceId])

  useEffect(() => {
    let isMounted = true
    if (!activeWorkspaceId) return () => { isMounted = false }

    Promise.allSettled([getModels({ limit: 100 }), getActiveModel()])
      .then(([listRes, activeRes]) => {
        if (!isMounted) return
        if (listRes.status === 'fulfilled') {
          const items = Array.isArray(listRes.value?.data?.items)
            ? listRes.value.data.items
            : []
          setModels(items)
        }
        if (activeRes.status === 'fulfilled') {
          setActiveModel(activeRes.value?.data || null)
        } else {
          setActiveModel(null)
        }
      })
      .catch((err) => {
        console.error('Failed to load model data:', err)
      })

    return () => {
      isMounted = false
    }
  }, [activeWorkspaceId])

  const handleCloseModal = () => {
    setStep(0)
    setEditingModel(null)
    setFormData(INIT_FORM_STATE)
    setUploadFiles([])
    setUploadProgress(null)
  }

  const handleFormChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  const handleCheckboxChange = (name, checked) => {
    setFormData((prev) => ({
      ...prev,
      [name]: Boolean(checked),
    }))
  }

  const handleSaveConfigure = () => {
    if (!activeWorkspaceId) {
      toast.error('Pilih atau buat ruang kerja terlebih dahulu.')
      return
    }
    if (uploadFiles.length === 0) {
      toast.error('Silakan pilih file model .gguf terlebih dahulu.')
      return
    }

    setIsLoading(true)
    const fileToUpload = uploadFiles[0]
    const currentFormData = { ...formData }
    setUploadProgress({
      percent: 0,
      loaded: 0,
      total: fileToUpload.size,
      loadedHuman: '0 B',
      totalHuman: fileToUpload.size ? formatBytes(fileToUpload.size) : '0 B',
      status: 'uploading',
    })

    const uploadAndSave = async () => {
      try {
        const params = _buildModelPayload(currentFormData, true)
        const res = await uploadModel({
          file: fileToUpload,
          params,
          onProgress: (progress) => {
            setUploadProgress({
              ...progress,
              status: progress.percent >= 100 ? 'processing' : 'uploading',
              processingLabel: 'Memverifikasi & menyimpan konfigurasi model...',
            })
          },
        })

        setUploadProgress((prev) => ({
          ...(prev || {}),
          percent: 100,
          status: 'completed',
          completedLabel: 'Model diunggah & dikonfigurasi',
        }))

        await fetchData()
        setTimeout(() => {
          handleCloseModal()
        }, 600)

        return { name: params.name, data: res?.data }
      } catch (err) {
        setUploadProgress((prev) => ({
          ...(prev || {}),
          status: 'failed',
          error: err?.message || 'Unggahan gagal',
        }))
        throw err
      } finally {
        setIsLoading(false)
      }
    }

    toast.promise(uploadAndSave(), {
      loading: `Mengunggah model ${currentFormData.name.trim()} & menyimpan konfigurasi...`,
      success: (res) => `Model ${res.name} berhasil diunggah dan dikonfigurasi!`,
      error: (err) =>
        `Gagal mengunggah model: ${err.message || 'Terjadi kesalahan yang tidak terduga'}`,
      closeButton: false,
      dismissible: false,
    })
  }

  const handleToggleActiveModel = async (model) => {
    const isActive = Boolean(model.is_active || activeModel?.id === model.id)
    setIsLoading(true)
    try {
      if (isActive) {
        await updateModel(model.id, { is_active: false })
        toast.success(`Model ${model.name} berhasil dinonaktifkan.`)
      } else {
        await activateModel(model.id)
        toast.success(`Model ${model.name} berhasil diaktifkan.`)
      }
      await fetchData()
    } catch (err) {
      toast.error(err?.message || 'Gagal mengubah status aktif model.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteModelItem = async (model) => {
    try {
      await deleteModel(model.id)
      toast.success(`Model ${model.name} berhasil dihapus.`)
      await fetchData()
    } catch (err) {
      toast.error(err?.message || 'Gagal menghapus model.')
    }
  }

  const handleOpenEditModal = (model) => {
    setEditingModel(model)
    setFormData({
      name: model.name || '',
      chat_format: model.chat_format || '',
      system_prompt: model.system_prompt || '',
      n_ctx: model.n_ctx ?? 4096,
      n_threads: model.n_threads ?? '',
      n_gpu_layers: model.n_gpu_layers ?? 0,
      n_batch: model.n_batch ?? 512,
      rope_freq_base: model.rope_freq_base ?? 0,
      rope_freq_scale: model.rope_freq_scale ?? 0,
      type_k: model.type_k ?? '',
      type_v: model.type_v ?? '',
      flash_attn: model.flash_attn ?? false,
      use_mmap: model.use_mmap ?? true,
      use_mlock: model.use_mlock ?? false,
      temperature: model.temperature ?? 0.1,
      top_p: model.top_p ?? 0.9,
      top_k: model.top_k ?? 40,
      min_p: model.min_p ?? 0.05,
      max_tokens: model.max_tokens ?? 1024,
      repeat_penalty: model.repeat_penalty ?? 1.1,
      presence_penalty: model.presence_penalty ?? 0.0,
      frequency_penalty: model.frequency_penalty ?? 0.0,
      typical_p: model.typical_p ?? 1.0,
      tfs_z: model.tfs_z ?? 1.0,
      mirostat_mode: model.mirostat_mode ?? 0,
      mirostat_tau: model.mirostat_tau ?? 5.0,
      mirostat_eta: model.mirostat_eta ?? 0.1,
      seed: model.seed ?? -1,
      stop: model.stop ?? ['<|im_end|>'],
    })
    setStep(1)
  }

  const handleSaveEditConfigure = async () => {
    if (!editingModel) return
    if (!formData.name.trim()) {
      toast.error('Nama model tidak boleh kosong.')
      return
    }

    setIsLoading(true)
    try {
      const payload = _buildModelPayload(formData, false)
      await updateModel(editingModel.id, payload)
      toast.success(`Konfigurasi ${payload.name} berhasil diperbarui.`)
      handleCloseModal()
      await fetchData()
    } catch (err) {
      toast.error(err?.message || 'Gagal memperbarui konfigurasi model.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    try {
      await fetchData()
    } finally {
      setIsRefreshing(false)
    }
  }

  const visibleModels = activeWorkspaceId ? models : []

  return (
    <div className="flex h-full flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">
            Kelola &amp; Konfigurasi Model LLM Lokal
          </h1>
          <p className="line-clamp-1 flex gap-2 text-sm font-medium text-muted-foreground">
            Unggah dan konfigurasi model AI lokal (GGUF llama-cpp) untuk inferensi offline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="lg"
            className="cursor-pointer space-x-1.5"
            disabled={isRefreshing || !activeWorkspaceId}
            onClick={handleRefresh}
            title="Muat ulang daftar model"
          >
            <RotateCw
              size={16}
              className={isRefreshing ? 'animate-spin' : ''}
            />
          </Button>
          <Button
            size="lg"
            className="cursor-pointer space-x-1"
            disabled={!activeWorkspaceId}
            onClick={() => {
              setEditingModel(null)
              setFormData(INIT_FORM_STATE)
              setStep(1)
            }}
          >
            <CirclePlus size={16} />
            <span>Tambah Model</span>
          </Button>
        </div>
      </div>

      {visibleModels.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/10 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs @xl/main:grid-cols-2 @5xl/main:grid-cols-3 dark:*:data-[slot=card]:bg-card">
          {visibleModels.map((model) => {
            const isActive = Boolean(model.is_active || activeModel?.id === model.id)
            const fileSize = model.file_size_bytes
              ? formatBytes(model.file_size_bytes)
              : '-'

            return (
              <Card key={model.id || model.name} className="@container/card">
                <ContextMenu>
                  <ContextMenuTrigger className="space-y-5">
                    <CardHeader>
                      <CardTitle className="text-xl font-semibold tabular-nums">
                        {model.name}
                      </CardTitle>
                      <CardAction>
                        <Badge
                          variant={isActive ? 'default' : 'outline'}
                          className={cn(
                            isActive
                              ? 'gap-1.5 bg-primary text-primary-foreground'
                              : 'gap-1.5 text-muted-foreground'
                          )}
                        >
                          {isLoading && (
                            <Loader2
                              className={cn(
                                'size-2.5 animate-spin',
                                isActive
                                  ? 'text-primary-foreground'
                                  : 'text-muted-foreground'
                              )}
                            />
                          )}
                          {isActive ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </CardAction>
                      <CardDescription
                        className="line-clamp-1 font-mono text-muted-foreground/80"
                        title={model.file_name}
                      >
                        {model.file_name || 'Model GGUF Lokal'}
                      </CardDescription>
                    </CardHeader>
                    <CardFooter className="grid grid-cols-6 gap-y-1.5 text-xs">
                      <div className="col-span-2 text-muted-foreground">Ukuran</div>
                      <div className="col-span-1 text-muted-foreground">:</div>
                      <div className="col-span-3 font-mono">{fileSize}</div>

                      <div className="col-span-2 text-muted-foreground">
                        Konteks
                      </div>
                      <div className="col-span-1 text-muted-foreground">:</div>
                      <div className="col-span-3 font-mono">
                        {model.n_ctx
                          ? `${model.n_ctx.toLocaleString()} token`
                          : 'Default model'}
                      </div>

                      <div className="col-span-2 text-muted-foreground">
                        Komputasi
                      </div>
                      <div className="col-span-1 text-muted-foreground">:</div>
                      <div className="col-span-3 font-mono">
                        {model.n_gpu_layers === -1
                          ? `GPU Penuh (${model.n_threads ?? 'Auto'}T)`
                          : model.n_gpu_layers > 0
                            ? `${model.n_gpu_layers} GPU (${model.n_threads ?? 'Auto'}T)`
                            : `CPU (${model.n_threads ?? 'Auto'} thread)`}
                      </div>

                      <div className="col-span-2 text-muted-foreground">
                        Temperatur
                      </div>
                      <div className="col-span-1 text-muted-foreground">:</div>
                      <div className="col-span-3 font-mono">
                        {model.temperature ?? '0.1'}
                      </div>
                    </CardFooter>
                  </ContextMenuTrigger>
                  <ContextMenuContent>
                    <ContextMenuGroup>
                      <ContextMenuItem onClick={() => handleToggleActiveModel(model)}>
                        {isActive ? (
                          <>
                            <Unplug /> Nonaktifkan
                          </>
                        ) : (
                          <>
                            <Zap /> Aktifkan
                          </>
                        )}
                      </ContextMenuItem>
                      <ContextMenuItem onClick={() => handleOpenEditModal(model)}>
                        <PencilLine />
                        Ubah
                      </ContextMenuItem>
                      <ContextMenuSeparator />
                      <ContextMenuItem
                        variant="destructive"
                        onClick={() => handleDeleteModelItem(model)}
                      >
                        <Trash2Icon color="var(--destructive)" />
                        Hapus
                      </ContextMenuItem>
                    </ContextMenuGroup>
                  </ContextMenuContent>
                </ContextMenu>
              </Card>
            )
          })}
        </div>
      ) : (
        <Empty className="w-full">
          <EmptyHeader>
            <EmptyMedia>
              <BrainCircuit size={50} />
            </EmptyMedia>
            <EmptyTitle className="text-xl font-extrabold">
              {activeWorkspaceId ? 'Belum Ada Model' : 'Belum Ada Ruang Kerja'}
            </EmptyTitle>
            <EmptyDescription className="text-sm">
              {activeWorkspaceId
                ? 'Anda belum mengunggah model di ruang kerja ini. Unggah satu model .gguf untuk memulai.'
                : 'Pilih atau buat ruang kerja terlebih dahulu di sidebar untuk mengelola model.'}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <Dialog
        open={step > 0}
        onOpenChange={(open) => !open && !isLoading && handleCloseModal()}
      >
        <DialogContent
          showCloseButton={false}
          className={cn(
            'max-h-[90vh] overflow-y-auto',
            step > 1 ? 'w-full sm:max-w-lg md:max-w-3xl' : 'sm:max-w-md'
          )}
        >
          {step === 1 && (
            <DialogHeader className="mb-4">
              <DialogTitle>Langkah 1: Informasi Dasar</DialogTitle>
              <DialogDescription>
                Masukkan nama profil, format chat, dan system prompt model LLM Anda.
              </DialogDescription>
            </DialogHeader>
          )}
          {step === 2 && (
            <DialogHeader className="mb-4">
              <DialogTitle>Langkah 2: Pengaturan Parameter</DialogTitle>
              <DialogDescription>
                Atur parameter Hardware, Retrieval, dan Generation untuk model ini.
              </DialogDescription>
            </DialogHeader>
          )}
          {step === 3 && (
            <DialogHeader className="mb-4">
              <DialogTitle>Langkah 3: Unggah File Model (.gguf)</DialogTitle>
              <DialogDescription>
                Unggah file model GGUF untuk konfigurasi &quot;{formData.name}&quot;.
              </DialogDescription>
            </DialogHeader>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <ModelBasicForm formData={formData} onChange={handleFormChange} />
              <DialogFooter className="pt-2">
                <Button
                  variant="outline"
                  disabled={isLoading}
                  onClick={handleCloseModal}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  disabled={!formData.name.trim()}
                  onClick={() => setStep(2)}
                >
                  Lanjut
                  <ChevronRight />
                </Button>
              </DialogFooter>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <ModelParametersTabs
                formData={formData}
                onChange={handleFormChange}
                onCheckboxChange={handleCheckboxChange}
              />
              <DialogFooter className="pt-2 sm:justify-between">
                <Button type="button" onClick={() => setStep(1)}>
                  <ChevronLeft />
                  Kembali
                </Button>
                <div className="space-x-2">
                  <Button
                    variant="outline"
                    disabled={isLoading}
                    onClick={handleCloseModal}
                  >
                    Batal
                  </Button>
                  {editingModel ? (
                    <Button
                      type="button"
                      disabled={!formData.name.trim() || isLoading}
                      onClick={handleSaveEditConfigure}
                    >
                      {isLoading ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </Button>
                  ) : (
                    <Button type="button" onClick={() => setStep(3)}>
                      Lanjut
                      <ChevronRight />
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </div>
          )}

          {step === 3 && !editingModel && (
            <div className="space-y-4">
              <FileUploadDropzone
                files={uploadFiles}
                setFiles={setUploadFiles}
                maxSizeMb={20480}
                maxFiles={1}
                accept=".gguf"
                description="Mendukung file model .gguf (Maksimal 20 GB)"
                className="aspect-5/2"
                isLoading={isLoading}
                uploadProgress={uploadProgress}
              />

              <DialogFooter className="pt-2 sm:justify-between">
                <Button
                  type="button"
                  disabled={isLoading}
                  onClick={() => setStep(2)}
                >
                  <ChevronLeft />
                  Kembali
                </Button>
                <div className="space-x-2">
                  <Button
                    variant="outline"
                    disabled={isLoading}
                    onClick={handleCloseModal}
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    disabled={uploadFiles.length === 0 || isLoading}
                    onClick={handleSaveConfigure}
                  >
                    {isLoading
                      ? uploadProgress
                        ? `Mengunggah ${uploadProgress.percent}%`
                        : 'Mengunggah...'
                      : 'Simpan Konfigurasi'}
                  </Button>
                </div>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
