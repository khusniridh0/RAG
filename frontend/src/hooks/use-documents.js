import { useContext } from 'react'
import { DocumentContext } from '@/contexts/document-store'

export const useDocuments = () => {
  const context = useContext(DocumentContext)
  if (!context) {
    throw new Error('useDocuments must be used within a DocumentProvider')
  }
  return context
}
