import { useContext } from 'react'
import { WorkspaceContext } from '@/contexts/workspace-store'

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) {
    throw new Error('useWorkspace harus digunakan di dalam WorkspaceProvider')
  }
  return ctx
}
