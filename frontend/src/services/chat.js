import { delete as del, get, post } from '@/services/request'

const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  ''
).replace(/\/+$/, '')

/**
 * Service API for RAG Chat & Completions
 */

export const getChatHistory = async (params = { limit: 50 }) => {
  return await get('/chat/history', { params })
}

export const clearChatHistory = async () => {
  return await del('/chat/history')
}

export const updateMessageFeedback = async (messageId, { rating, reason = null }) => {
  return await post(`/chat/messages/${messageId}/feedback`, { rating, reason })
}

export const streamChatCompletions = async ({
  messages,
  document_ids = null,
  stream = true,
  model_config_id = null,
  retrieval_k = 4,
  score_threshold = 0.4,
  temperature = null,
  top_p = null,
  max_tokens = null,
  onSources,
  onDelta,
  onDone,
  onError,
  signal,
}) => {
  const url = `${BASE_URL}/chat/completions`

  const body = {
    messages: messages.map((m) => ({
      role: m.role,
      content: m.content || '',
    })),
    document_ids,
    stream,
    ...(model_config_id ? { model_config_id } : {}),
    retrieval_k,
    score_threshold,
    ...(temperature !== null && temperature !== undefined ? { temperature } : {}),
    ...(top_p !== null && top_p !== undefined ? { top_p } : {}),
    ...(max_tokens !== null && max_tokens !== undefined ? { max_tokens } : {}),
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: stream ? 'text/event-stream' : 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    })

    if (!response.ok) {
      let errData
      try {
        errData = await response.json()
      } catch {
        errData = { message: response.statusText }
      }
      const error = new Error(
        errData.detail?.message ||
          errData.message ||
          `Chat request failed with status ${response.status}`
      )
      error.status = response.status
      error.data = errData
      error.code = errData.detail?.error_code || errData.error_code
      if (onError) onError(error)
      return
    }

    if (!stream) {
      const data = await response.json()
      if (onSources && data.sources) onSources(data.sources)
      if (onDelta && data.content) onDelta(data.content)
      if (onDone) onDone(data)
      return data
    }

    if (!response.body) {
      throw new Error('ReadableStream not supported by browser or response body is empty.')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let currentEvent = null

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() || ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed || trimmed.startsWith(':')) continue

          if (trimmed.startsWith('event:')) {
            currentEvent = trimmed.slice(6).trim()
            continue
          }

          if (trimmed.startsWith('data:')) {
            const dataStr = trimmed.slice(5).trim()
            if (dataStr === '[DONE]') {
              if (onDone) onDone({ finish_reason: 'stop' })
              return
            }

            let parsed
            try {
              parsed = JSON.parse(dataStr)
            } catch {
              parsed = dataStr
            }

            if (currentEvent === 'sources' || (parsed && parsed.sources)) {
              if (onSources) onSources(parsed.sources || parsed)
            } else if (
              currentEvent === 'delta' ||
              (parsed && typeof parsed.delta === 'string')
            ) {
              if (onDelta) onDelta(parsed.delta !== undefined ? parsed.delta : parsed)
            } else if (currentEvent === 'done' || (parsed && parsed.finish_reason)) {
              if (onDone) onDone(parsed)
            } else if (currentEvent === 'error' || (parsed && parsed.error)) {
              const err = new Error(parsed.error?.message || 'Streaming error')
              err.data = parsed
              if (onError) onError(err)
            } else if (typeof parsed === 'string') {
              if (onDelta) onDelta(parsed)
            }

            currentEvent = null
          }
        }
      }

      if (buffer.trim().startsWith('data:')) {
        const dataStr = buffer.trim().slice(5).trim()
        if (dataStr !== '[DONE]') {
          try {
            const parsed = JSON.parse(dataStr)
            if (parsed.delta && onDelta) onDelta(parsed.delta)
          } catch {
            if (onDelta) onDelta(dataStr)
          }
        }
      }

      if (onDone) onDone({ finish_reason: 'stop' })
    } finally {
      reader.releaseLock()
    }
  } catch (err) {
    if (signal?.aborted) return
    if (onError) {
      onError(err)
    } else {
      throw err
    }
  }
}
