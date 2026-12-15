import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { WorkspaceContext } from '@/contexts/workspace-store'
import {
  activateWorkspace,
  createWorkspace,
  deleteWorkspace,
  getActiveWorkspace,
  getWorkspaces,
  updateWorkspace,
} from '@/services/workspaces'

const _resolveActiveId = (items, activeData) => {
  if (activeData?.id && items.some((item) => item.id === activeData.id)) {
    return activeData.id
  }
  const flagged = items.find((item) => item.is_active)
  return flagged?.id || items[0]?.id || ''
}

export function WorkspaceProvider({ children }) {
  const [workspaces, setWorkspaces] = useState([])
  const [activeWorkspaceId, setActiveWorkspaceId] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const syncFromBackend = useCallback(async (params = { limit: 100 }) => {
    const [listRes, activeRes] = await Promise.all([
      getWorkspaces(params),
      getActiveWorkspace().catch(() => null),
    ])
    const items = Array.isArray(listRes?.data?.items) ? listRes.data.items : []
    const resolvedId = _resolveActiveId(items, activeRes?.data)
    setWorkspaces(items)
    setActiveWorkspaceId(resolvedId)
    return items
  }, [])

  const fetchWorkspaces = useCallback(
    async (params = { limit: 100 }) => {
      setIsLoading(true)
      try {
        return await syncFromBackend(params)
      } catch (err) {
        toast.error('Gagal memuat ruang kerja', {
          description: err.message || 'Pastikan server backend aktif.',
        })
        return []
      } finally {
        setIsLoading(false)
      }
    },
    [syncFromBackend]
  )

  useEffect(() => {
    let isMounted = true
    Promise.all([
      getWorkspaces({ limit: 100 }),
      getActiveWorkspace().catch(() => null),
    ])
      .then(([listRes, activeRes]) => {
        if (!isMounted) return
        const items = Array.isArray(listRes?.data?.items) ? listRes.data.items : []
        setWorkspaces(items)
        setActiveWorkspaceId(_resolveActiveId(items, activeRes?.data))
      })
      .catch((err) => {
        if (!isMounted) return
        toast.error('Gagal memuat ruang kerja', {
          description: err.message || 'Pastikan server backend aktif.',
        })
      })
    return () => {
      isMounted = false
    }
  }, [])

  const selectWorkspace = useCallback(
    async (workspaceId) => {
      if (!workspaceId || workspaceId === activeWorkspaceId) return
      const previousId = activeWorkspaceId
      setActiveWorkspaceId(workspaceId)
      setWorkspaces((prev) =>
        prev.map((item) => ({ ...item, is_active: item.id === workspaceId }))
      )

      try {
        const res = await activateWorkspace(workspaceId)
        const activated = res?.data
        if (activated?.id) {
          setActiveWorkspaceId(activated.id)
          setWorkspaces((prev) =>
            prev.map((item) =>
              item.id === activated.id ? activated : { ...item, is_active: false }
            )
          )
        }
      } catch (err) {
        setActiveWorkspaceId(previousId)
        setWorkspaces((prev) =>
          prev.map((item) => ({ ...item, is_active: item.id === previousId }))
        )
        toast.error('Gagal mengaktifkan ruang kerja', {
          description: err.message || 'Terjadi kesalahan saat berpindah ruang kerja.',
        })
      }
    },
    [activeWorkspaceId]
  )

  const handleCreateWorkspace = useCallback(
    async ({ name, icon }) => {
      setIsSubmitting(true)
      try {
        const res = await createWorkspace({
          name: name.trim(),
          icon: icon?.trim() || null,
        })
        let created = res?.data
        if (created?.id) {
          if (!created.is_active) {
            const actRes = await activateWorkspace(created.id).catch(() => null)
            if (actRes?.data?.id) created = actRes.data
          }
          setWorkspaces((prev) => [
            created,
            ...prev.map((item) => ({ ...item, is_active: false })),
          ])
          setActiveWorkspaceId(created.id)
        }
        toast.success(res?.message || 'Ruang kerja berhasil dibuat')
        return created
      } catch (err) {
        toast.error('Gagal membuat ruang kerja', {
          description: err.message || 'Terjadi kesalahan saat menyimpan.',
        })
        throw err
      } finally {
        setIsSubmitting(false)
      }
    },
    []
  )

  const handleUpdateWorkspace = useCallback(
    async (workspaceId, { name, icon, is_active }) => {
      setIsSubmitting(true)
      try {
        const payload = {}
        if (name !== undefined) payload.name = name.trim()
        if (icon !== undefined) payload.icon = icon?.trim() || null
        if (is_active !== undefined) payload.is_active = is_active

        const res = await updateWorkspace(workspaceId, payload)
        const updated = res?.data
        if (updated?.id) {
          setWorkspaces((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          )
        }
        toast.success(res?.message || 'Ruang kerja berhasil diperbarui')
        return updated
      } catch (err) {
        toast.error('Gagal memperbarui ruang kerja', {
          description: err.message || 'Terjadi kesalahan saat memperbarui.',
        })
        throw err
      } finally {
        setIsSubmitting(false)
      }
    },
    []
  )

  const handleDeleteWorkspace = useCallback(
    async (workspaceId) => {
      setIsSubmitting(true)
      try {
        const res = await deleteWorkspace(workspaceId)
        await syncFromBackend({ limit: 100 })
        toast.success(res?.message || 'Ruang kerja berhasil dihapus')
      } catch (err) {
        toast.error('Gagal menghapus ruang kerja', {
          description: err.message || 'Terjadi kesalahan saat menghapus.',
        })
        throw err
      } finally {
        setIsSubmitting(false)
      }
    },
    [syncFromBackend]
  )

  const activeWorkspace = useMemo(
    () =>
      workspaces.find((item) => item.id === activeWorkspaceId) ||
      workspaces.find((item) => item.is_active) ||
      workspaces[0] ||
      null,
    [workspaces, activeWorkspaceId]
  )

  const value = useMemo(
    () => ({
      workspaces,
      activeWorkspace,
      activeWorkspaceId: activeWorkspace?.id || '',
      isLoading,
      isSubmitting,
      fetchWorkspaces,
      selectWorkspace,
      handleCreateWorkspace,
      handleUpdateWorkspace,
      handleDeleteWorkspace,
    }),
    [
      workspaces,
      activeWorkspace,
      isLoading,
      isSubmitting,
      fetchWorkspaces,
      selectWorkspace,
      handleCreateWorkspace,
      handleUpdateWorkspace,
      handleDeleteWorkspace,
    ]
  )

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  )
}
