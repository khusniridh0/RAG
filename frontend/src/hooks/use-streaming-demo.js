import { useState } from 'react'
import { MOCK_STREAMING_BLOCKS } from '@/constants/mock-typeset-data'

export function useStreamingDemo() {
  const [visibleCount, setVisibleCount] = useState(2)

  const handleAppendBlock = () =>
    setVisibleCount((prev) => Math.min(prev + 1, MOCK_STREAMING_BLOCKS.length))

  const handleResetBlocks = () => setVisibleCount(1)

  const visibleBlocks = MOCK_STREAMING_BLOCKS.slice(0, visibleCount)
  const hasMoreBlocks = visibleCount < MOCK_STREAMING_BLOCKS.length

  return {
    visibleBlocks,
    visibleCount,
    totalBlocks: MOCK_STREAMING_BLOCKS.length,
    hasMoreBlocks,
    handleAppendBlock,
    handleResetBlocks,
  }
}
