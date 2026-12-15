import {
  delete as del,
  get,
  patch,
  post,
  uploadWithProgress,
} from '@/services/request'

/**
 * Service API for Local GGUF Model Management
 * Matches OpenAPI /api/models/ endpoints.
 */

export const getModels = async (params = {}) => {
  return await get('/models/', { params })
}

export const getActiveModel = async () => {
  return await get('/models/active')
}

export const getModelDetail = async (modelId) => {
  return await get(`/models/${modelId}`)
}

export const uploadModel = async ({ file, params = {}, onProgress }) => {
  const formData = new FormData()
  formData.append('file', file)

  Object.entries(params).forEach(([key, val]) => {
    if (val === undefined || val === null || val === '') return
    if (key === 'stop' && Array.isArray(val)) {
      if (val.length > 0) {
        formData.append('stop', JSON.stringify(val))
      }
      return
    }
    formData.append(key, String(val))
  })

  return await uploadWithProgress('/models/', formData, { onProgress })
}

export const updateModel = async (modelId, payload) => {
  return await patch(`/models/${modelId}`, payload)
}

export const activateModel = async (modelId) => {
  return await post(`/models/${modelId}/activate`, {})
}

export const deleteModel = async (modelId) => {
  return await del(`/models/${modelId}`)
}
