/**
 * HTTP Client Service using Fetch API & XHR (for upload progress).
 * Supports GET, POST, PUT, DELETE, uploadWithProgress, and SSE (GET / POST).
 */

import { authorization, formatBytes } from '@/utils/general'

const BASE_URL = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || ''

const buildUrl = (endpoint, params) => {
  const hasProtocol = /^https?:\/\//i.test(endpoint)
  const cleanBase = BASE_URL.replace(/\/+$/, '')
  const cleanEndpoint = endpoint.replace(/^\/+/, '')

  let url = hasProtocol
    ? endpoint
    : cleanBase
      ? `${cleanBase}/${cleanEndpoint}`
      : `/${cleanEndpoint}`

  if (params && typeof params === 'object') {
    const searchParams = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value))
      }
    })
    const queryString = searchParams.toString()
    if (queryString) {
      url += (url.includes('?') ? '&' : '?') + queryString
    }
  }

  return url
}

const getHeaders = (customHeaders = {}, isJson = true) => {
  const headers = { ...customHeaders }

  if (isJson && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  const token = authorization()
  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`
  }

  return headers
}

const handleResponse = async (response) => {
  if (!response.ok) {
    let errorData
    try {
      errorData = await response.json()
    } catch {
      errorData = { message: response.statusText || 'An error occurred with the request' }
    }
    const error = new Error(errorData.message || `HTTP Error ${response.status}`)
    error.status = response.status
    error.data = errorData
    throw error
  }

  if (response.status === 204) return null

  const contentType = response.headers.get('content-type')
  if (contentType && contentType.includes('application/json')) {
    return await response.json()
  }

  return await response.text()
}

const get = async (endpoint, { params, headers, ...options } = {}) => {
  const url = buildUrl(endpoint, params)
  const response = await fetch(url, {
    method: 'GET',
    headers: getHeaders(headers),
    ...options,
  })
  return handleResponse(response)
}

const post = async (endpoint, body, { params, headers, ...options } = {}) => {
  const url = buildUrl(endpoint, params)
  const isFormData = body instanceof FormData
  const response = await fetch(url, {
    method: 'POST',
    headers: getHeaders(headers, !isFormData),
    body: isFormData ? body : JSON.stringify(body),
    ...options,
  })
  return handleResponse(response)
}

const put = async (endpoint, body, { params, headers, ...options } = {}) => {
  const url = buildUrl(endpoint, params)
  const isFormData = body instanceof FormData
  const response = await fetch(url, {
    method: 'PUT',
    headers: getHeaders(headers, !isFormData),
    body: isFormData ? body : JSON.stringify(body),
    ...options,
  })
  return handleResponse(response)
}

const patch = async (endpoint, body, { params, headers, ...options } = {}) => {
  const url = buildUrl(endpoint, params)
  const isFormData = body instanceof FormData
  const response = await fetch(url, {
    method: 'PATCH',
    headers: getHeaders(headers, !isFormData),
    body: isFormData ? body : JSON.stringify(body),
    ...options,
  })
  return handleResponse(response)
}

const del = async (endpoint, { params, headers, body, ...options } = {}) => {
  const url = buildUrl(endpoint, params)
  const hasBody = body !== undefined
  const isFormData = hasBody && body instanceof FormData
  const response = await fetch(url, {
    method: 'DELETE',
    headers: getHeaders(headers, hasBody && !isFormData),
    ...(hasBody ? { body: isFormData ? body : JSON.stringify(body) } : {}),
    ...options,
  })
  return handleResponse(response)
}

const uploadWithProgress = (
  endpoint,
  body,
  { onProgress, method = 'POST', params, headers = {}, signal, timeout = 0 } = {}
) => {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const url = buildUrl(endpoint, params)
    const isFormData = body instanceof FormData
    const isBlobOrFile =
      typeof Blob !== 'undefined' && (body instanceof Blob || body instanceof File)

    xhr.open(method.toUpperCase(), url, true)

    const token = authorization()
    if (token && !headers['Authorization'] && !headers['authorization']) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    }

    Object.entries(headers).forEach(([key, val]) => {
      if (val !== undefined && val !== null) {
        xhr.setRequestHeader(key, String(val))
      }
    })

    if (
      !isFormData &&
      !isBlobOrFile &&
      !headers['Content-Type'] &&
      !headers['content-type']
    ) {
      xhr.setRequestHeader('Content-Type', 'application/json')
    }

    if (timeout > 0) {
      xhr.timeout = timeout
    }

    if (xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && typeof onProgress === 'function') {
          const percent = Math.min(
            100,
            Math.max(0, Math.round((event.loaded / event.total) * 100))
          )
          onProgress({
            percent,
            loaded: event.loaded,
            total: event.total,
            loadedHuman: formatBytes(event.loaded),
            totalHuman: formatBytes(event.total),
          })
        }
      }
    }

    xhr.onload = () => {
      let responseData
      const contentType = xhr.getResponseHeader('content-type') || ''

      try {
        if (
          contentType.includes('application/json') ||
          xhr.responseText.trim().startsWith('{') ||
          xhr.responseText.trim().startsWith('[')
        ) {
          responseData = JSON.parse(xhr.responseText)
        } else {
          responseData = xhr.responseText
        }
      } catch {
        responseData = xhr.responseText
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(responseData)
      } else {
        const message =
          typeof responseData === 'object' && responseData !== null
            ? responseData.message ||
              responseData.detail ||
              `Upload failed with status ${xhr.status}`
            : xhr.statusText || `Upload failed with status ${xhr.status}`
        const error = new Error(
          typeof message === 'string' ? message : JSON.stringify(message)
        )
        error.status = xhr.status
        error.data = responseData
        reject(error)
      }
    }

    xhr.onerror = () => reject(new Error('Network connection error occurred during upload.'))
    xhr.ontimeout = () => reject(new Error(`Upload timed out after ${timeout}ms.`))
    xhr.onabort = () => reject(new Error('Upload request was aborted.'))

    if (signal) {
      if (signal.aborted) {
        xhr.abort()
        return
      }
      signal.addEventListener('abort', () => xhr.abort(), { once: true })
    }

    let payload = body
    if (!isFormData && !isBlobOrFile && typeof body === 'object' && body !== null) {
      payload = JSON.stringify(body)
    }

    xhr.send(payload)
  })
}

const _parseSseDataLine = (dataStr) => {
  try {
    return JSON.parse(dataStr)
  } catch {
    return dataStr
  }
}

const _requestSse = (
  method,
  endpoint,
  body,
  { onMessage, onError, onComplete, signal, headers, params, ...options } = {}
) => {
  const url = buildUrl(endpoint, params)

  const createStream = async function* () {
    const isFormData = body instanceof FormData
    const hasBody = method === 'POST' && body !== undefined
    const fetchHeaders = getHeaders(
      {
        Accept: 'text/event-stream',
        ...headers,
      },
      hasBody && !isFormData
    )

    const response = await fetch(url, {
      method,
      headers: fetchHeaders,
      ...(hasBody ? { body: isFormData ? body : JSON.stringify(body) } : {}),
      signal,
      ...options,
    })

    if (!response.ok) {
      let errBody
      try {
        errBody = await response.json()
      } catch {
        errBody = { message: response.statusText }
      }
      const err = new Error(
        errBody.message || `SSE Request failed with status ${response.status}`
      )
      err.status = response.status
      err.data = errBody
      throw err
    }

    if (!response.body) {
      throw new Error('Response body does not support readable streams.')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''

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
          if (trimmed.startsWith('data:')) {
            const dataStr = trimmed.slice(5).trim()
            if (dataStr === '[DONE]') return
            yield _parseSseDataLine(dataStr)
          }
        }
      }

      if (buffer.trim().startsWith('data:')) {
        const dataStr = buffer.trim().slice(5).trim()
        if (dataStr !== '[DONE]') {
          yield _parseSseDataLine(dataStr)
        }
      }
    } finally {
      reader.releaseLock()
    }
  }

  if (typeof onMessage === 'function') {
    return (async () => {
      try {
        for await (const chunk of createStream()) {
          onMessage(chunk)
        }
        if (typeof onComplete === 'function') {
          onComplete()
        }
      } catch (err) {
        if (signal?.aborted) return
        if (typeof onError === 'function') {
          onError(err)
        } else {
          throw err
        }
      }
    })()
  }

  return createStream()
}

const postSSE = (endpoint, body, options = {}) =>
  _requestSse('POST', endpoint, body, options)

const getSSE = (endpoint, options = {}) =>
  _requestSse('GET', endpoint, undefined, options)

export { get, post, put, patch, del as delete, postSSE, getSSE, uploadWithProgress }

const api = { get, post, put, patch, delete: del, postSSE, getSSE, uploadWithProgress }

export default api
