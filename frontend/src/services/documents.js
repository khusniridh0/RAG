import {
  delete as del,
  get,
  patch,
  put,
  uploadWithProgress,
} from '@/services/request'

const BASE_URL =
  import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || ''

/**
 * API Service for RAG Document Management
 * Matches OpenAPI /api/documents/ endpoints.
 */

export const getDocuments = async (params = {}) => {
  return await get('/documents/', { params })
}

export const getDocumentCategories = async () => {
  return await get('/documents/categories')
}

export const getDocumentDetail = async (docId) => {
  return await get(`/documents/${docId}`)
}

export const getDocumentContent = async (docId) => {
  return await get(`/documents/${docId}/content`)
}

export const uploadDocument = async ({
  file,
  name,
  category,
  outputFormat,
  onProgress,
  signal,
}) => {
  const formData = new FormData()
  formData.append('file', file)
  if (name) {
    formData.append('name', name)
  }
  if (category) {
    formData.append('category', category)
  }
  if (outputFormat) {
    formData.append('output_format', outputFormat)
  }
  return await uploadWithProgress('/documents/', formData, {
    onProgress,
    signal,
  })
}

export const uploadDocuments = async ({
  files,
  file,
  name,
  category,
  outputFormat,
  onProgress,
  signal,
}) => {
  const targetFile = file || (Array.isArray(files) ? files[0] : files)
  if (!targetFile) {
    throw new Error('Tidak ada file yang dipilih untuk diunggah.')
  }
  return await uploadDocument({
    file: targetFile,
    name,
    category,
    outputFormat,
    onProgress,
    signal,
  })
}

export const updateDocument = async (docId, payload = {}) => {
  const body = {}
  if (payload.name !== undefined) body.name = payload.name
  if (payload.category !== undefined) body.category = payload.category
  if (payload.is_active !== undefined) body.is_active = payload.is_active
  return await patch(`/documents/${docId}`, body)
}

export const deleteDocument = async (docId) => {
  return await del(`/documents/${docId}`)
}

export const getDocumentFileUrl = (docId) => {
  const cleanBase = BASE_URL.replace(/\/+$/, '')
  return `${cleanBase}/documents/${docId}/content`
}

export const renameDocumentCategory = async (oldName, newName) => {
  return await put('/documents/categories/rename', {
    old_name: oldName,
    new_name: newName,
  })
}

export const updateDocumentSourcesStatus = async (activeDocumentIds) => {
  return await put('/documents/status', {
    active_document_ids: activeDocumentIds,
  })
}

export const subscribeDocumentStatus = (onMessage, onError, params = {}) => {
  const cleanBase = BASE_URL.replace(/\/+$/, '')
  const searchParams = new URLSearchParams()
  if (params.document_id) searchParams.append('document_id', params.document_id)
  if (params.once !== undefined) searchParams.append('once', String(params.once))
  const qs = searchParams.toString()
  const url = `${cleanBase}/documents/stream-status${qs ? `?${qs}` : ''}`

  let es = null
  let isClosed = false
  let retryTimer = null

  const connect = () => {
    if (isClosed) return

    try {
      es = new EventSource(url)

      const handleEvent = (event) => {
        if (!event.data) return
        try {
          const parsed = JSON.parse(event.data)
          if (onMessage) onMessage(parsed, event.type)
        } catch {
          if (onMessage) onMessage(event.data, event.type)
        }
      }

      es.onmessage = handleEvent
      es.addEventListener('snapshot', handleEvent)
      es.addEventListener('document_status', handleEvent)
      es.addEventListener('status', handleEvent)
      es.addEventListener('status_update', handleEvent)
      es.addEventListener('indexing_complete', handleEvent)
      es.addEventListener('indexing_failed', handleEvent)
      es.addEventListener('ready', handleEvent)

      es.onerror = (err) => {
        if (onError) onError(err)
      }
    } catch (err) {
      if (onError) onError(err)
      if (!isClosed) {
        retryTimer = setTimeout(connect, 3000)
      }
    }
  }

  connect()

  return () => {
    isClosed = true
    if (retryTimer) clearTimeout(retryTimer)
    if (es) {
      es.close()
      es = null
    }
  }
}
