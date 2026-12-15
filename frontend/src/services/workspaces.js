import { delete as del, get, patch, post } from '@/services/request'

/**
 * API Service for RAG Workspaces
 * Matches OpenAPI /api/workspaces/ endpoints.
 */

export const getWorkspaces = async (params = {}) => {
  return await get('/workspaces/', { params })
}

export const getActiveWorkspace = async () => {
  return await get('/workspaces/active')
}

export const getWorkspaceDetail = async (workspaceId) => {
  return await get(`/workspaces/${workspaceId}`)
}

export const createWorkspace = async ({ name, icon = null, is_active = null }) => {
  const payload = { name, icon }
  if (is_active !== null) payload.is_active = is_active
  return await post('/workspaces/', payload)
}

export const updateWorkspace = async (workspaceId, payload) => {
  return await patch(`/workspaces/${workspaceId}`, payload)
}

export const activateWorkspace = async (workspaceId) => {
  return await post(`/workspaces/${workspaceId}/activate`, {})
}

export const deleteWorkspace = async (workspaceId) => {
  return await del(`/workspaces/${workspaceId}`)
}
