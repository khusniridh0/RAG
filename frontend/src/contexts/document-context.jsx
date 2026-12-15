import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { DocumentContext } from '@/contexts/document-store'
import { useWorkspace } from '@/hooks/use-workspace'
import {
  deleteDocument,
  getDocumentCategories,
  getDocumentContent,
  getDocumentDetail,
  getDocumentFileUrl,
  getDocuments,
  renameDocumentCategory,
  subscribeDocumentStatus,
  updateDocument,
  updateDocumentSourcesStatus,
  uploadDocument,
} from '@/services/documents'
import { formatBytes } from '@/utils/general'

const INITIAL_MODAL_STATE = {
  open: false,
  step: 0,
  category: '',
  otherCategory: '',
  files: [],
}

const _extractDocuments = (res) => {
  if (Array.isArray(res?.data?.items)) return res.data.items
  if (Array.isArray(res?.items)) return res.items
  if (Array.isArray(res?.documents)) return res.documents
  return []
}

const _extractCategories = (res) => {
  const raw = res?.data ?? res?.categories
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => (typeof item === 'string' ? item : item?.name))
    .filter(Boolean)
}

export function DocumentProvider({ children }) {
  const { activeWorkspaceId } = useWorkspace()

  const [documents, setDocuments] = useState([])
  const [serverCategories, setServerCategories] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadModalState, setUploadModalState] = useState(INITIAL_MODAL_STATE)
  const [uploadProgressMap, setUploadProgressMap] = useState({})
  const [inactiveDocumentIds, setInactiveDocumentIds] = useState(() => new Set())

  const notifiedStatusRef = useRef(new Map())

  const visibleDocuments = useMemo(
    () => (activeWorkspaceId ? documents : []),
    [activeWorkspaceId, documents]
  )

  const visibleServerCategories = useMemo(
    () => (activeWorkspaceId ? serverCategories : []),
    [activeWorkspaceId, serverCategories]
  )

  const isDocumentActive = useCallback(
    (docId) => {
      if (!docId) return true
      return !inactiveDocumentIds.has(docId)
    },
    [inactiveDocumentIds]
  )

  const activeDocumentIds = useMemo(() => {
    return visibleDocuments
      .filter((doc) => !inactiveDocumentIds.has(doc.id))
      .map((doc) => doc.id)
  }, [visibleDocuments, inactiveDocumentIds])

  const _syncDocumentResponses = useCallback((docsRes, catsRes) => {
    if (docsRes.status === 'fulfilled' && docsRes.value) {
      const list = _extractDocuments(docsRes.value)
      setDocuments(list)

      list.forEach((d) => {
        if (d.id && d.status && !notifiedStatusRef.current.has(d.id)) {
          notifiedStatusRef.current.set(d.id, d.status)
        }
      })

      const serverInactive = new Set(
        list.filter((d) => d.is_active === false).map((d) => d.id)
      )
      setInactiveDocumentIds(serverInactive)
    }

    if (catsRes.status === 'fulfilled' && catsRes.value) {
      setServerCategories(_extractCategories(catsRes.value))
    }
  }, [])

  const fetchDocuments = useCallback(async () => {
    if (!activeWorkspaceId) {
      setDocuments([])
      setServerCategories([])
      setInactiveDocumentIds(new Set())
      return
    }

    setIsLoading(true)
    try {
      const [docsRes, catsRes] = await Promise.allSettled([
        getDocuments({ limit: 100 }),
        getDocumentCategories(),
      ])
      _syncDocumentResponses(docsRes, catsRes)
    } catch (err) {
      console.error('Failed to load documents:', err)
    } finally {
      setIsLoading(false)
    }
  }, [activeWorkspaceId, _syncDocumentResponses])

  const updateActiveDocumentIds = useCallback(
    async (newActiveIds) => {
      const prevInactive = new Set(inactiveDocumentIds)
      const prevDocuments = documents
      const activeSet = new Set(newActiveIds)
      const newInactive = new Set()

      documents.forEach((doc) => {
        if (doc.id && !activeSet.has(doc.id)) {
          newInactive.add(doc.id)
        }
      })

      setInactiveDocumentIds(newInactive)
      setDocuments((prev) =>
        prev.map((doc) => ({
          ...doc,
          is_active: activeSet.has(doc.id),
        }))
      )

      try {
        const res = await updateDocumentSourcesStatus(newActiveIds)
        const confirmedActive = res?.data?.active_document_ids
        if (Array.isArray(confirmedActive)) {
          const confirmedSet = new Set(confirmedActive)
          setInactiveDocumentIds(
            new Set(
              documents
                .filter((doc) => doc.id && !confirmedSet.has(doc.id))
                .map((doc) => doc.id)
            )
          )
        }
        return res
      } catch (err) {
        setInactiveDocumentIds(prevInactive)
        setDocuments(prevDocuments)
        toast.error(err?.message || 'Gagal memperbarui status sumber dokumen.')
        throw err
      }
    },
    [documents, inactiveDocumentIds]
  )

  const openUploadModal = useCallback((options = {}) => {
    setUploadProgressMap({})
    setUploadModalState({
      open: true,
      step: options.step || (options.category ? 2 : 1),
      category: options.category || '',
      otherCategory: options.otherCategory || '',
      files: options.files || [],
    })
  }, [])

  const closeUploadModal = useCallback(() => {
    setUploadModalState(INITIAL_MODAL_STATE)
    setUploadProgressMap({})
  }, [])

  const updateUploadModal = useCallback((updates) => {
    setUploadModalState((prev) => ({
      ...prev,
      ...(typeof updates === 'function' ? updates(prev) : updates),
    }))
  }, [])

  useEffect(() => {
    notifiedStatusRef.current.clear()

    if (!activeWorkspaceId) return undefined

    let active = true
    Promise.allSettled([
      getDocuments({ limit: 100 }),
      getDocumentCategories(),
    ])
      .then(([docsRes, catsRes]) => {
        if (!active) return
        _syncDocumentResponses(docsRes, catsRes)
      })
      .catch((err) => {
        if (active) console.error('Failed to load initial documents:', err)
      })

    return () => {
      active = false
    }
  }, [activeWorkspaceId, _syncDocumentResponses])

  useEffect(() => {
    if (!activeWorkspaceId) return undefined

    let isMounted = true

    const unsubscribe = subscribeDocumentStatus(
      (eventData, eventType) => {
        if (!isMounted || !eventData) return

        if (typeof eventData === 'string') {
          if (eventData.includes('ping') || eventData.includes('keep-alive')) return
        }
        if (eventData.type === 'ping' || eventData.event === 'ping') return

        if (eventType === 'snapshot' || Array.isArray(eventData)) {
          const snapshotItems = Array.isArray(eventData)
            ? eventData
            : Array.isArray(eventData?.data)
              ? eventData.data
              : []
          if (snapshotItems.length === 0) return

          let needsFullFetch = false
          setDocuments((prevDocs) => {
            const byId = new Map(snapshotItems.map((item) => [item.id, item]))
            snapshotItems.forEach((item) => {
              if (item.id && !prevDocs.some((d) => d.id === item.id)) {
                needsFullFetch = true
              }
            })
            return prevDocs.map((doc) => {
              const snap = byId.get(doc.id)
              return snap ? { ...doc, ...snap, id: doc.id } : doc
            })
          })
          if (needsFullFetch) {
            fetchDocuments()
          }
          return
        }

        const payload = eventData.data || eventData
        const targetId = payload.id || payload.doc_id || payload.document_id
        const newStatus = payload.status || eventData.status

        if (targetId && newStatus) {
          let foundInList = false
          setDocuments((prevDocs) =>
            prevDocs.map((doc) => {
              if (doc.id !== targetId) return doc
              foundInList = true
              return {
                ...doc,
                ...payload,
                id: doc.id,
                status: newStatus,
              }
            })
          )

          const docName =
            payload.name || payload.original_file_name || payload.filename || 'Dokumen'
          const lastNotified = notifiedStatusRef.current.get(targetId)

          if (lastNotified !== newStatus) {
            if (newStatus === 'completed' || newStatus === 'ready') {
              notifiedStatusRef.current.set(targetId, newStatus)
              toast.success(`Ekstraksi ${docName} selesai.`)
              fetchDocuments()
            } else if (newStatus === 'failed' || newStatus === 'error') {
              notifiedStatusRef.current.set(targetId, newStatus)
              toast.error(
                payload.error_message || `Ekstraksi gagal untuk ${docName}.`
              )
              fetchDocuments()
            } else {
              notifiedStatusRef.current.set(targetId, newStatus)
              if (!foundInList) fetchDocuments()
            }
          }
        }
      },
      (err) => {
        console.warn('SSE connection interrupted, waiting for reconnect...', err)
      }
    )

    return () => {
      isMounted = false
      unsubscribe()
    }
  }, [activeWorkspaceId, fetchDocuments])

  useEffect(() => {
    if (!activeWorkspaceId) return undefined
    const hasPendingOrProcessing = documents.some(
      (d) => d.status === 'pending' || d.status === 'processing'
    )
    if (!hasPendingOrProcessing) return undefined

    const timer = setInterval(() => {
      fetchDocuments()
    }, 4000)

    return () => clearInterval(timer)
  }, [activeWorkspaceId, documents, fetchDocuments])

  const categories = useMemo(() => {
    const fromDocs = visibleDocuments.map((d) => d.category).filter(Boolean)
    return Array.from(new Set([...visibleServerCategories, ...fromDocs]))
  }, [visibleDocuments, visibleServerCategories])

  const uploadFiles = async ({ files, category }) => {
    if (!activeWorkspaceId) {
      toast.error('Pilih atau buat ruang kerja terlebih dahulu.')
      return { successCount: 0, failedFiles: files || [] }
    }
    if (!files || (Array.isArray(files) && files.length === 0)) {
      return { successCount: 0, failedFiles: [] }
    }

    setIsUploading(true)
    const fileList = Array.isArray(files) ? files : [files]

    const initialMap = {}
    fileList.forEach((file) => {
      const key = `${file.name}_${file.size}`
      initialMap[key] = {
        percent: 0,
        loaded: 0,
        total: file.size,
        loadedHuman: '0 B',
        totalHuman: formatBytes(file.size),
        status: 'uploading',
      }
    })
    setUploadProgressMap(initialMap)

    try {
      const results = await Promise.allSettled(
        fileList.map(async (file) => {
          const key = `${file.name}_${file.size}`
          try {
            const res = await uploadDocument({
              file,
              category,
              onProgress: (progress) => {
                setUploadProgressMap((prev) => ({
                  ...prev,
                  [key]: {
                    ...progress,
                    status: progress.percent >= 100 ? 'processing' : 'uploading',
                  },
                }))
              },
            })

            const uploadedDoc = res?.data
            if (uploadedDoc?.id && uploadedDoc?.status) {
              notifiedStatusRef.current.set(uploadedDoc.id, uploadedDoc.status)
            }

            setUploadProgressMap((prev) => ({
              ...prev,
              [key]: {
                percent: 100,
                loaded: file.size,
                total: file.size,
                loadedHuman: formatBytes(file.size),
                totalHuman: formatBytes(file.size),
                status: 'completed',
              },
            }))

            return res
          } catch (err) {
            setUploadProgressMap((prev) => ({
              ...prev,
              [key]: {
                ...(prev[key] || {}),
                status: 'failed',
                error: err?.message || 'Unggahan gagal',
              },
            }))
            throw err
          }
        })
      )

      const successful = []
      const failedFiles = []
      const failureReasons = []

      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          successful.push(fileList[idx])
        } else {
          console.error(`Upload failed for "${fileList[idx]?.name}":`, res.reason)
          failedFiles.push(fileList[idx])
          if (res.reason?.message) {
            failureReasons.push(res.reason.message)
          }
        }
      })

      if (successful.length > 0) {
        await fetchDocuments()
      }

      if (failedFiles.length === 0) {
        toast.success(
          successful.length === 1
            ? 'Dokumen berhasil diunggah.'
            : `Semua ${successful.length} dokumen berhasil diunggah.`
        )
      } else if (successful.length === 0) {
        toast.error(
          failedFiles.length === 1
            ? failureReasons[0] || 'Gagal mengunggah dokumen.'
            : `Gagal mengunggah seluruh ${failedFiles.length} dokumen.`
        )
      } else {
        toast.warning(
          `${successful.length} dokumen berhasil diunggah, ${failedFiles.length} gagal. Silakan coba ulangi file yang gagal.`
        )
      }

      return {
        successCount: successful.length,
        failedFiles,
      }
    } finally {
      setIsUploading(false)
    }
  }

  const updateDoc = async (docId, payload) => {
    try {
      const res = await updateDocument(docId, payload)
      toast.success(res?.message || 'Dokumen berhasil diperbarui.')
      await fetchDocuments()
      return res?.data ?? res
    } catch (err) {
      toast.error(err?.message || 'Gagal memperbarui dokumen.')
      throw err
    }
  }

  const deleteDoc = async (docId) => {
    try {
      const res = await deleteDocument(docId)
      toast.success(res?.message || 'Dokumen berhasil dihapus.')
      await fetchDocuments()
      return res
    } catch (err) {
      toast.error(err?.message || 'Gagal menghapus dokumen.')
      throw err
    }
  }

  const renameCategory = async (oldName, newName) => {
    try {
      const res = await renameDocumentCategory(oldName, newName)
      const affected =
        res?.data?.affected_documents ?? res?.affected_documents ?? 0
      toast.success(
        res?.message ||
          `Kategori "${oldName}" diubah menjadi "${newName}" (${affected} dokumen diperbarui).`
      )
      await fetchDocuments()
      return res?.data ?? res
    } catch (err) {
      toast.error(err?.message || 'Gagal mengubah nama kategori.')
      throw err
    }
  }

  const fetchDocumentDetail = useCallback(async (docId) => {
    const res = await getDocumentDetail(docId)
    return res?.data ?? res
  }, [])

  const fetchDocumentContent = useCallback(async (docId) => {
    const res = await getDocumentContent(docId)
    return res?.data ?? res
  }, [])

  return (
    <DocumentContext.Provider
      value={{
        documents: visibleDocuments,
        categories,
        isLoading,
        isUploading,
        uploadModalState,
        uploadProgressMap,
        openUploadModal,
        closeUploadModal,
        updateUploadModal,
        fetchDocuments,
        uploadFiles,
        updateDoc,
        deleteDoc,
        renameCategory,
        activeDocumentIds: activeDocumentIds || visibleDocuments.map((d) => d.id),
        updateActiveDocumentIds,
        isDocumentActive,
        getDocumentDetail: fetchDocumentDetail,
        getDocumentContent: fetchDocumentContent,
        getDocumentFileUrl,
      }}
    >
      {children}
    </DocumentContext.Provider>
  )
}
